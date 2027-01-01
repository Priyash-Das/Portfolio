import { initParticles } from "../modules/particles.js";
import { initCursor } from "../modules/cursor.js";
import { initGlassBackground } from "../modules/glassBackground.js";
import { initPreloader } from "../modules/preloader.js";
import { initPageSwarm } from "../modules/pageSwarm.js";
import { createBlockReveal } from "../modules/blockReveal.js";
import { initUnderlinePulse } from "../modules/underlinePulse.js";
import { initContentProtection } from "../modules/contentProtection.js";
document.addEventListener("DOMContentLoaded", () => {
  initContentProtection();
  initUnderlinePulse(document.querySelectorAll(".content-section h3"));
  document.addEventListener(
    "preloader:reveal",
    (e) => {
      initParticles();
      initCursor(e.detail?.pointer);
      initGlassBackground();
    },
    { once: true },
  );
  const sections = document.querySelectorAll(".content-section");
  let blocks = null;
  const swarm = initPageSwarm({
    layers: [
      [".about-card-main", "frame"],
      [".profile-photo, .content-section .social-link", "box"],
      [
        ".about-name, .content-section h3, .content-section p, .content-section li",
        "text",
      ],
    ],
    onBuild: () => blocks?.showInView(),
  });
  if (swarm) {
    // The blocks inside each section are revealed one by one instead.
    sections.forEach((section) => section.classList.add("visible"));
    blocks = createBlockReveal(
      document.querySelectorAll(
        ".content-section :is(h3, p, li, .social-link)",
      ),
      swarm.drawBox,
    );
    document.addEventListener("preloader:reveal", blocks.showInView, {
      once: true,
    });
    document.addEventListener("preloader:done", blocks.start, { once: true });
  }
  initPreloader({
    contentSelector: ".about-page .container",
    messages: [
      " ",
      "LOADING PROFILE DATA",
      " ",
      "PLEASE WAIT",
      " ",
      " ",
      "Wait a moment, fetching data from the server",
      " ",
      ". . . . . . . . . . . . . . . . . . . .",
      " ",
      " ",
      " ",
      "ALMOST THERE",
      ". . . . . . . . . . . . . . . . .",
      " ",
      " ",
      "PAGE IS LOADED SUCCESSFULLY",
    ],
    messageDelayMs: 110,
    finalMessageDelayMs: 600,
    finishDelayMs: 200,
    minDurationMs: 1800,
    sweep: swarm?.sweep ?? {},
    swarm: swarm?.intro,
  });
  if (!swarm && sections.length > 0) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 },
    );
    sections.forEach((section) => observer.observe(section));
  }
});
