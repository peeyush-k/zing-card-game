import { useEffect, useRef } from 'react';

const ZING_CONFETTI_COLORS = [
  '#F2631F', // orange
  '#3682AD', // blue
  '#F9C846', // yellow/gold
  '#C43214', // red
  '#428765', // green
  '#F17488', // pink
  '#FDF6E7', // cream
];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vRot: number;
  color: string;
  alpha: number;
}

export function Confetti({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: Particle[] = [];
    const spawnBurst = (cx: number, cy: number, count: number, power: number) => {
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
        const speed = (0.45 + Math.random() * 0.8) * power;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - Math.random() * 3,
          w: 7 + Math.random() * 7,
          h: 4 + Math.random() * 5,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.25,
          color: ZING_CONFETTI_COLORS[i % ZING_CONFETTI_COLORS.length],
          alpha: 1,
        });
      }
    };

    // Twin celebration bursts + second follow-up wave
    spawnBurst(canvas.width * 0.22, canvas.height * 0.72, 70, 15);
    spawnBurst(canvas.width * 0.78, canvas.height * 0.72, 70, 15);
    const wave2 = window.setTimeout(() => {
      spawnBurst(canvas.width * 0.5, canvas.height * 0.48, 90, 14);
    }, 650);

    let raf = 0;
    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.22; // gravity
        p.vx *= 0.99; // air drag
        p.rot += p.vRot;
        if (p.y > canvas.height * 0.82) {
          p.alpha -= 0.02;
        }
        if (p.alpha <= 0 || p.y > canvas.height + 40) {
          particles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (particles.length > 0) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(wave2);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-[60] pointer-events-none"
    />
  );
}
