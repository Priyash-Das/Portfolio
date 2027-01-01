/*
 * Cursor swarm engine: one canvas, one frame loop, no dependencies.
 * It only draws. Page elements are measured, never changed or cloned, and the
 * canvas ignores pointer events so everything below stays clickable.
 */
// Matches --color-primary-hi and --color-primary in variables.css.
const SWARM_COLOR = "#22d3ee",
  GUIDE_COLOR = "#38bdf8",
  CURSOR_SCALE = 0.92,
  SPRITE_PAD = 7,
  SPRITE_BOX = 30,
  SPRITE_RESOLUTION = 3,
  ARROW_HEADING = (-3 * Math.PI) / 4,
  TRAVEL = 0.35,
  MARK_FADE_MS = 450,
  IDLE_AFTER_MS = 1800,
  AVOID_RADIUS = 90,
  RULER = 16,
  TEXT_PAD = 5;
const clamp01 = (v) => Math.min(1, Math.max(0, v)),
  lerp = (a, b, t) => a + (b - a) * t,
  ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// One pre-drawn glowing arrow shared by every cursor.
function createSprite() {
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = SPRITE_BOX * SPRITE_RESOLUTION;
  const c = sprite.getContext("2d");
  c.scale(SPRITE_RESOLUTION, SPRITE_RESOLUTION);
  c.translate(SPRITE_PAD, SPRITE_PAD);
  c.scale(CURSOR_SCALE, CURSOR_SCALE);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(5, 16);
  c.lineTo(8.4, 8.9);
  c.lineTo(15.5, 5.6);
  c.closePath();
  c.lineJoin = "round";
  c.lineWidth = 1.8;
  c.strokeStyle = "rgba(224, 242, 254, 0.95)";
  c.shadowColor = SWARM_COLOR;
  c.shadowBlur = 5 * SPRITE_RESOLUTION;
  c.stroke();
  c.shadowBlur = 0;
  c.fillStyle = SWARM_COLOR;
  c.fill();
  return sprite;
}
function intersect(r, clip) {
  const x = Math.max(r.left, clip.left),
    y = Math.max(r.top, clip.top);
  return {
    x,
    y,
    w: Math.max(0, Math.min(r.right, clip.right) - x),
    h: Math.max(0, Math.min(r.bottom, clip.bottom) - y),
  };
}
// Live box of a task's element, cropped to its scroll container.
export function measure({ el, clip }) {
  const r = el.getBoundingClientRect();
  return clip
    ? intersect(r, clip.getBoundingClientRect())
    : { x: r.left, y: r.top, w: r.width, h: r.height };
}
const range = document.createRange();
function measureLines(task) {
  const bounds = task.clip?.getBoundingClientRect(),
    lines = [];
  range.selectNodeContents(task.el);
  for (const raw of range.getClientRects()) {
    const r = bounds
      ? intersect(raw, bounds)
      : { x: raw.left, y: raw.top, w: raw.width, h: raw.height };
    if (r.w < 1 || r.h < 1) continue;
    const line = lines.find(
      (l) => Math.min(l.y + l.h, r.y + r.h) - Math.max(l.y, r.y) > 0.5 * r.h,
    );
    if (!line) {
      lines.push(r);
      continue;
    }
    const right = Math.max(line.x + line.w, r.x + r.w),
      bottom = Math.max(line.y + line.h, r.y + r.h);
    line.x = Math.min(line.x, r.x);
    line.y = Math.min(line.y, r.y);
    line.w = right - line.x;
    line.h = bottom - line.y;
  }
  return lines;
}
export function createSwarm({ count }) {
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d");
  if (!ctx) return null;
  canvas.id = "swarm-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const sprite = createSprite();
  let width = 0,
    height = 0,
    rafId = 0,
    lastTime = 0,
    lastMoveAt = 0,
    flock = null,
    build = null,
    jobs = [],
    marks = [],
    alpha = 0,
    alphaTarget = 0,
    isDimmed = false,
    isParked = false,
    pointer = null;
  const agents = Array.from({ length: count }, (_, i) => ({
    phase: (i / count) * 2 * Math.PI,
    reach: 0.75 + ((i * 7) % 10) / 14,
    pull: 26 + ((i * 5) % 9) * 5,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    job: null,
  }));
  function allocate() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    if (isParked) return;
    allocate();
    wake();
  }
  // With nothing to draw (touch screens, swarm switched off), a full-screen
  // canvas still costs memory and blending, so give it back until needed.
  function park() {
    isParked = true;
    canvas.width = canvas.height = 0;
    canvas.style.display = "none";
  }
  function unpark() {
    isParked = false;
    allocate();
    canvas.style.display = "";
  }
  function onPointerMove(e) {
    if (e.pointerType === "touch") return;
    pointer = { x: e.clientX, y: e.clientY };
    lastMoveAt = performance.now();
    isDimmed = !!e.target?.closest?.("a, button, input, textarea");
    if (flock) wake();
  }
  function onPointerDown(e) {
    if (e.pointerType === "touch" || flock?.kind !== "follow") return;
    for (const a of agents) {
      const d = Math.hypot(a.x - e.clientX, a.y - e.clientY) || 1;
      a.vx += ((a.x - e.clientX) / d) * 420;
      a.vy += ((a.y - e.clientY) / d) * 420;
    }
    wake();
  }
  function wake() {
    if (rafId || !flock) return;
    if (isParked) unpark();
    lastTime = 0;
    rafId = requestAnimationFrame(frame);
  }
  function sleep() {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  /* ---------- drawing ---------- */
  function badge(text, x, y, color = SWARM_COLOR) {
    ctx.font = "600 10px ui-monospace, Consolas, monospace";
    const w = ctx.measureText(text).width + 10,
      left = Math.min(width - w - 2, Math.max(2, x - w / 2)),
      top = Math.min(height - 18, y);
    ctx.fillStyle = color;
    ctx.fillRect(left, top, w, 16);
    ctx.fillStyle = "#05080f";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(text, left + 5, top + 8.5);
  }
  function outline(r, opacity = 1, withSize = true) {
    if (r.w < 2 || r.h < 2) return;
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = SWARM_COLOR;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = "#05080f";
    for (const [hx, hy] of [
      [r.x, r.y],
      [r.x + r.w, r.y],
      [r.x, r.y + r.h],
      [r.x + r.w, r.y + r.h],
    ]) {
      ctx.fillRect(hx - 2.5, hy - 2.5, 5, 5);
      ctx.strokeRect(hx - 2.5, hy - 2.5, 5, 5);
    }
    if (withSize && r.w > 20)
      badge(
        `${Math.round(r.w)} × ${Math.round(r.h)}`,
        r.x + r.w / 2,
        r.y + r.h + 6,
      );
    ctx.globalAlpha = 1;
  }
  function drawGuide(job, position, opacity = 1) {
    ctx.globalAlpha = opacity;
    ctx.fillStyle = GUIDE_COLOR;
    if (job.axis === "x") ctx.fillRect(Math.round(position), 0, 1, height);
    else ctx.fillRect(0, Math.round(position), width, 1);
    ctx.globalAlpha = 1;
  }
  function drawRulers(opacity) {
    ctx.globalAlpha = opacity;
    ctx.fillStyle = "rgba(10, 15, 26, 0.92)";
    ctx.fillRect(0, 0, width, RULER);
    ctx.fillRect(0, 0, RULER, height);
    ctx.fillStyle = "rgba(148, 163, 184, 0.6)";
    ctx.font = "8px ui-monospace, Consolas, monospace";
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    for (let x = RULER; x < width; x += 10) {
      const major = (x - RULER) % 100 === 0;
      ctx.fillRect(x, major ? 4 : 11, 1, major ? 12 : 5);
      if (major) ctx.fillText(String(x - RULER), x + 3, 3);
    }
    for (let y = RULER; y < height; y += 10) {
      const major = (y - RULER) % 100 === 0;
      ctx.fillRect(major ? 4 : 11, y, major ? 12 : 5, 1);
    }
    ctx.globalAlpha = 1;
  }
  function drawAgent(a) {
    ctx.globalAlpha = a.job ? 1 : alpha;
    ctx.translate(a.x, a.y);
    ctx.rotate(a.angle);
    ctx.drawImage(sprite, -SPRITE_PAD, -SPRITE_PAD, SPRITE_BOX, SPRITE_BOX);
    ctx.rotate(-a.angle);
    ctx.translate(-a.x, -a.y);
    ctx.globalAlpha = 1;
  }
  /* ---------- jobs ---------- */
  // Removes the part of the cover a job has uncovered so far (0 to 1).
  function uncover(job, progress, measuredLines) {
    const cover = build?.cover;
    if (!cover || job.kind === "guide" || progress <= 0) return;
    if (job.kind !== "text") {
      if (progress < 1) return;
      const r = measure(job);
      if (job.kind === "frame") cover.cutFrame(r);
      else cover.cut(r);
      return;
    }
    const lines = measuredLines ?? measureLines(job);
    let left = lines.reduce((sum, l) => sum + l.w, 0) * progress;
    for (const l of lines) {
      if (left <= 0) break;
      const isFull = left >= l.w;
      cover.cut({
        x: l.x - TEXT_PAD,
        y: l.y - 2,
        w: Math.min(left, l.w) + TEXT_PAD + (isFull ? TEXT_PAD : 0),
        h: l.h + 4,
      });
      left -= l.w;
    }
  }
  function caretAt(job, progress, lines) {
    let left = lines.reduce((sum, l) => sum + l.w, 0) * progress;
    for (const l of lines) {
      if (left <= l.w) return { x: l.x + left, y: l.y, h: l.h };
      left -= l.w;
    }
    const last = lines.at(-1);
    return last
      ? { x: last.x + last.w, y: last.y, h: last.h }
      : { ...measure(job), h: 0 };
  }
  function startPoint(job) {
    if (job.kind === "guide")
      return job.axis === "x"
        ? { x: RULER / 2, y: height * 0.3 }
        : { x: width * 0.3, y: RULER / 2 };
    const r = measure(job.kind === "duplicate" ? job.master : job);
    return job.kind === "duplicate"
      ? { x: r.x + r.w / 2, y: r.y + r.h / 2 }
      : { x: r.x, y: r.y };
  }
  function claim(job, now) {
    const start = startPoint(job);
    let best = null,
      bestDistance = Infinity;
    for (const a of agents) {
      if (a.job) continue;
      const d = Math.hypot(a.x - start.x, a.y - start.y);
      if (d < bestDistance) {
        best = a;
        bestDistance = d;
      }
    }
    if (!best) return false;
    best.job = job;
    best.vx = best.vy = 0;
    job.agent = best;
    job.from = { x: best.x, y: best.y };
    job.claimedAt = now;
    return true;
  }
  function runJob(job, now) {
    const a = job.agent,
      p = clamp01((now - job.claimedAt) / job.duration);
    a.angle *= 0.8;
    if (p < TRAVEL) {
      const t = ease(p / TRAVEL),
        to = startPoint(job),
        bend = Math.sin(Math.PI * t) * 0.12;
      a.x = lerp(job.from.x, to.x, t) - (to.y - job.from.y) * bend;
      a.y = lerp(job.from.y, to.y, t) + (to.x - job.from.x) * bend;
      return;
    }
    const q = (p - TRAVEL) / (1 - TRAVEL),
      t = ease(q);
    if (job.kind === "guide") {
      const at = lerp(0, job.at(), t);
      if (job.axis === "x") a.x = at;
      else a.y = at;
      drawGuide(job, at);
    } else if (job.kind === "duplicate") {
      const m = measure(job.master),
        r = measure(job),
        ghost = {
          x: lerp(m.x, r.x, t),
          y: lerp(m.y, r.y, t),
          w: lerp(m.w, r.w, t),
          h: lerp(m.h, r.h, t),
        };
      outline(m, 0.5, false);
      outline(ghost, 1, false);
      a.x = ghost.x + ghost.w / 2;
      a.y = ghost.y + ghost.h / 2;
      const gap = ghost.x - (m.x + m.w);
      if (gap > 8) {
        const y = m.y + m.h / 2;
        ctx.fillStyle = GUIDE_COLOR;
        ctx.fillRect(m.x + m.w, y, gap, 1);
        badge(String(Math.round(gap)), m.x + m.w + gap / 2, y + 5, GUIDE_COLOR);
      }
    } else {
      const r = measure(job),
        drag = job.kind === "text" ? ease(clamp01(q / 0.35)) : t,
        box = { x: r.x, y: r.y, w: r.w * drag, h: r.h * drag };
      if (job.kind !== "frame") {
        ctx.globalAlpha = 0.1;
        ctx.fillStyle = SWARM_COLOR;
        ctx.fillRect(box.x, box.y, box.w, box.h);
        ctx.globalAlpha = 1;
      }
      outline(box);
      a.x = box.x + box.w;
      a.y = box.y + box.h;
      if (job.kind === "text" && q > 0.35) {
        const typed = (q - 0.35) / 0.65,
          lines = measureLines(job),
          caret = caretAt(job, typed, lines);
        uncover(job, typed, lines);
        ctx.fillStyle = SWARM_COLOR;
        ctx.fillRect(caret.x + 1, caret.y, 2, caret.h);
        a.x = lerp(a.x, caret.x + 8, clamp01(typed * 6));
        a.y = lerp(a.y, caret.y + caret.h, clamp01(typed * 6));
      }
    }
    if (p < 1) return;
    uncover(job, 1);
    job.isDone = true;
    a.job = null;
    if (job.kind !== "guide") marks.push({ job, at: now });
  }
  /* ---------- motion ---------- */
  function moveFree(a, dt, now) {
    const center = flock.center();
    if (!center) return;
    const turn = a.phase + flock.spin * (now / 1000),
      tx = center.x + Math.cos(turn) * flock.rx * a.reach,
      ty = center.y + Math.sin(turn) * flock.ry * a.reach;
    a.vx += (tx - a.x) * a.pull * dt;
    a.vy += (ty - a.y) * a.pull * dt;
    if (flock.avoid && pointer) {
      const dx = a.x - pointer.x,
        dy = a.y - pointer.y,
        d = Math.hypot(dx, dy) || 1;
      if (d < AVOID_RADIUS) {
        a.vx += (dx / d) * (AVOID_RADIUS - d) * 60 * dt;
        a.vy += (dy / d) * (AVOID_RADIUS - d) * 60 * dt;
      }
    }
    const drag = Math.exp(-7 * dt);
    a.vx *= drag;
    a.vy *= drag;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    const speed = Math.hypot(a.vx, a.vy),
      goal = speed > 40 ? Math.atan2(a.vy, a.vx) - ARROW_HEADING : 0,
      diff = Math.atan2(Math.sin(goal - a.angle), Math.cos(goal - a.angle));
    a.angle += diff * Math.min(1, dt * 9);
  }
  function frame(now) {
    rafId = requestAnimationFrame(frame);
    const dt = lastTime ? Math.min(1 / 30, (now - lastTime) / 1000) : 1 / 60;
    lastTime = now;
    const isFollow = flock.kind === "follow",
      isIdle = isFollow && !jobs.length && performance.now() - lastMoveAt > IDLE_AFTER_MS;
    flock.spin = lerp(flock.spin, isIdle ? 0 : flock.baseSpin, Math.min(1, dt * 3));
    alphaTarget =
      flock.kind === "leave" || (isFollow && !pointer)
        ? 0
        : isFollow
          ? isIdle
            ? 0.3
            : isDimmed && !jobs.length
              ? 0.35
              : 0.95
          : 1;
    alpha = lerp(alpha, alphaTarget, Math.min(1, dt * 7));
    ctx.clearRect(0, 0, width, height);
    if (build) {
      if (!build.startedAt) build.startedAt = now;
      if (width > 500) drawRulers(clamp01((now - build.startedAt) / 300));
    }
    for (const job of jobs) {
      if (job.isDone) {
        if (job.kind === "guide") drawGuide(job, job.at(), 0.8);
        continue;
      }
      if (!job.agent) {
        job.dueAt ??= now + job.delay;
        if (now < job.dueAt || !claim(job, now)) continue;
      }
      runJob(job, now);
    }
    marks = marks.filter((m) => {
      const left = 1 - (now - m.at) / MARK_FADE_MS;
      if (left > 0) outline(measure(m.job), left);
      return left > 0;
    });
    if (jobs.length && jobs.every((j) => j.isDone)) {
      if (build) build.finish();
      else jobs = [];
    }
    let fastest = 0;
    for (const a of agents) {
      if (!a.job) moveFree(a, dt, now);
      fastest = Math.max(fastest, Math.abs(a.vx), Math.abs(a.vy));
      if (a.job || alpha > 0.01) drawAgent(a);
    }
    const isSettled = !jobs.length && !marks.length && Math.abs(alpha - alphaTarget) < 0.01;
    if (isSettled && alphaTarget === 0) {
      sleep();
      park();
    } else if (isSettled && isIdle && fastest < 3) sleep();
  }
  function setFlock(kind, center, { rx, ry, spin, avoid = false }) {
    flock = { kind, center, rx, ry, spin, baseSpin: spin, avoid };
    wake();
  }
  function clearJobs() {
    for (const a of agents) a.job = null;
    jobs = [];
    marks = [];
  }
  resize();
  document.body.appendChild(canvas);
  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerdown", onPointerDown, { passive: true });
  return {
    // Circle a point, e.g. the preloader's status text.
    orbit() {
      for (const a of agents) {
        a.x = width / 2 + Math.cos(a.phase) * width * 0.7;
        a.y = height / 2 + Math.sin(a.phase) * height * 0.7;
      }
      setFlock("orbit", () => ({ x: width / 2, y: height / 2 }), {
        rx: Math.min(width * 0.32, 300),
        ry: Math.min(height * 0.2, 150),
        spin: 1.1,
        avoid: true,
      });
    },
    // Rebuild the page through `cover`. Resolves when done or cancelled.
    build(tasks, cover, durationMs) {
      clearJobs();
      const slot = Math.min(1700, (durationMs * count) / (tasks.length + count));
      jobs = tasks.map((task, i) => ({
        ...task,
        duration: slot,
        delay: (i / Math.max(1, tasks.length - 1)) * (durationMs - slot),
      }));
      setFlock("build", () => ({ x: width / 2, y: height / 2 }), {
        rx: width * 0.3,
        ry: height * 0.3,
        spin: 0.5,
        avoid: true,
      });
      return new Promise((resolve) => {
        // rAF pauses in background tabs; never leave the cover waiting.
        const timer = setTimeout(() => build?.finish(), durationMs + 1500);
        build = {
          cover,
          startedAt: 0,
          finish() {
            clearTimeout(timer);
            cover.onReset = null;
            build = null;
            clearJobs();
            resolve();
          },
        };
        cover.onReset = () =>
          jobs.forEach((job) => job.isDone && uncover(job, 1));
      });
    },
    // Outline elements without covering them. Returns false when the swarm is
    // off or busy. `append` adds to the outlines already in progress.
    annotate(tasks, { append = false } = {}) {
      if (build || flock?.kind !== "follow") return false;
      if (!append) clearJobs();
      const step = Math.min(90, 1400 / tasks.length);
      jobs = jobs.concat(
        tasks.map((task, i) => ({ ...task, duration: 850, delay: i * step })),
      );
      wake();
      return true;
    },
    cancelAnnotations() {
      if (!build) clearJobs();
    },
    ride(head) {
      setFlock("ride", head, { rx: 90, ry: 70, spin: 2.4 });
    },
    follow() {
      build?.finish();
      setFlock("follow", () => pointer, { rx: 92, ry: 76, spin: 0.9 });
    },
    leave() {
      build?.finish();
      clearJobs();
      if (flock) setFlock("leave", flock.center, { ...flock, spin: 0.5 });
    },
    isRunning: () => rafId !== 0,
  };
}
