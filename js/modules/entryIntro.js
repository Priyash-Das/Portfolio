import { createCursorSweep } from "./cursorSweep.js";
/*
 * Plays the entry sequence inside `host`, an element covering the viewport:
 * optional swarm build, then the sweep, then a fade. Click or Esc skips.
 * `host` is removed at the end.
 */
export function createSweepIntro(
  host,
  {
    durationMs = 2600,
    fadeMs = 400,
    skipFadeMs = 200,
    swarm = null,
    onReveal,
    onDone,
  } = {},
) {
  let pointer = null,
    cursorSweep = null,
    isRevealed = false,
    isClosing = false;
  function onPointerMove(e) {
    if (e.pointerType === "mouse") pointer = { x: e.clientX, y: e.clientY };
  }
  function onKeyDown(e) {
    if (e.key === "Escape") skip();
  }
  function skip() {
    close(skipFadeMs);
  }
  function reveal() {
    if (isRevealed) return;
    isRevealed = true;
    onReveal?.(pointer);
  }
  // Single exit for finishing, skipping, reduced motion and errors.
  async function close(ms) {
    if (isClosing) return;
    isClosing = true;
    window.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("keydown", onKeyDown);
    host.removeEventListener("click", skip);
    cursorSweep?.stop();
    swarm?.release();
    host.style.pointerEvents = "none";
    reveal();
    host.animate?.([{ opacity: 1 }, { opacity: 0 }], {
      duration: ms,
      easing: "ease-out",
      fill: "forwards",
    });
    await wait(ms);
    host.remove();
    onDone?.();
  }
  async function play() {
    if (isClosing) return;
    try {
      cursorSweep = createCursorSweep(host, {
        durationMs: Math.max(0, durationMs - fadeMs),
        pointer,
      });
      if (cursorSweep) {
        host.classList.add("sweeping");
        reveal();
        await framesSettled();
        if (swarm && !isClosing) await swarm.build(cursorSweep.cover);
        if (isClosing) return;
        host.classList.add("wiping");
        swarm?.ride(cursorSweep.head);
        cursorSweep.start();
        await cursorSweep.finished;
      }
    } catch (error) {
      console.error("Entry sweep failed, falling back to a fade.", error);
    }
    close(fadeMs);
  }
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  document.addEventListener("keydown", onKeyDown);
  host.addEventListener("click", skip);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    close(skipFadeMs);
  } else {
    const hint = document.createElement("p");
    hint.className = "preloader-skip";
    hint.textContent = "Click or press Esc to skip";
    host.appendChild(hint);
    swarm?.begin();
  }
  return { play, isOver: () => isClosing };
}
// The first paint of the cube and glass shards stalls for a moment. Hold the
// opaque cover until frames are steady so the sweep itself never stutters.
function framesSettled({ steadyFrames = 8, maxFrameMs = 40, timeoutMs = 1200 } = {}) {
  return new Promise((resolve) => {
    let last = 0,
      steady = 0,
      rafId = requestAnimationFrame(check);
    const timer = setTimeout(() => {
      cancelAnimationFrame(rafId);
      resolve();
    }, timeoutMs);
    function check(now) {
      steady = last && now - last <= maxFrameMs ? steady + 1 : 0;
      last = now;
      if (steady >= steadyFrames) {
        clearTimeout(timer);
        resolve();
        return;
      }
      rafId = requestAnimationFrame(check);
    }
  });
}
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
