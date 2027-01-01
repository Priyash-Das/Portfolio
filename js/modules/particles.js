import { createParticleField } from "./particleField.js";
/*
 * Background particles. A worker draws them when the browser allows it, so the
 * page's own thread can rest between interactions. Otherwise the page draws
 * them itself; they look the same either way.
 */
const canvas = document.getElementById("particle-canvas"),
  WORKER_TIMEOUT_MS = 5e3,
  smallViewport = window.matchMedia("(max-width: 500px)");
let field = null,
  fieldReady = null,
  resizeTimer = 0,
  isInitialized = false;
function loadWorker() {
  return new Promise((resolve) => {
    let worker = null;
    const giveUp = () => {
      worker?.terminate();
      resolve(null);
    };
    try {
      worker = new Worker(new URL("./particles.worker.js", import.meta.url), {
        type: "module",
      });
    } catch {
      giveUp();
      return;
    }
    const timer = setTimeout(giveUp, WORKER_TIMEOUT_MS);
    worker.onerror = (e) => {
      e.preventDefault();
      clearTimeout(timer);
      giveUp();
    };
    worker.onmessage = ({ data }) => {
      clearTimeout(timer);
      if (data === "ready") resolve(worker);
      else giveUp();
    };
  });
}
// Started with the page, so the field is ready when the preloader lifts.
const workerReady =
  canvas?.transferControlToOffscreen && window.Worker && !smallViewport.matches
    ? loadWorker()
    : null;
async function createField() {
  const worker = await workerReady;
  if (!worker) {
    const ctx = canvas.getContext("2d");
    return ctx && createParticleField(canvas, ctx);
  }
  const offscreen = canvas.transferControlToOffscreen();
  worker.postMessage({ canvas: offscreen }, [offscreen]);
  const send = (call) => (size) => worker.postMessage({ call, size });
  return {
    resize: send("resize"),
    populate: send("populate"),
    start: send("start"),
    stop: send("stop"),
  };
}
function fitToViewport() {
  const width = window.innerWidth,
    height = window.innerHeight;
  canvas.style.width = width + "px";
  canvas.style.height = height + "px";
  field.resize({ width, height, dpr: window.devicePixelRatio || 1 });
}
function onResize() {
  // Phones never show the particles, so they need no canvas memory either.
  if (!field || smallViewport.matches) return;
  fitToViewport();
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => field.populate(), 150);
}
async function show() {
  if (!field) {
    field = await (fieldReady ??= createField());
    if (!field) return;
    fitToViewport();
    field.populate();
  }
  if (!smallViewport.matches) field.start();
}
export function initParticles() {
  if (!canvas || isInitialized) return;
  isInitialized = true;
  window.addEventListener("resize", onResize);
  smallViewport.addEventListener("change", (e) =>
    e.matches ? field?.stop() : show(),
  );
  if (!smallViewport.matches) show();
}
