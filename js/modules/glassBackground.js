const SHARD_COUNT = 12,
  DEBRIS_COUNT = 15,
  OVERLAP_CHECK_MS = 300,
  // Covers the 3px blur plus how far a shard can drift between two checks.
  OVERLAP_MARGIN = 20,
  smallViewport = window.matchMedia("(max-width: 500px)");
let built = false;
function randomBetween(min, max) {
  return Math.random() * (max - min) + min;
}
// Each piece gets its own keyframes with the values written in. Shared keyframes
// reading var() look the same, but the browser resolves them again every frame.
function tumbleKeyframes(name, from, to) {
  return `@keyframes ${name} {
  0% { transform: translate3d(${from}) rotateX(0) rotateY(0) rotateZ(0); opacity: 0; }
  10%, 90% { opacity: 1; }
  100% { transform: translate3d(${to}) rotateX(360deg) rotateY(180deg) rotateZ(45deg); opacity: 0; }
}`;
}
function driftKeyframes(name, to) {
  return `@keyframes ${name} {
  0% { transform: translate3d(0, 0, 0); opacity: 0; }
  50% { opacity: 0.8; }
  100% { transform: translate3d(${to}); opacity: 0; }
}`;
}
/*
 * A shard's blur only shows where it covers an earlier shard: behind it there is
 * otherwise nothing but a smooth gradient. Blur is costly, so switch it on just
 * before two shards meet and off once they have parted.
 */
function trackOverlaps(shards) {
  function check() {
    if (document.hidden) return;
    const boxes = shards.map((shard) => shard.getBoundingClientRect());
    boxes.forEach((b, i) => {
      const isOverlapping = boxes
        .slice(0, i)
        .some(
          (a) =>
            a.left < b.right + OVERLAP_MARGIN &&
            a.right > b.left - OVERLAP_MARGIN &&
            a.top < b.bottom + OVERLAP_MARGIN &&
            a.bottom > b.top - OVERLAP_MARGIN,
        );
      shards[i].classList.toggle("is-overlapping", isOverlapping);
    });
  }
  check();
  setInterval(check, OVERLAP_CHECK_MS);
  document.addEventListener("visibilitychange", check);
}
function build() {
  if (built) return;
  built = true;
  let container = document.getElementById("glass-void");
  if (!container) {
    container = document.createElement("div");
    container.id = "glass-void";
    document.body.prepend(container);
  }
  const fragment = document.createDocumentFragment(),
    keyframes = [],
    shards = [];
  for (let i = 0; i < SHARD_COUNT; i++) {
    const wrap = document.createElement("div");
    wrap.classList.add("shard-wrap");
    if (Math.random() > 0.8) wrap.classList.add("neon-shard");
    const shard = document.createElement("div");
    shard.classList.add("glass-shard");
    shard.style.setProperty("--p1", `${randomBetween(0, 40)}% 0%`);
    shard.style.setProperty("--p2", `100% ${randomBetween(0, 40)}%`);
    shard.style.setProperty("--p3", `${randomBetween(60, 100)}% 100%`);
    shard.style.setProperty("--p4", `0% ${randomBetween(60, 100)}%`);
    wrap.style.width = `${randomBetween(50, 200)}px`;
    wrap.style.height = `${randomBetween(50, 200)}px`;
    wrap.style.left = `${randomBetween(-10, 100)}%`;
    wrap.style.top = `${randomBetween(-10, 100)}%`;
    const from = `0px, 0px, ${randomBetween(-500, -100)}px`,
      to = `${randomBetween(-50, 50)}px, ${randomBetween(-50, 50)}px, ${randomBetween(-50, 50)}px`;
    keyframes.push(tumbleKeyframes(`tumble-${i}`, from, to));
    wrap.style.animationName = `tumble-${i}`;
    const duration = randomBetween(25, 40);
    wrap.style.animationDuration = `${duration}s`;
    wrap.style.animationDelay = `-${randomBetween(0, duration)}s`;
    wrap.appendChild(shard);
    shards.push(shard);
    fragment.appendChild(wrap);
  }
  for (let i = 0; i < DEBRIS_COUNT; i++) {
    const debris = document.createElement("div");
    debris.classList.add("debris");
    const size = randomBetween(1, 3);
    debris.style.width = `${size}px`;
    debris.style.height = `${size}px`;
    debris.style.left = `${randomBetween(0, 100)}%`;
    debris.style.top = `${randomBetween(0, 100)}%`;
    keyframes.push(
      driftKeyframes(
        `float-debris-${i}`,
        `${randomBetween(-20, 20)}px, ${randomBetween(-20, 20)}px, 0`,
      ),
    );
    debris.style.animationName = `float-debris-${i}`;
    const duration = randomBetween(6, 12);
    debris.style.animationDuration = `${duration}s`;
    debris.style.animationDelay = `-${randomBetween(0, duration)}s`;
    fragment.appendChild(debris);
  }
  const style = document.createElement("style");
  style.textContent = keyframes.join("\n");
  document.head.appendChild(style);
  container.appendChild(fragment);
  trackOverlaps(shards);
}
function onViewportChange(e) {
  if (!e.matches && !built) {
    build();
    smallViewport.removeEventListener("change", onViewportChange);
  }
}
export function initGlassBackground() {
  if (built) return;
  if (smallViewport.matches) {
    smallViewport.addEventListener("change", onViewportChange);
    return;
  }
  build();
}
