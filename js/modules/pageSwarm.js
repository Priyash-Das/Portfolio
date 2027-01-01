import { createSwarm } from "./swarm.js";
import { createSweepIntro } from "./entryIntro.js";
/*
 * Swarm entry, follow state and controls for the flat pages (about and
 * confirmation). The home page has its own version in swarmExperience.js,
 * which is built around the cube. Both share the engine and the preference.
 */
const STORAGE_KEY = "swarmFollow",
  reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)"),
  smallViewport = window.matchMedia("(max-width: 500px)"),
  mouse = window.matchMedia("(hover: hover) and (pointer: fine)");
// Passed as a task's `clip`, so the intro only works on what is on screen.
const viewport = {
  getBoundingClientRect: () => ({
    left: 0,
    top: 0,
    right: window.innerWidth,
    bottom: window.innerHeight,
  }),
};
function readPreference() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}
function savePreference(isOn) {
  try {
    localStorage.setItem(STORAGE_KEY, isOn ? "on" : "off");
  } catch {
    // Private mode: the choice simply lasts for this visit.
  }
}
export function isOnScreen(el) {
  const r = el.getBoundingClientRect();
  return r.bottom > 8 && r.top < window.innerHeight - 8 && r.width > 0;
}
// Turns [selector, kind] pairs into build tasks, in page order.
function collectTasks(layers) {
  const kinds = new Map();
  for (const [selector, kind] of layers)
    for (const el of document.querySelectorAll(selector)) kinds.set(el, kind);
  return [...kinds]
    .filter(([el]) => isOnScreen(el))
    .sort(([a], [b]) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    )
    .map(([el, kind]) => ({
      el,
      kind,
      clip: kind === "frame" ? null : viewport,
    }));
}
function createGuides(tasks) {
  const title = tasks.find((t) => t.el.matches("h1")) ?? tasks[0],
    edge = tasks.find((t) => t.kind === "frame") ?? title;
  return [
    {
      kind: "guide",
      axis: "y",
      at: () => title.el.getBoundingClientRect().bottom + 4,
    },
    { kind: "guide", axis: "x", at: () => edge.el.getBoundingClientRect().left },
  ];
}
/*
 * `layers` lists what the swarm rebuilds: "frame" draws an outline, "text" is
 * typed and "box" is drawn. `onBuild` runs under the opaque cover, before
 * anything is measured. Returns null when motion is reduced.
 */
export function initPageSwarm({
  layers,
  buildMs = 3000,
  sweepMs = 1800,
  onBuild,
}) {
  if (reducedMotion.matches) return null;
  let swarm = null;
  try {
    swarm = createSwarm({
      count: smallViewport.matches ? 7 : window.innerWidth < 1000 ? 11 : 16,
    });
  } catch (error) {
    // Decoration only: the page must still load without it.
    console.error("Cursor swarm unavailable.", error);
  }
  if (!swarm) return null;
  let wantsFollow = readPreference(),
    isReady = false,
    isIntroPlaying = false,
    dock = null;
  const canFollow = () =>
    wantsFollow &&
    mouse.matches &&
    !smallViewport.matches &&
    !reducedMotion.matches;
  function refresh() {
    if (!isReady || isIntroPlaying) return;
    if (canFollow()) swarm.follow();
    else swarm.leave();
  }
  // The finished parts of the cover cannot scroll with the page, so hold the
  // page still while it is being rebuilt.
  function lockScroll(isLocked) {
    document.documentElement.style.overflow = isLocked ? "hidden" : "";
  }
  const intro = {
    begin() {
      isIntroPlaying = true;
      swarm.orbit();
    },
    async build(cover) {
      lockScroll(true);
      onBuild?.();
      const tasks = collectTasks(layers);
      if (tasks.length)
        await swarm.build([...createGuides(tasks), ...tasks], cover, buildMs);
    },
    ride: (head) => swarm.ride(head),
    release() {
      lockScroll(false);
      isIntroPlaying = false;
      isReady = true;
      refresh();
      createDock();
    },
  };
  function replay(button) {
    if (isIntroPlaying) return;
    button.disabled = true;
    const stage = document.createElement("div");
    stage.className = "swarm-stage";
    document.body.appendChild(stage);
    createSweepIntro(stage, {
      durationMs: sweepMs,
      swarm: intro,
      onDone: () => {
        button.disabled = false;
      },
    }).play();
    stage.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
  }
  function addButton(label, title, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "swarm-dock-btn";
    button.textContent = label;
    button.title = title;
    button.addEventListener("click", () => onClick(button));
    dock.appendChild(button);
    return button;
  }
  function createDock() {
    if (dock) return;
    dock = document.createElement("div");
    dock.className = "swarm-dock";
    dock.setAttribute("role", "group");
    dock.setAttribute("aria-label", "Cursor swarm controls");
    if (mouse.matches)
      addButton("Swarm", "Cursors follow the mouse", (button) => {
        wantsFollow = !wantsFollow;
        savePreference(wantsFollow);
        button.setAttribute("aria-pressed", wantsFollow);
        refresh();
      }).setAttribute("aria-pressed", wantsFollow);
    addButton("Replay", "Rebuild this view again", replay);
    document.body.appendChild(dock);
  }
  for (const query of [reducedMotion, smallViewport, mouse])
    query.addEventListener("change", refresh);
  return {
    intro,
    sweep: { durationMs: sweepMs },
    // Draws a box around one element. False when the swarm is off or busy.
    drawBox: (el) => swarm.annotate([{ el, kind: "box" }], { append: true }),
  };
}
