// Animation state stays outside React so frames never trigger component renders.
type Rocket = {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  speed: number;
  hue: number;
};

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hue: number;
  alpha: number;
  decay: number;
  size: number;
};

const random = (min: number, max: number) => Math.random() * (max - min) + min;

export function startFireworks(canvas: HTMLCanvasElement): () => void {
  const context = canvas.getContext("2d");
  if (!context) return () => {};
  const ctx = context;

  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const rockets: Rocket[] = [];
  const particles: Particle[] = [];
  let width = 0;
  let height = 0;
  let frame: number | null = null;
  let lastTime = 0;
  let nextLaunch = 0;
  let disposed = false;

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, width < 768 ? 1.5 : 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rockets.length = 0;
    particles.length = 0;
  }

  function explode(rocket: Rocket) {
    const mobile = width < 768;
    const count = Math.floor(random(mobile ? 60 : 90, mobile ? 100 : 150));
    const limit = mobile ? 700 : 1400;

    for (let i = 0; i < count && particles.length < limit; i++) {
      const angle = (Math.PI * 2 * i) / count + random(-0.03, 0.03);
      const speed = random(1.5, mobile ? 4.5 : 6);
      particles.push({
        x: rocket.x,
        y: rocket.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        hue: rocket.hue + random(-12, 12),
        alpha: 1,
        decay: random(0.007, 0.016),
        size: random(0.7, 1.8),
      });
    }
  }

  function animate(time: number) {
    frame = null;
    if (disposed || document.hidden || motion.matches) return;

    const dt = lastTime ? Math.min((time - lastTime) / (1000 / 60), 2) : 1;
    lastTime = time;

    // Fade to transparency, preserving light trails without covering the site.
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = `rgba(0, 0, 0, ${1 - Math.pow(0.81, dt)})`;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";

    if (time >= nextLaunch && rockets.length < 10) {
      rockets.push({
        x: random(width * 0.2, width * 0.8),
        y: height,
        targetX: random(width * 0.06, width * 0.94),
        targetY: random(height * 0.08, height * 0.55),
        speed: random(5, 8),
        hue: random(0, 360),
      });
      nextLaunch = time + random(400, 850);
    }

    for (let i = rockets.length - 1; i >= 0; i--) {
      const rocket = rockets[i];
      const dx = rocket.targetX - rocket.x;
      const dy = rocket.targetY - rocket.y;
      const distance = Math.hypot(dx, dy);

      if (distance <= rocket.speed * dt) {
        explode(rocket);
        rockets.splice(i, 1);
        continue;
      }

      ctx.beginPath();
      ctx.moveTo(rocket.x, rocket.y);
      rocket.x += (dx / distance) * rocket.speed * dt;
      rocket.y += (dy / distance) * rocket.speed * dt;
      rocket.speed *= Math.pow(1.025, dt);
      ctx.lineTo(rocket.x, rocket.y);
      ctx.strokeStyle = `hsl(${rocket.hue}, 100%, 80%)`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const friction = Math.pow(0.982, dt);
    for (let i = particles.length - 1; i >= 0; i--) {
      const particle = particles[i];
      particle.alpha -= particle.decay * dt;
      if (particle.alpha <= 0) {
        particles.splice(i, 1);
        continue;
      }

      ctx.beginPath();
      ctx.moveTo(particle.x, particle.y);
      particle.vx *= friction;
      particle.vy = particle.vy * friction + 0.045 * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      ctx.lineTo(particle.x, particle.y);
      ctx.strokeStyle = `hsla(${particle.hue}, 100%, ${55 + particle.alpha * 30}%, ${particle.alpha})`;
      ctx.lineWidth = particle.size;
      ctx.stroke();

      if (Math.random() < 1 - Math.pow(0.92, dt)) {
        ctx.fillStyle = `rgba(255, 255, 255, ${particle.alpha})`;
        ctx.fillRect(particle.x, particle.y, 1.5, 1.5);
      }
    }

    frame = window.requestAnimationFrame(animate);
  }

  function stop() {
    if (frame !== null) window.cancelAnimationFrame(frame);
    frame = null;
    lastTime = 0;
    nextLaunch = 0;
    rockets.length = 0;
    particles.length = 0;
    ctx.clearRect(0, 0, width, height);
  }

  function syncPlayback() {
    if (disposed || document.hidden || motion.matches) {
      stop();
    } else if (frame === null) {
      frame = window.requestAnimationFrame(animate);
    }
  }

  resize();
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", syncPlayback);
  motion.addEventListener("change", syncPlayback);
  syncPlayback();

  return () => {
    disposed = true;
    stop();
    window.removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", syncPlayback);
    motion.removeEventListener("change", syncPlayback);
    // Release the canvas backing store as well as the particle arrays.
    canvas.width = 0;
    canvas.height = 0;
  };
}
