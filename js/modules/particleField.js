/*
 * The particle network: moves and draws the dots and lines on one canvas. Runs
 * the same on the page or in particles.worker.js.
 */
const CONNECTION_DIST = 100,
  CONNECTION_DIST_SQ = CONNECTION_DIST * CONNECTION_DIST,
  MAX_PARTICLES = 60,
  TWO_PI = 2 * Math.PI,
  DOT_COLOR = "rgba(56,189,248,0.35)",
  LINE_COLOR = "rgb(34,211,238)",
  STEP_MS = 1e3 / 60,
  MAX_STEPS = 4;
export function createParticleField(canvas, ctx) {
  let particles = [],
    width = 0,
    height = 0,
    rafId = 0,
    lastTime = 0;
  function move() {
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0) {
        p.x = 0;
        p.vx = -p.vx;
      } else if (p.x > width) {
        p.x = width;
        p.vx = -p.vx;
      }
      if (p.y < 0) {
        p.y = 0;
        p.vy = -p.vy;
      } else if (p.y > height) {
        p.y = height;
        p.vy = -p.vy;
      }
    }
  }
  function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = DOT_COLOR;
    for (const p of particles) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, TWO_PI);
      ctx.fill();
    }
    ctx.strokeStyle = LINE_COLOR;
    ctx.lineWidth = 0.7;
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j];
        const dx = a.x - b.x,
          dy = a.y - b.y,
          distSq = dx * dx + dy * dy;
        if (distSq >= CONNECTION_DIST_SQ) continue;
        ctx.globalAlpha = 1 - Math.sqrt(distSq) / CONNECTION_DIST;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
  function frame(now) {
    // One step per frame. When a slow device misses frames, catch up on the
    // steps so the field keeps its speed.
    const missed = lastTime ? Math.round((now - lastTime) / STEP_MS) : 1,
      steps = Math.min(MAX_STEPS, Math.max(1, missed));
    lastTime = now;
    for (let i = 0; i < steps; i++) move();
    draw();
    rafId = requestAnimationFrame(frame);
  }
  return {
    resize(size) {
      width = size.width;
      height = size.height;
      canvas.width = width * size.dpr;
      canvas.height = height * size.dpr;
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    },
    populate() {
      const count = Math.min(
        MAX_PARTICLES,
        Math.floor((width * height) / 12e3),
      );
      particles = [];
      for (let i = 0; i < count; i++)
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: 0.8 * (Math.random() - 0.5),
          vy: 0.8 * (Math.random() - 0.5),
          radius: 2 * Math.random() + 1,
        });
    },
    start() {
      if (!rafId) rafId = requestAnimationFrame(frame);
    },
    stop() {
      cancelAnimationFrame(rafId);
      rafId = 0;
      lastTime = 0;
    },
  };
}
