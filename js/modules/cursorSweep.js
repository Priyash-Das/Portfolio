const COVER_COLOR = "#05080f",
  GRID_COLOR = "rgba(56, 189, 248, 0.08)",
  GRID_SIZE = 40,
  STALL_GRACE_MS = 600,
  MAX_PATH_STEPS = 24;
function createStamp(radius, stops) {
  const stamp = document.createElement("canvas"),
    size = Math.ceil(radius * 2);
  stamp.width = stamp.height = size;
  const c = stamp.getContext("2d"),
    gradient = c.createRadialGradient(radius, radius, 0, radius, radius, radius);
  stops.forEach(([offset, color]) => gradient.addColorStop(offset, color));
  c.fillStyle = gradient;
  c.fillRect(0, 0, size, size);
  return stamp;
}
function createBrush(radius) {
  const glowRadius = radius * 1.25;
  return {
    radius,
    glowRadius,
    eraser: createStamp(radius, [
      [0, "rgba(0, 0, 0, 1)"],
      [0.6, "rgba(0, 0, 0, 0.9)"],
      [1, "rgba(0, 0, 0, 0)"],
    ]),
    glow: createStamp(glowRadius, [
      [0, "rgba(34, 211, 238, 0.22)"],
      [0.7, "rgba(56, 189, 248, 0.16)"],
      [1, "rgba(56, 189, 248, 0)"],
    ]),
  };
}
function paintCover(ctx, width, height) {
  ctx.fillStyle = COVER_COLOR;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = GRID_COLOR;
  for (let x = 0; x < width; x += GRID_SIZE) ctx.fillRect(x, 0, 1, height);
  for (let y = 0; y < height; y += GRID_SIZE) ctx.fillRect(0, y, width, 1);
}
/*
 * Paints an opaque cover into `host` and wipes it away along the pointer and
 * along an automatic path. Returns null when canvas is unavailable.
 * `finished` resolves once the sweep ends or stop() is called; the canvas is
 * left in place so the caller can fade out whatever is left of the cover.
 */
export function createCursorSweep(host, { durationMs = 2200, pointer = null } = {}) {
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d");
  if (!ctx) return null;
  canvas.className = "sweep-canvas";
  canvas.setAttribute("aria-hidden", "true");
  let width = 0,
    height = 0,
    lanes = 3,
    pointerBrush,
    autoBrush,
    rafId = 0,
    stallTimer = 0,
    startedAt = 0,
    lastProgress = 0,
    lastPointer = pointer,
    lastAuto = null,
    queue = pointer ? [pointer] : [],
    isStopped = false,
    isSweeping = false,
    resolveFinished;
  const finished = new Promise((resolve) => {
    resolveFinished = resolve;
  });
  function measure() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    lanes = height > width ? 5 : 3;
    pointerBrush = createBrush(
      Math.min(170, Math.max(70, Math.min(width, height) * 0.16)),
    );
    autoBrush = createBrush((height / lanes) * 0.8);
  }
  function stroke(brush, from, to) {
    const dx = to.x - from.x,
      dy = to.y - from.y,
      steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (brush.radius * 0.3)));
    for (const [stamp, radius, mode] of [
      [brush.glow, brush.glowRadius, "source-atop"],
      [brush.eraser, brush.radius, "destination-out"],
    ]) {
      ctx.globalCompositeOperation = mode;
      for (let i = 1; i <= steps; i++)
        ctx.drawImage(
          stamp,
          from.x + (dx * i) / steps - radius,
          from.y + (dy * i) / steps - radius,
        );
    }
    ctx.globalCompositeOperation = "source-over";
  }
  function autoPoint(t) {
    return {
      x: width * (0.5 - 0.5 * Math.cos(Math.PI * lanes * t)),
      y: height * t,
    };
  }
  function frame(now) {
    if (!startedAt) startedAt = now;
    const t = Math.min(1, Math.max(0, (now - startedAt) / durationMs)),
      steps = Math.min(MAX_PATH_STEPS, Math.ceil((t - lastProgress) * 60));
    for (let i = 1; i <= steps; i++) {
      const point = autoPoint(lastProgress + ((t - lastProgress) * i) / steps);
      stroke(autoBrush, lastAuto || point, point);
      lastAuto = point;
    }
    lastProgress = t;
    for (const point of queue) {
      stroke(pointerBrush, lastPointer || point, point);
      lastPointer = point;
    }
    queue = [];
    if (t >= 1) {
      stop();
      return;
    }
    rafId = requestAnimationFrame(frame);
  }
  function onPointerMove(e) {
    queue.push({ x: e.clientX, y: e.clientY });
  }
  function onPointerDown(e) {
    if (e.pointerType !== "mouse") lastPointer = null;
  }
  // Lets the swarm open finished areas before the sweep clears the rest.
  const cover = {
    onReset: null,
    cut({ x, y, w, h }) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "#000";
      ctx.fillRect(x, y, w, h);
      ctx.globalCompositeOperation = "source-over";
    },
    cutFrame({ x, y, w, h }) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 22;
      ctx.strokeRect(x, y, w, h);
      ctx.globalCompositeOperation = "source-over";
    },
  };
  function onResize() {
    if (!isSweeping) {
      measure();
      paintCover(ctx, width, height);
      cover.onReset?.();
      return;
    }
    const previous = document.createElement("canvas");
    previous.width = canvas.width;
    previous.height = canvas.height;
    previous.getContext("2d").drawImage(canvas, 0, 0);
    measure();
    ctx.drawImage(previous, 0, 0, width, height);
    lastAuto = null;
  }
  function stop() {
    if (isStopped) return;
    isStopped = true;
    cancelAnimationFrame(rafId);
    clearTimeout(stallTimer);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("resize", onResize);
    resolveFinished();
  }
  measure();
  paintCover(ctx, width, height);
  host.appendChild(canvas);
  window.addEventListener("resize", onResize);
  return {
    finished,
    stop,
    cover,
    head: () => lastAuto || autoPoint(0),
    start() {
      if (isStopped) return;
      isSweeping = true;
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerdown", onPointerDown, { passive: true });
      // rAF pauses in background tabs; never let that leave the cover up.
      stallTimer = setTimeout(stop, durationMs + STALL_GRACE_MS);
      rafId = requestAnimationFrame(frame);
    },
  };
}
