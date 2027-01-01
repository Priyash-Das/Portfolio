import { createParticleField } from "./particleField.js";
/*
 * Draws the particles away from the page's own thread. Says "ready" only when
 * everything it needs exists; until then particles.js keeps the canvas.
 */
let field = null;
self.onmessage = ({ data: { call, canvas, size } }) => {
  if (canvas) field = createParticleField(canvas, canvas.getContext("2d"));
  field?.[call]?.(size);
};
const isSupported =
  typeof requestAnimationFrame === "function" &&
  !!new OffscreenCanvas(1, 1).getContext("2d");
self.postMessage(isSupported ? "ready" : "unsupported");
