import { createSweepIntro } from "./entryIntro.js";
const STATUS_MESSAGES = [
  " ",
  "INITIATING CORE SYSTEMS",
  "COMPILING PIXEL SHADERS",
  "DECRYPTING VIBE MATRIX",
  "AUTHENTICATION COMPLETED | SYSTEM ALMOST READY",
  " ",
  " ",
  "PROCESSING",
  ". . . . . . . . . . . . . . . . . . . .",
  "EVERYTHING IS DONE",
  " ",
  " ",
  " ",
  " ",
  " ",
  " ",
  "Let's Guuu !!",
],
  TYPING_SPEED_MS = 4.5;
function dispatchReveal(pointer = null) {
  document.dispatchEvent(
    new CustomEvent("preloader:reveal", { detail: { pointer } }),
  );
}
function dispatchDone() {
  document.dispatchEvent(new CustomEvent("preloader:done"));
}
export function initPreloader({
  contentSelector: contentSel = ".portfolio-container",
  messages = STATUS_MESSAGES,
  startDelayMs = 300,
  messageDelayMs = 200,
  finalMessageDelayMs = 1e3,
  finishDelayMs = 800,
  minDurationMs = 0,
  sweep = null,
  swarm = null,
} = {}) {
  const preloader = document.getElementById("preloader"),
    statusText = document.getElementById("status-text"),
    content = document.querySelector(contentSel);
  if (!preloader || !statusText || !content) {
    dispatchReveal();
    dispatchDone();
    return;
  }
  const intro = sweep
    ? createSweepIntro(preloader, {
        ...sweep,
        swarm,
        onReveal: (pointer) => {
          content.classList.add("visible");
          dispatchReveal(pointer);
        },
        onDone: dispatchDone,
      })
    : null;
  if (intro?.isOver()) return;
  const startedAt = performance.now();
  async function typeMessage(msg) {
    statusText.textContent = "";
    for (let i = 0; i < msg.length; i++) {
      if (intro?.isOver()) return;
      statusText.textContent += msg[i];
      await wait(TYPING_SPEED_MS);
    }
  }
  setTimeout(async function () {
    for (let i = 0; i < messages.length; i++) {
      if (intro?.isOver()) return;
      await typeMessage(messages[i]);
      await wait(i === messages.length - 1 ? finalMessageDelayMs : messageDelayMs);
    }
    const elapsed = performance.now() - startedAt;
    if (elapsed < minDurationMs) await wait(minDurationMs - elapsed);
    statusText.style.color = "var(--color-primary-hi)";
    setTimeout(() => {
      if (intro) {
        intro.play();
        return;
      }
      preloader.classList.add("hidden");
      content.classList.add("visible");
      dispatchReveal();
      dispatchDone();
    }, finishDelayMs);
  }, startDelayMs);
}
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
