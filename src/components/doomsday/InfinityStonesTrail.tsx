import { useEffect, useRef } from 'react';

interface InfinityStoneDef {
  name: string;
  cut: 'oval' | 'cushion' | 'emerald' | 'marquise' | 'trilliant';
  base: string;
  midLight: string;
  light: string;
  dark: string;
  core: string;
  glow: string;
}

const INFINITY_STONES: InfinityStoneDef[] = [
  {
    name: 'Time',
    cut: 'oval',
    base: '#28b85e',
    midLight: '#6be898',
    light: '#d9ffea',
    dark: '#0c4220',
    core: '#b8ff66',
    glow: 'rgba(46, 201, 106, 0.5)',
  },
  {
    name: 'Power',
    cut: 'cushion',
    base: '#8a3ef2',
    midLight: '#b985ff',
    light: '#f1e3ff',
    dark: '#38116b',
    core: '#ff85f3',
    glow: 'rgba(155, 77, 255, 0.5)',
  },
  {
    name: 'Space',
    cut: 'emerald',
    base: '#256ee8',
    midLight: '#6ca4ff',
    light: '#dceaff',
    dark: '#0e2c61',
    core: '#80e5ff',
    glow: 'rgba(47, 125, 246, 0.5)',
  },
  {
    name: 'Reality',
    cut: 'marquise',
    base: '#d92b2b',
    midLight: '#ff7070',
    light: '#ffe0e0',
    dark: '#5e0c0c',
    core: '#ff9e66',
    glow: 'rgba(224, 53, 53, 0.5)',
  },
  {
    name: 'Soul',
    cut: 'trilliant',
    base: '#e86f17',
    midLight: '#ffa45c',
    light: '#ffebd6',
    dark: '#662903',
    core: '#ffe066',
    glow: 'rgba(240, 123, 34, 0.5)',
  },
  {
    name: 'Mind',
    cut: 'oval',
    base: '#e6b612',
    midLight: '#ffd954',
    light: '#fff9d6',
    dark: '#634c02',
    core: '#ffffff',
    glow: 'rgba(240, 196, 25, 0.5)',
  },
];

function getGemVertices(cut: InfinityStoneDef['cut'], size: number) {
  if (cut === 'emerald') {
    const w = size * 0.72;
    const h = size * 1.05;
    const c = size * 0.24;
    return [
      { x: -w + c, y: -h },
      { x: w - c, y: -h },
      { x: w, y: -h + c },
      { x: w, y: h - c },
      { x: w - c, y: h },
      { x: -w + c, y: h },
      { x: -w, y: h - c },
      { x: -w, y: -h + c },
    ];
  }
  if (cut === 'marquise') {
    const w = size * 0.68;
    const h = size * 1.18;
    return [
      { x: 0, y: -h },
      { x: w * 0.78, y: -h * 0.42 },
      { x: w, y: 0 },
      { x: w * 0.78, y: h * 0.42 },
      { x: 0, y: h },
      { x: -w * 0.78, y: h * 0.42 },
      { x: -w, y: 0 },
      { x: -w * 0.78, y: -h * 0.42 },
    ];
  }
  if (cut === 'cushion') {
    const w = size * 0.88;
    const h = size * 0.94;
    return [
      { x: -w * 0.42, y: -h },
      { x: w * 0.42, y: -h },
      { x: w, y: -h * 0.42 },
      { x: w, y: h * 0.42 },
      { x: w * 0.42, y: h },
      { x: -w * 0.42, y: h },
      { x: -w, y: h * 0.42 },
      { x: -w, y: -h * 0.42 },
    ];
  }
  if (cut === 'trilliant') {
    const w = size * 0.96;
    const h = size * 1.02;
    return [
      { x: 0, y: -h },
      { x: w * 0.56, y: -h * 0.25 },
      { x: w, y: h * 0.58 },
      { x: w * 0.48, y: h * 0.88 },
      { x: -w * 0.48, y: h * 0.88 },
      { x: -w, y: h * 0.58 },
      { x: -w * 0.56, y: -h * 0.25 },
    ];
  }
  const rx = size * 0.76;
  const ry = size * 1.06;
  const pts: { x: number; y: number }[] = [];
  const count = 10;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2;
    pts.push({ x: Math.cos(a) * rx, y: Math.sin(a) * ry });
  }
  return pts;
}

interface ThrownStone {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  size: number;
  life: number;
  decay: number;
  stone: InfinityStoneDef;
}

interface Glint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  decay: number;
  color: string;
}

