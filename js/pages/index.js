import { initPreloader } from "../modules/preloader.js";
import { CubeController } from "../modules/cubeController.js";
import { initParticles } from "../modules/particles.js";
import { initCursor } from "../modules/cursor.js";
import { initResumeDownload } from "../modules/resumeDownload.js";
import { initContactForm } from "../modules/contactForm.js";
import { showMobileToasts } from "../modules/mobileToasts.js";
import { initGlassBackground } from "../modules/glassBackground.js";
import { initExperienceAccordion } from "../modules/experienceAccordion.js";
import { initSwarm } from "../modules/swarmExperience.js";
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
  document.addEventListener("preloader:done", showMobileToasts, { once: true });
  const swarm = initSwarm({ buildMs: 3600 });
  initPreloader({
    messageDelayMs: 110,
    finalMessageDelayMs: 600,
    finishDelayMs: 200,
    sweep: { durationMs: 1800 },
    swarm: swarm?.intro,
  });
  if (document.getElementById("cube")) CubeController.init();
  initResumeDownload();
  const form = document.getElementById("confirmation-contact-form");
  if (form) initContactForm(form);
  initExperienceAccordion();
});
