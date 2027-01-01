import { isOnScreen } from "./pageSwarm.js";
const BOX_MS = 850,
  TRAVEL_MS = BOX_MS * 0.35,
  GAP_MS = 75,
  MAX_ACTIVE = 6,
  WAITING_CLASS = "build-wait",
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
  function next() {
    timer = 0;
    while (queue.length && active < MAX_ACTIVE) {
      const el = queue.shift();
      if (!waiting.has(el)) continue;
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
    showInView() {
      for (const el of waiting) if (isOnScreen(el)) show(el);
      queue = [];
    },
    start() {
      for (const el of waiting) observer.observe(el);
    },
  };
}