export function InfinityStonesTrail() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let animId = 0;

    const stones: ThrownStone[] = [];
    const glints: Glint[] = [];
    let lastX: number | null = null;
    let lastY: number | null = null;
    let distAccum = 0;
    let stoneIndex = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const drawStarSparkle = (cx: number, cy: number, radius: number, color: string, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(cx, cy - radius);
      ctx.quadraticCurveTo(cx, cy, cx + radius, cy);
      ctx.quadraticCurveTo(cx, cy, cx, cy + radius);
      ctx.quadraticCurveTo(cx, cy, cx - radius, cy);
      ctx.quadraticCurveTo(cx, cy, cx, cy - radius);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawFacetedStone = (s: ThrownStone) => {
      const { stone, size, life, rot } = s;
      const outerPts = getGemVertices(stone.cut, size);
      const innerPts = outerPts.map((p) => ({
        x: p.x * 0.52 - size * 0.06,
        y: p.y * 0.52 - size * 0.06,
      }));

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(rot);
      ctx.globalAlpha = Math.max(0, Math.min(1, life));

      ctx.shadowColor = stone.glow;
      ctx.shadowBlur = 8 * life;

      ctx.beginPath();
      outerPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = stone.base;
      ctx.fill();
      ctx.shadowBlur = 0;

      const n = outerPts.length;
      for (let i = 0; i < n; i++) {
        const next = (i + 1) % n;
        const o1 = outerPts[i];
        const o2 = outerPts[next];
        const i2 = innerPts[next];
        const i1 = innerPts[i];

        const mx = (o1.x + o2.x) * 0.5;
        const my = (o1.y + o2.y) * 0.5;
        const wx = mx * Math.cos(rot) - my * Math.sin(rot);
        const wy = mx * Math.sin(rot) + my * Math.cos(rot);
        const len = Math.hypot(wx, wy) || 1;
        const lightDot = (-0.7 * wx - 0.7 * wy) / len;

        ctx.beginPath();
        ctx.moveTo(o1.x, o1.y);
        ctx.lineTo(o2.x, o2.y);
        ctx.lineTo(i2.x, i2.y);
        ctx.lineTo(i1.x, i1.y);
        ctx.closePath();

        if (lightDot > 0.45) {
          ctx.fillStyle = stone.light;
        } else if (lightDot > 0.05) {
          ctx.fillStyle = stone.midLight;
        } else if (lightDot > -0.45) {
          ctx.fillStyle = stone.base;
        } else {
          ctx.fillStyle = stone.dark;
        }
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
        ctx.lineWidth = 0.65;
        ctx.stroke();
      }

      ctx.beginPath();
      innerPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();

      const tableGrad = ctx.createRadialGradient(
        -size * 0.1,
        -size * 0.1,
        0.5,
        0,
        0,
        size * 0.62,
      );
      tableGrad.addColorStop(0, stone.core);
      tableGrad.addColorStop(0.55, stone.midLight);
      tableGrad.addColorStop(1, stone.base);
      ctx.fillStyle = tableGrad;
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      ctx.beginPath();
      outerPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.strokeStyle = stone.dark;
      ctx.lineWidth = 1.15;
      ctx.stroke();

      const glintPulse = 0.55 + 0.45 * Math.sin(rot * 3);
      const topLeftCorner = innerPts[0];
      drawStarSparkle(
        topLeftCorner.x,
        topLeftCorner.y,
        size * 0.42 * glintPulse,
        '#ffffff',
        0.92 * life,
      );

      ctx.restore();
    };

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      if (lastX === null || lastY === null) {
        lastX = x;
        lastY = y;
        return;
      }

      const dx = x - lastX;
      const dy = y - lastY;
      const dist = Math.hypot(dx, dy);

      lastX = x;
      lastY = y;
      distAccum += dist;

      if (distAccum >= 18) {
        distAccum = 0;

        const stone = INFINITY_STONES[stoneIndex % INFINITY_STONES.length];
        stoneIndex++;

        const moveAngle = Math.atan2(dy, dx);
        const throwAngle = moveAngle + Math.PI + (Math.random() - 0.5) * 1.2;
        const throwSpeed = 1.15 + Math.min(dist * 0.05, 1.8) + Math.random() * 0.85;

        stones.push({
          x,
          y,
          vx: Math.cos(throwAngle) * throwSpeed,
          vy: Math.sin(throwAngle) * throwSpeed - 1.15,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.16,
          size: 8.5 + Math.random() * 3.5,
          life: 1,
          decay: 0.017 + Math.random() * 0.008,
          stone,
        });

        glints.push({
          x: x + (Math.random() - 0.5) * 8,
          y: y + (Math.random() - 0.5) * 8,
          vx: Math.cos(throwAngle) * (throwSpeed * 0.45),
          vy: Math.sin(throwAngle) * (throwSpeed * 0.45) - 0.35,
          size: 2.8 + Math.random() * 2,
          life: 0.9,
          decay: 0.04,
          color: stone.light,
        });

        if (stones.length > 42) stones.shift();
      }
    };

    const handleMouseLeave = () => {
      lastX = null;
      lastY = null;
      distAccum = 0;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseleave', handleMouseLeave);

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);

      for (let i = glints.length - 1; i >= 0; i--) {
        const g = glints[i];
        g.x += g.vx;
        g.y += g.vy;
        g.life -= g.decay;
        if (g.life <= 0) {
          glints.splice(i, 1);
          continue;
        }
        drawStarSparkle(g.x, g.y, g.size, g.color, g.life * 0.85);
      }

      for (let i = stones.length - 1; i >= 0; i--) {
        const s = stones[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vy += 0.032;
        s.vx *= 0.992;
        s.rot += s.vRot;
        s.life -= s.decay;

        if (s.life <= 0) {
          stones.splice(i, 1);
          continue;
        }

        drawFacetedStone(s);
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: '100vw', height: '100vh' }}
      className="fixed inset-0 w-screen h-screen pointer-events-none z-20"
    />
  );
}
