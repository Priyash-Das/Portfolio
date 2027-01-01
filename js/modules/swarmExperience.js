import { createSwarm, measure } from "./swarm.js";
import { createSweepIntro } from "./entryIntro.js";
const STORAGE_KEY = "swarmFollow",
  TEXT_SELECTOR =
    ".face-subtitle, .face-title, .home-intro, .about-card p, .zone-title, .project-intro, .contact-cta",
  BOX_SELECTOR =
    ".more-me, .resume-button, .resume-button-m, .tech-item, .neon-tag, .experience-trigger, .experience-cta-btn, .social-link2, .form-input, .form-textarea, .submit-btn, .social-link",
  CARD_SELECTOR = ".skill-zone",
  reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)"),
  smallViewport = window.matchMedia("(max-width: 500px)"),
  mouse = window.matchMedia("(hover: hover) and (pointer: fine)");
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
// Text is typed, cards are framed, and boxes are drawn with their look-alike
// siblings duplicated.
function collectTasks(root, clip = null) {
  const masters = new Map(),
    tasks = [];
  for (const el of root.querySelectorAll(
    `${CARD_SELECTOR}, ${TEXT_SELECTOR}, ${BOX_SELECTOR}`,
  )) {
    const task = { el, clip },
      r = measure(task);
    if (r.w < 8 || r.h < 8) continue;
    if (el.matches(CARD_SELECTOR)) task.kind = "frame";
    else if (el.matches(TEXT_SELECTOR)) task.kind = "text";
    else {
      const key = el.classList[0];
      task.kind = masters.has(key) ? "duplicate" : "box";
      if (masters.has(key)) task.master = masters.get(key);
      else masters.set(key, task);
    }
    tasks.push(task);
  }
  return tasks;
}
// False while an item in a scrolling face is still coming up from below.
function isInView({ el, clip }) {
  const r = el.getBoundingClientRect(),
    bounds = clip.getBoundingClientRect(),
    hidden = r.bottom - bounds.bottom;
  return hidden <= r.height * 0.1 || r.height - hidden > bounds.height * 0.5;
}
function collectPage() {
  if (smallViewport.matches) {
    const root = document.getElementById("mobile-resume-button-container");
    return root ? collectTasks(root) : [];
  }
  const face = document.querySelector(".cube-face.active-face"),
    nav = [...document.querySelectorAll(".navigation .nav-btn")];
  if (!face || !nav.length) return [];
  const master = { el: nav[0], kind: "box" },
    content = collectTasks(face, face.querySelector(".face-content")),
    title = content.find((t) => t.el.matches(".face-title, .contact-cta"));
  return [
    {
      kind: "guide",
      axis: "y",
      at: () => nav[0].getBoundingClientRect().bottom + 6,
    },
    master,
    { el: face, kind: "frame" },
    ...(title
      ? [{ kind: "guide", axis: "x", at: () => measure(title).x }]
      : []),
    ...nav.slice(1).map((el) => ({ el, kind: "duplicate", master })),
    ...content,
  ];
}
/*
 * Connects the swarm to the page: the entry build, the follow state, short
 * annotations on cube turns or scroll, and a small control dock.
 * Returns null when motion is reduced, leaving the site as it was.
 */
export function initSwarm({ buildMs = 3600, replaySweepMs = 1800 } = {}) {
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
  const cube = document.getElementById("cube");
  let wantsFollow = readPreference(),
    isReady = false,
    isIntroPlaying = false,
    dock = null,
    outlined = new Set();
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
  const intro = {
    begin() {
      isIntroPlaying = true;
      swarm.orbit();
    },
    async build(cover) {
      const tasks = collectPage();
      outlined = new Set(
        tasks.filter((t) => t.clip && isInView(t)).map((t) => t.el),
      );
      if (tasks.length) await swarm.build(tasks, cover, buildMs);
    },
    ride: (head) => swarm.ride(head),
    release() {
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
      durationMs: replaySweepMs,
      swarm: intro,
      onDone: () => {
        button.disabled = false;
      },
    }).play();
    stage.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
  }
  function addButton(label, title, onClick, pressed) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "swarm-dock-btn";
    button.textContent = label;
    button.title = title;
    if (pressed !== undefined) button.setAttribute("aria-pressed", pressed);
    button.addEventListener("click", () => onClick(button));
    dock.appendChild(button);
  }
  function createDock() {
    if (dock || (!cube && !mouse.matches)) return;
    dock = document.createElement("div");
    dock.className = "swarm-dock";
    dock.setAttribute("role", "group");
    dock.setAttribute("aria-label", "Cursor swarm controls");
    if (mouse.matches)
      addButton(
        "Swarm",
        "Cursors follow the mouse",
        (button) => {
          wantsFollow = !wantsFollow;
          savePreference(wantsFollow);
          button.setAttribute("aria-pressed", wantsFollow);
          refresh();
        },
        wantsFollow,
      );
    if (cube) addButton("Replay", "Rebuild this view again", replay);
    document.body.appendChild(dock);
  }
  // Outlines every item in view on the current face that has not had its turn.
  function outlineFace() {
    const face = cube.querySelector(".active-face"),
      content = face?.querySelector(".face-content");
    if (!content) return;
    const tasks = collectTasks(face, content)
      .filter((task) => !outlined.has(task.el) && isInView(task))
      .map(({ el, clip }) => ({ el, clip, kind: "box" }));
    if (tasks.length && swarm.annotate(tasks, { append: true }))
      for (const { el } of tasks) outlined.add(el);
  }
  cube?.addEventListener("transitionstart", (e) => {
    if (e.target !== cube) return;
    swarm.cancelAnnotations();
    outlined.clear();
  });
  cube?.addEventListener("transitionend", (e) => {
    if (e.target === cube && e.propertyName === "transform") outlineFace();
  });
  // Scroll events do not bubble, so listen on each face's scrolling panel.
  for (const content of cube?.querySelectorAll(".face-content") ?? [])
    content.addEventListener(
      "scroll",
      () => {
        if (!cube.classList.contains("rotating")) outlineFace();
      },
      { passive: true },
    );
  for (const query of [reducedMotion, smallViewport, mouse])
    query.addEventListener("change", refresh);
  return {
    intro,
    start: intro.release,
    annotate: (elements) =>
      swarm.annotate(elements.map((el) => ({ el, kind: "box" }))),
  };
}
