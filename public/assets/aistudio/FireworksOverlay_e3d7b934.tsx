import { useEffect, useRef } from 'react';

export interface FireworkBurst {
  id: number;
  x: number;
  y: number;
}

interface FireworksOverlayProps {
  burst: FireworkBurst | null;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  radius: number;
  color: string;
}

interface PendingBlast {
  x: number;
  y: number;
  spawnAt: number;
}

const PALETTE = ['#FFD166', '#FFB703', '#FB8500', '#FF9F1C', '#FFF3B0', '#FFFFFF'];
const BLAST_OFFSETS = [
  { dx: -160, dy: -220, delay: 0 },
  { dx: -40, dy: -340, delay: 260 },
  { dx: -270, dy: -290, delay: 520 },
];
const PARTICLES_PER_BLAST = 90;
const FRICTION = 0.965;
const GRAVITY = 0.09;
const EDGE_MARGIN = 80;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function createBlast(x: number, y: number): Particle[] {
  const particles: Particle[] = [];
  for (let i = 0; i < PARTICLES_PER_BLAST; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 7 + 3;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      alpha: 1,
      decay: Math.random() * 0.012 + 0.012,
      radius: Math.random() * 2.5 + 2.5,
      color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
    });
  }
  return particles;
}

function drawFrame(ctx: CanvasRenderingContext2D, particles: Particle[]) {
  ctx.clearRect(0, 0, ctx.canvas.clientWidth, ctx.canvas.clientHeight);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.vx *= FRICTION;
    p.vy = p.vy * FRICTION + GRAVITY;
    p.x += p.vx;
    p.y += p.vy;
    p.alpha -= p.decay;
    if (p.alpha <= 0) {
      particles.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.restore();
  }
}

export function FireworksOverlay({ burst }: FireworksOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const pendingRef = useRef<PendingBlast[]>([]);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!burst || !ctx) return;

    const now = performance.now();
    const maxX = window.innerWidth - EDGE_MARGIN;
    const maxY = window.innerHeight - EDGE_MARGIN;
    for (const offset of BLAST_OFFSETS) {
      pendingRef.current.push({
        x: clamp(burst.x + offset.dx, EDGE_MARGIN, maxX),
        y: clamp(burst.y + offset.dy, EDGE_MARGIN, maxY),
        spawnAt: now + offset.delay,
      });
    }

    if (frameRef.current !== null) return;
    const particles = particlesRef.current;
    const pending = pendingRef.current;
    const tick = () => {
      const current = performance.now();
      for (let i = pending.length - 1; i >= 0; i--) {
        if (pending[i].spawnAt <= current) {
          particles.push(...createBlast(pending[i].x, pending[i].y));
          pending.splice(i, 1);
        }
      }
      drawFrame(ctx, particles);
      frameRef.current =
        particles.length > 0 || pending.length > 0 ? requestAnimationFrame(tick) : null;
    };
    frameRef.current = requestAnimationFrame(tick);
  }, [burst]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[60] pointer-events-none"
    />
  );
}
