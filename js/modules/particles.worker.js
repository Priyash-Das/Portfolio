import { createParticleField } from "./particleField.js";
let field = null;
self.onmessage = ({ data: { call, canvas, size } }) => {
  if (canvas) field = createParticleField(canvas, canvas.getContext("2d"));
  field?.[call]?.(size);
};
const isSupported =
  typeof requestAnimationFrame === "function" &&
  !!new OffscreenCanvas(1, 1).getContext("2d");
self.postMessage(isSupported ? "ready" : "unsupported");