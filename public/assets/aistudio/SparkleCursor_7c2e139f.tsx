import { useEffect, useRef } from 'react';
import { playFireworkPop } from '@/lib/sound';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

const COLORS = ['#FDE047', '#FBBF24', '#F97316', '#FFFFFF', '#FDBA74', '#FEF08A'];
const TRAIL_DISTANCE = 8;
const TRAIL_PARTICLES = 2;
const BURST_PARTICLES = 40;

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function pickColor() {
  return COLORS[Math.floor(Math.random() * COLORS.length)];
}

export function SparkleCursor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const particles: Particle[] = [];
    let lastX: number | null = null;
    let lastY: number | null = null;
    let frameId = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const spawnTrail = (x: number, y: number) => {
      for (let i = 0; i < TRAIL_PARTICLES; i++) {
        const maxLife = randomBetween(28, 42);
        particles.push({
          x: x + randomBetween(-3, 3),
          y: y + randomBetween(-3, 3),
          vx: randomBetween(-0.4, 0.4),
          vy: randomBetween(-0.6, 0.2),
          size: randomBetween(1, 2.2),
          color: pickColor(),
          life: maxLife,
          maxLife,
        });
      }
    };

    const spawnBurst = (x: number, y: number) => {
      for (let i = 0; i < BURST_PARTICLES; i++) {
        const angle = (Math.PI * 2 * i) / BURST_PARTICLES + randomBetween(-0.1, 0.1);
        const speed = randomBetween(2, 6);
        const maxLife = randomBetween(50, 70);
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: randomBetween(1.5, 3),
          color: pickColor(),
          life: maxLife,
          maxLife,
        });
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (lastX !== null && lastY !== null) {
        const distance = Math.hypot(e.clientX - lastX, e.clientY - lastY);
        if (distance < TRAIL_DISTANCE) return;
      }
      lastX = e.clientX;
      lastY = e.clientY;
      spawnTrail(e.clientX, e.clientY);
    };

    const handlePointerDown = (e: PointerEvent) => {
      spawnBurst(e.clientX, e.clientY);
      playFireworkPop();
    };

    const draw = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      ctx.globalCompositeOperation = 'lighter';

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= 1;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.05;
        p.vx *= 0.98;
        p.vy *= 0.98;

        const alpha = p.life / p.maxLife;
        ctx.globalAlpha = alpha * 0.25;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      frameId = requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerdown', handlePointerDown);
    frameId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[110] pointer-events-none"
    />
  );
}
