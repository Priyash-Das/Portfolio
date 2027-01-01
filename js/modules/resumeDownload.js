const overlay = document.getElementById("resume-overlay"),
  glitchText = document.getElementById("glitch-text"),
  progressBar = document.getElementById("progress-bar"),
  prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)"),
  HACK_MESSAGES = [
    "---INITIATING CONNECTION---",
    "---ACCESSING SECURE FILES---",
    "---DECRYPTING RESUME.PDF---",
    "-----DOWNLOAD IMMINENT-----",
  ];
// A little longer than the overlay's own fade (--duration-base).
const FADE_OUT_MS = 600;
let isDownloadInProgress = !1,
  closeTimer = 0;
// The overlay is display: none while closed, so it is laid out first and faded
// in second, and only removed again once the fade out has finished.
function openOverlay() {
  clearTimeout(closeTimer);
  overlay.classList.add("is-open");
  overlay.getBoundingClientRect();
  overlay.classList.add("visible");
}
function closeOverlay() {
  overlay.classList.remove("visible");
  closeTimer = setTimeout(
    () => overlay.classList.remove("is-open"),
    FADE_OUT_MS,
  );
}
export function initResumeDownload() {
  if (!overlay || !glitchText || !progressBar) return;
  [
    document.getElementById("resume-download-btn"),
    document.getElementById("resume-download-btn-m"),
  ].forEach((e) => {
    e &&
      e.addEventListener("click", (t) => {
        (t.preventDefault(),
          isDownloadInProgress || startDownloadSequence(e.href));
      });
  });
}
async function startDownloadSequence(e) {
  if (isDownloadInProgress) return;
  isDownloadInProgress = !0;
  let t = null;
  try {
    (openOverlay(),
      overlay.classList.add("downloading"),
      (overlay.dataset.phase = "boot"),
      setGlitchText(HACK_MESSAGES[0]),
      setProgress(0),
      prefersReducedMotion.matches ||
      ((t = startOverlayFlicker()), triggerGlitchBurst()),
      await wait(260));
    for (let e = 0; e < HACK_MESSAGES.length; e++) {
      setGlitchText(HACK_MESSAGES[e]);
      (setProgress(((e + 1) / HACK_MESSAGES.length) * 100),
        (overlay.dataset.phase =
          e >= HACK_MESSAGES.length - 2 ? "critical" : "loading"),
        prefersReducedMotion.matches || triggerGlitchBurst(),
        await wait(620));
    }
    ((overlay.dataset.phase = "complete"),
      setGlitchText("---SENT! CHECK YOUR DOWNLOADS, FAM---"),
      prefersReducedMotion.matches || triggerGlitchBurst(210),
      await wait(1e3));
    const r = document.createElement("a");
    ((r.href = e),
      r.setAttribute("download", "Priyash-Resume.pdf"),
      document.body.appendChild(r),
      r.click(),
      document.body.removeChild(r));
  } finally {
    (t && window.clearInterval(t),
      overlay.style.removeProperty("--overlay-flicker"),
      overlay.style.removeProperty("--overlay-shift-x"),
      overlay.style.removeProperty("--overlay-shift-y"),
      overlay.classList.remove("downloading", "glitch-burst"),
      (overlay.dataset.phase = ""),
      closeOverlay(),
      setProgress(0),
      setGlitchText(""),
      (isDownloadInProgress = !1));
  }
}
function setGlitchText(e) {
  ((glitchText.textContent = e), (glitchText.dataset.text = e));
}
function setProgress(e) {
  const t = Math.max(0, Math.min(e, 100));
  progressBar.style.setProperty("--progress-scale", t / 100);
}
function startOverlayFlicker() {
  return window.setInterval(() => {
    const e = 0.78 + 0.22 * Math.random(),
      t = 4 * (Math.random() - 0.5),
      r = 3 * (Math.random() - 0.5);
    (overlay.style.setProperty("--overlay-flicker", e.toFixed(3)),
      overlay.style.setProperty("--overlay-shift-x", `${t.toFixed(2)}px`),
      overlay.style.setProperty("--overlay-shift-y", `${r.toFixed(2)}px`));
  }, 90);
}
function triggerGlitchBurst(e = 130) {
  (overlay.classList.add("glitch-burst"),
    window.setTimeout(() => {
      overlay.classList.remove("glitch-burst");
    }, e));
}
function wait(e) {
  return new Promise((t) => setTimeout(t, e));
}
