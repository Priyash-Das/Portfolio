/*
 * The pulsing underline below each heading on the about page, 60px to 100px.
 *
 * about.css animates its width, which makes the browser lay out and repaint the
 * page on every frame, forever. Here the same line is made of two still pieces
 * that only slide, which the graphics card does alone:
 *   body - the left end, seen through a window whose right edge moves
 *   tip  - the right end, moving with that edge
 * Without this module, or with reduced motion, the CSS version stays in place.
 */
const MIN_WIDTH = 60,
  MAX_WIDTH = 100,
  TRAVEL = MAX_WIDTH - MIN_WIDTH,
  PULSE_MS = 2000,
  reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
// CSS ease-in-out, cubic-bezier(0.42, 0, 0.58, 1): the time at which the curve
// reaches `progress`.
function timeAt(progress) {
  let low = 0,
    high = 1;
  for (let i = 0; i < 24; i++) {
    const s = (low + high) / 2;
    if (3 * s * s - 2 * s * s * s < progress) low = s;
    else high = s;
  }
  const s = low;
  return 3 * (1 - s) * (1 - s) * s * 0.42 + 3 * (1 - s) * s * s * 0.58 + s ** 3;
}
// The line grows in whole device pixels, as it does when the width animates.
// Whole steps also keep the joint between the two pieces invisible.
function createSteps() {
  const step = 1 / Math.max(1, Math.round(window.devicePixelRatio || 1)),
    count = TRAVEL / step,
    steps = [{ offset: 0, grown: 0 }];
  for (let i = 1; i <= count; i++)
    steps.push({ offset: timeAt((i - 0.5) / count) / 2, grown: i * step });
  for (let i = count - 1; i >= 0; i--)
    steps.push({ offset: 1 - timeAt((i + 0.5) / count) / 2, grown: i * step });
  steps.push({ offset: 1, grown: 0 });
  return steps;
}
function slide(el, steps, toX) {
  return el.animate(
    steps.map(({ offset, grown }) => ({
      offset,
      easing: "step-end",
      transform: `translateX(${toX(grown)}px)`,
    })),
    { duration: PULSE_MS, iterations: Infinity },
  );
}
function piece(className, parent) {
  const el = document.createElement("span");
  el.className = className;
  parent.appendChild(el);
  return el;
}
function createLine(heading, steps) {
  const line = document.createElement("span");
  line.className = "pulse";
  line.setAttribute("aria-hidden", "true");
  const body = piece("pulse-body", line),
    bar = piece("pulse-bar", body),
    tip = piece("pulse-tip", line);
  piece("pulse-bar", tip);
  heading.appendChild(line);
  heading.classList.add("has-pulse");
  return [
    slide(body, steps, (grown) => grown - TRAVEL),
    slide(bar, steps, (grown) => TRAVEL - grown),
    slide(tip, steps, (grown) => grown),
  ];
}
export function initUnderlinePulse(headings) {
  if (reducedMotion.matches || !Element.prototype.animate) return;
  const steps = createSteps(),
    lines = new Map();
  for (const heading of headings) lines.set(heading, createLine(heading, steps));
  // Run only the lines that can be seen. The shared start time keeps them all
  // pulsing together.
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries)
        for (const animation of lines.get(target)) {
          if (isIntersecting) {
            animation.play();
            animation.startTime = 0;
          } else animation.pause();
        }
    },
    { rootMargin: "60px" },
  );
  for (const heading of headings) observer.observe(heading);
  reducedMotion.addEventListener("change", () => {
    observer.disconnect();
    for (const heading of headings) {
      heading.querySelector(".pulse")?.remove();
      heading.classList.remove("has-pulse");
    }
  });
}
