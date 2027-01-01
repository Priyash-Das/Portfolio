import { initParticles } from "../modules/particles.js";
import { initCursor } from "../modules/cursor.js";
import { initGlassBackground } from "../modules/glassBackground.js";
import { initPreloader } from "../modules/preloader.js";
import { initPageSwarm } from "../modules/pageSwarm.js";
import { initContentProtection } from "../modules/contentProtection.js";
document.addEventListener("DOMContentLoaded", () => {
  initContentProtection();
  document.addEventListener(
    "preloader:reveal",
    (e) => {
      initParticles();
      initCursor(e.detail?.pointer);
      initGlassBackground();
    },
    { once: true },
  );
  const swarm = initPageSwarm({
    layers: [
      [".confirmation-card, .email-preview", "frame"],
      [".email-icon, .back-btn", "box"],
      [".confirmation-header h1, .email-to, .email-content", "text"],
    ],
    buildMs: 2600,
    sweepMs: 1600,
  });
  initPreloader({
    contentSelector: ".confirmation-container",
    messages: [
      " ",
      " ",
      "SENDING SIGNAL",
      " ",
      " ",
      " ",
      "Wait a momment, we are confirming your delivery",
      "PLEASE WAIT",
      " ",
      " ",
      ". . . . . . . . . . . . . . . . . . . .",
      " ",
      "ALMOST DONE",
      " ",
      " ",
      " ",
      " ",
      " ",
      "DELIVERY CONFIRMED",
    ],
    messageDelayMs: 110,
    finalMessageDelayMs: 600,
    finishDelayMs: 200,
    minDurationMs: 1800,
    sweep: swarm?.sweep ?? {},
    swarm: swarm?.intro,
  });
});
