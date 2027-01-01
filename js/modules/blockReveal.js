import { isOnScreen } from "./pageSwarm.js";
/*
 * Reveals blocks one by one as they scroll into view. Each block is uncovered
 * by the same diagonal drag the swarm draws, so its content appears exactly
 * inside the growing box. Without the swarm, blocks simply fade in.
 */
// Mirrors a swarm outline in swarm.js: 850ms, the first 35% spent travelling.
const BOX_MS = 850,
  TRAVEL_MS = BOX_MS * 0.35,
  GAP_MS = 75,
  MAX_ACTIVE = 6,
  WAITING_CLASS = "build-wait",
  // The swarm's own easing, sampled, so text and box move as one.
  UNCOVER_STEPS = 16,
  UNCOVER = Array.from({ length: UNCOVER_STEPS + 1 }, (_, i) => {
    const t = i / UNCOVER_STEPS,
      eased = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2,
      left = `${((1 - eased) * 100).toFixed(2)}%`;
    return { clipPath: `inset(0 ${left} ${left} 0)` };
  });
function uncover(el) {
  const animation = el.animate?.(UNCOVER, {
    delay: TRAVEL_MS,
    duration: BOX_MS - TRAVEL_MS,
    fill: "backwards",
  });
  // The swarm starts the box on the next frame: start on that same frame.
  requestAnimationFrame((now) => {
    if (animation?.playState === "running") animation.startTime = now;
  });
}
export function createBlockReveal(blocks, drawBox) {
  const waiting = new Set(blocks);
  let queue = [],
    active = 0,
    timer = 0;
  for (const el of blocks) el.classList.add(WAITING_CLASS);
  function show(el) {
    waiting.delete(el);
    observer.unobserve(el);
    el.classList.remove(WAITING_CLASS);
  }
  function reveal(el) {
    show(el);
    if (drawBox(el)) uncover(el);
    else
      el.animate?.(
        [
          { opacity: 0, transform: "translateY(14px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 450, easing: "ease-out" },
      );
  }
  // One block at a time, never more than the swarm has free cursors for.
  function next() {
    timer = 0;
    while (queue.length && active < MAX_ACTIVE) {
      const el = queue.shift();
      if (!waiting.has(el)) continue;
      // Already scrolled past: show it without spending a cursor on it.
      if (!isOnScreen(el)) {
        show(el);
        continue;
      }
      reveal(el);
      active++;
      setTimeout(() => {
        active--;
        if (!timer) next();
      }, BOX_MS + 50);
      timer = setTimeout(next, GAP_MS);
      return;
    }
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting || !waiting.has(target) || queue.includes(target))
          continue;
        queue.push(target);
      }
      if (queue.length && !timer) next();
    },
    { threshold: 0.2, rootMargin: "0px 0px -5% 0px" },
  );
  return {
    // Instantly shows what is on screen; used while a cover hides the page.
    showInView() {
      for (const el of waiting) if (isOnScreen(el)) show(el);
      queue = [];
    },
    start() {
      for (const el of waiting) observer.observe(el);
    },
  };
}
