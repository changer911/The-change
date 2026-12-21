import React, { useEffect, useId, useRef } from 'react';

export type NameplateThemeKey =
  | 'cat-beans'
  | 'cityscape'
  | 'spring-paradise'
  | 'koi-pond'
  | 'twilight'
  | 'cherry-blossoms'
  | 'vengeance'
  | 'angel';

const THEME_ID_TO_KEY: Record<string, NameplateThemeKey> = {
  'nameplate-cat-beans': 'cat-beans',
  'nameplate-cityscape': 'cityscape',
  'nameplate-spring-paradise': 'spring-paradise',
  'nameplate-koi-pond': 'koi-pond',
  'nameplate-twilight': 'twilight',
  'nameplate-cherry-blossoms': 'cherry-blossoms',
  'nameplate-vengeance': 'vengeance',
  'nameplate-angel': 'angel',
};

const PLATE_CLASS_MAP: Record<NameplateThemeKey, string> = {
  'cat-beans': 'plate-cat-beans',
  cityscape: 'plate-cityscape',
  'spring-paradise': 'plate-spring',
  'koi-pond': 'plate-koi',
  twilight: 'plate-twilight',
  'cherry-blossoms': 'plate-sakura',
  vengeance: 'plate-vengeance',
  angel: 'plate-angel',
};

export const NAMEPLATE_SUBSTATUS: Record<string, string> = {
  'nameplate-cat-beans': 'Making biscuits',
  'nameplate-cityscape': 'Midnight synthwave',
  'nameplate-spring-paradise': 'Sunlit meadow breeze',
  'nameplate-koi-pond': 'Tranquil water dance',
  'nameplate-twilight': 'Stargazing in cobalt',
  'nameplate-cherry-blossoms': 'Spring night petals',
  'nameplate-vengeance': 'Arcane violet flames',
  'nameplate-angel': 'Floating in clouds',
};

export function resolveNameplateKey(themeId: string | null | undefined): NameplateThemeKey | null {
  if (!themeId) return null;
  if (themeId in THEME_ID_TO_KEY) return THEME_ID_TO_KEY[themeId];
  const bare = themeId.replace(/^nameplate-/, '') as NameplateThemeKey;
  return bare in PLATE_CLASS_MAP ? bare : null;
}

interface ProfileNameplateProps {
  themeId: string;
  label: React.ReactNode;
  substatus?: React.ReactNode;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  variant?: 'full' | 'compact';
  active?: boolean;
  onClick?: () => void;
  onMainClick?: () => void;
  className?: string;
  testId?: string;
}

const W = 420;
const H = 84;

function drawArticulatedKoi(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  orbitAngle: number,
  radiusX: number,
  radiusY: number,
  palette: { base: string; spot: string; fin: string },
  swimPhase: number,
) {
  const hx = centerX + Math.cos(orbitAngle) * radiusX;
  const hy = centerY + Math.sin(orbitAngle) * radiusY;
  const tangentX = -Math.sin(orbitAngle) * radiusX;
  const tangentY = Math.cos(orbitAngle) * radiusY;
  const heading = Math.atan2(tangentY, tangentX);

  const segCount = 11;
  const segLen = 2.6;
  const widths = [3.1, 4.3, 4.7, 4.4, 3.8, 3.1, 2.4, 1.8, 1.3, 0.9, 0.6];
  const pts: { x: number; y: number; angle: number; w: number }[] = [];

  let curX = hx;
  let curY = hy;

  for (let i = 0; i < segCount; i++) {
    const flex = (i / segCount) * 0.34;
    const wiggle = Math.sin(swimPhase - i * 0.58) * flex;
    const curAngle = heading + wiggle;
    pts.push({ x: curX, y: curY, angle: curAngle, w: widths[i] });
    curX -= Math.cos(curAngle) * segLen;
    curY -= Math.sin(curAngle) * segLen;
  }

  // Soft cast shadow on pond bed
  ctx.save();
  ctx.translate(4, 7);
  ctx.fillStyle = 'rgba(4, 14, 28, 0.34)';
  for (let i = 0; i < pts.length; i++) {
    ctx.beginPath();
    ctx.arc(pts[i].x, pts[i].y, pts[i].w * 0.95, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Translucent Pectoral Fins
  const pec = pts[2];
  const finFlap = Math.sin(swimPhase * 0.8) * 0.18;
  ctx.fillStyle = palette.fin;
  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.translate(pec.x, pec.y);
    ctx.rotate(pec.angle + side * (1.05 + finFlap));
    ctx.beginPath();
    ctx.ellipse(3.5, 0, 4.6, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Flowing Forked Caudal Tail Fin
  const tailBase = pts[pts.length - 1];
  const tailWave = Math.sin(swimPhase - 5.8) * 0.42;
  ctx.save();
  ctx.translate(tailBase.x, tailBase.y);
  ctx.rotate(tailBase.angle + tailWave);
  ctx.fillStyle = palette.fin;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-5, -4.5, -10.5, -3.6);
  ctx.quadraticCurveTo(-7.5, 0, -10.5, 3.6);
  ctx.quadraticCurveTo(-5, 4.5, 0, 0);
  ctx.fill();
  ctx.restore();

  // Smooth Tapered Koi Body
  const leftEdge: { x: number; y: number }[] = [];
  const rightEdge: { x: number; y: number }[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    leftEdge.push({ x: p.x + nx * p.w, y: p.y + ny * p.w });
    rightEdge.push({ x: p.x - nx * p.w, y: p.y - ny * p.w });
  }

  ctx.fillStyle = palette.base;
  ctx.beginPath();
  ctx.arc(pts[0].x, pts[0].y, pts[0].w, pts[0].angle - Math.PI / 2, pts[0].angle + Math.PI / 2);
  for (let i = 1; i < leftEdge.length; i++) {
    ctx.lineTo(leftEdge[i].x, leftEdge[i].y);
  }
  for (let i = rightEdge.length - 1; i >= 0; i--) {
    ctx.lineTo(rightEdge[i].x, rightEdge[i].y);
  }
  ctx.closePath();
  ctx.fill();

  // Dorsal Saddle Markings
  ctx.fillStyle = palette.spot;
  [1, 4, 7].forEach((idx, sIdx) => {
    const sp = pts[idx];
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, sp.w * (sIdx === 1 ? 1.15 : 0.85), sp.w * 0.72, sp.angle, 0, Math.PI * 2);
    ctx.fill();
  });

  // Subtle Glossy Dorsal Ridge Highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  for (let i = 1; i < pts.length - 2; i++) {
    if (i === 1) ctx.moveTo(pts[i].x, pts[i].y);
    else ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.stroke();
}

const SOUNDWAVE_BANDS = [
  { freq: 0.075, speed: -5.4, amp: 1.0 },
  { freq: 0.165, speed: 7.2, amp: 0.78 },
  { freq: 0.31, speed: -9.8, amp: 0.62 },
  { freq: 0.54, speed: 12.5, amp: 0.48 },
  { freq: 0.88, speed: -15.0, amp: 0.35 },
];

function getSoundwaveHeight(x: number, t: number, phaseOffset: number, sharpness: number) {
  const progress = Math.max(0, (x - 145) / (W - 145));
  if (progress <= 0) return 0;

  const beatSwell = 0.82 + 0.28 * Math.sin(t * 4.8 - progress * 5.5);
  const envelope = Math.pow(progress, 1.28) * 34 * beatSwell;

  let waveSum = 0;
  for (let i = 0; i < SOUNDWAVE_BANDS.length; i++) {
    const b = SOUNDWAVE_BANDS[i];
    const raw = Math.sin(x * b.freq + t * b.speed + phaseOffset + i * 1.3);
    const spike = Math.pow(Math.abs(raw), sharpness);
    waveSum += spike * b.amp;
  }
  const normalized = waveSum / 2.35;
  return envelope * (0.28 + 1.05 * normalized);
}

export function ProfileNameplate({
  themeId,
  label,
  substatus,
  leftSlot,
  rightSlot,
  variant = 'full',
  active = false,
  onClick,
  onMainClick,
  className = '',
  testId,
}: ProfileNameplateProps) {
  const themeKey = resolveNameplateKey(themeId);
  const uid = useId().replace(/:/g, '');
  const cardRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !themeKey) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const reducedMotion = false;

    // Theme-specific particle/geometry state (faithful 1:1 with reference)
    const catMotes =
      themeKey === 'cat-beans'
        ? Array.from({ length: 18 }, () => ({
            x: 245 + Math.random() * 165,
            y: Math.random() * H,
            r: 0.8 + Math.random() * 1.6,
            vx: -0.12 + Math.random() * 0.24,
            vy: -0.18 - Math.random() * 0.22,
            phase: Math.random() * Math.PI * 2,
          }))
        : [];

    const cityWindows: {
      x: number;
      y: number;
      w: number;
      h: number;
      color: string;
      phase: number;
      speed: number;
      baseLit: boolean;
    }[] = [];
    if (themeKey === 'cityscape') {
      const buildingSpecs = [
        { x: 241, y: 33, w: 15, h: 48, cols: 3, rows: 9 },
        { x: 295, y: 22, w: 18, h: 58, cols: 4, rows: 11 },
        { x: 349, y: 24, w: 20, h: 56, cols: 4, rows: 11 },
        { x: 387, y: 34, w: 18, h: 46, cols: 4, rows: 9 },
      ];
      const windowPalette = ['#fef08a', '#fde047', '#38bdf8', '#f5d0fe', '#f472b6'];
      buildingSpecs.forEach((b) => {
        const cellW = b.w / b.cols;
        const cellH = b.h / b.rows;
        for (let r = 0; r < b.rows; r++) {
          for (let c = 0; c < b.cols; c++) {
            if (Math.random() > 0.34) {
              cityWindows.push({
                x: b.x + c * cellW + 1,
                y: b.y + r * cellH + 1,
                w: Math.max(1.8, cellW - 2.2),
                h: Math.max(1.6, cellH - 2.4),
                color: windowPalette[Math.floor(Math.random() * windowPalette.length)],
                phase: Math.random() * Math.PI * 2,
                speed: 0.6 + Math.random() * 1.6,
                baseLit: Math.random() > 0.25,
              });
            }
          }
        }
      });
    }

    const springPollen =
      themeKey === 'spring-paradise'
        ? Array.from({ length: 26 }, () => ({
            x: 185 + Math.random() * 235,
            y: Math.random() * H,
            r: 0.9 + Math.random() * 1.9,
            vx: -0.22 - Math.random() * 0.34,
            vy: -0.05 + Math.random() * 0.14,
            phase: Math.random() * Math.PI * 2,
            isDandelion: Math.random() > 0.68,
          }))
        : [];

    const meadowBlades: {
      x: number;
      y: number;
      h: number;
      hw: number;
      lean: number;
      phase: number;
      stiffness: number;
      color: string;
      hasSeedTip: boolean;
    }[] = [];
    if (themeKey === 'spring-paradise') {
      const getMeadowCrestY = (x: number) => {
        const norm = Math.max(0, Math.min(1, (x - 132) / 288));
        return 84 - 70 * Math.pow(norm, 1.38);
      };
      for (let i = 0; i < 340; i++) {
        const gx = 152 + Math.pow(Math.random(), 0.78) * 267;
        const topY = getMeadowCrestY(gx);
        if (topY >= 82.5) continue;

        const depth = Math.pow(Math.random(), 0.85);
        const gy = topY + 1.5 + depth * (84 - topY - 1.5);
        const distToLotus = Math.hypot(gx - 392, gy - 67);
        if (distToLotus < 21) continue;

        const sunFactor = Math.max(0, Math.min(1, (gx - 205) / 205)) * (1 - depth * 0.32);
        const perspectiveScale = 0.45 + depth * 0.75;
        const height = (4.2 + Math.random() * 6.8) * perspectiveScale;
        const baseHalfW = (0.42 + Math.random() * 0.36) * perspectiveScale;
        const naturalLean = -1.2 + Math.random() * 1.6 + sunFactor * 0.6;

        let color: string;
        const shadeRoll = Math.random();
        if (sunFactor > 0.62 && shadeRoll > 0.35) {
          color = shadeRoll > 0.75 ? '#a3e635' : '#65b849';
        } else if (sunFactor > 0.32 && shadeRoll > 0.28) {
          color = shadeRoll > 0.65 ? '#4ca142' : '#337d39';
        } else {
          color = shadeRoll > 0.5 ? '#245e32' : '#174224';
        }

        meadowBlades.push({
          x: gx,
          y: gy,
          h: height,
          hw: baseHalfW,
          lean: naturalLean,
          phase: gx * 0.038 + gy * 0.025 + Math.random() * 0.5,
          stiffness: 0.75 + Math.random() * 0.5,
          color,
          hasSeedTip: sunFactor > 0.55 && Math.random() > 0.91,
        });
      }
      meadowBlades.sort((a, b) => a.y - b.y);
    }

    const koiBubbles =
      themeKey === 'koi-pond'
        ? Array.from({ length: 14 }, () => ({
            x: 260 + Math.random() * 150,
            y: Math.random() * H,
            r: 0.8 + Math.random() * 1.6,
            vy: -0.25 - Math.random() * 0.3,
            phase: Math.random() * Math.PI * 2,
          }))
        : [];
    const koiRipples = [
      { x: 356, y: 44, phase: 0 },
      { x: 382, y: 52, phase: 0.5 },
    ];

    const starColors = ['#ffffff', '#dbeafe', '#bfdbfe', '#fef08a', '#93c5fd'];
    const twilightStars =
      themeKey === 'twilight'
        ? Array.from({ length: 68 }, (_, i) => ({
            x: 150 + Math.random() * 266,
            y: 5 + Math.random() * 74,
            r: i < 7 ? 1.4 + Math.random() * 0.8 : 0.55 + Math.random() * 1.0,
            hasSpikes: i < 7,
            color: starColors[i % starColors.length],
            phase: Math.random() * Math.PI * 2,
            speed: 1.2 + Math.random() * 2.4,
          }))
        : [];
    let twilightShooter = { active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 };

    const sakuraPetals =
      themeKey === 'cherry-blossoms'
        ? Array.from({ length: 24 }, (_, i) => ({
            x: 230 + Math.random() * 195,
            y: Math.random() * H,
            size: i < 5 ? 5.2 + Math.random() * 2.4 : 2.8 + Math.random() * 2.0,
            vx: -0.35 - Math.random() * 0.45,
            vy: 0.22 + Math.random() * 0.34,
            rot: Math.random() * Math.PI * 2,
            rotSpeed: (Math.random() - 0.5) * 0.06,
            flipPhase: Math.random() * Math.PI * 2,
            isBokeh: i < 5,
          }))
        : [];

    const flameSparks =
      themeKey === 'vengeance'
        ? Array.from({ length: 34 }, () => ({
            x: 180 + Math.random() * 238,
            y: 44 + Math.random() * 40,
            r: 0.75 + Math.random() * 1.35,
            vx: -0.25 + (Math.random() - 0.5) * 0.45,
            vy: -0.7 - Math.random() * 0.95,
            alpha: 0.55 + Math.random() * 0.45,
            phase: Math.random() * Math.PI * 2,
          }))
        : [];

    const angelSparkles =
      themeKey === 'angel'
        ? Array.from({ length: 18 }, (_, i) => ({
            x: 225 + Math.random() * 185,
            y: Math.random() * H,
            size: 1.6 + Math.random() * 2.4,
            vy: -0.14 - Math.random() * 0.18,
            phase: Math.random() * Math.PI * 2,
            isSquare: i % 3 === 0,
          }))
        : [];

    const angelFeathers =
      themeKey === 'angel'
        ? Array.from({ length: 6 }, () => ({
            x: 260 + Math.random() * 140,
            y: Math.random() * H,
            size: 3.2 + Math.random() * 1.8,
            vy: 0.22 + Math.random() * 0.18,
            swayPhase: Math.random() * Math.PI * 2,
          }))
        : [];

    let lastTime = performance.now();
    let tick = 1.25;
    let rafId = 0;

    const drawStep = (dt: number) => {
      tick += dt;
      ctx.clearRect(0, 0, W, H);

      if (themeKey === 'cat-beans') {
        const beamGrad = ctx.createLinearGradient(390, 0, 270, H);
        beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.16)');
        beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(315, 0);
        ctx.lineTo(415, 0);
        ctx.lineTo(365, H);
        ctx.lineTo(255, H);
        ctx.closePath();
        ctx.fill();

        for (const m of catMotes) {
          if (!reducedMotion) {
            m.x += m.vx + Math.sin(tick * 1.5 + m.phase) * 0.15;
            m.y += m.vy;
            if (m.y < 0) {
              m.y = H;
              m.x = 245 + Math.random() * 165;
            }
          }
          const alpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(tick * 2.4 + m.phase));
          ctx.fillStyle = `rgba(254, 249, 195, ${alpha})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
        }

        const cycle = (tick % 2.1) / 2.1;
        [0.22, 0.42].forEach((clapAt) => {
          const elapsed = cycle - clapAt;
          if (elapsed >= 0 && elapsed < 0.16) {
            const p = elapsed / 0.16;
            const radius = 8 + p * 34;
            const alpha = (1 - p) * 0.55;
            ctx.strokeStyle = `rgba(249, 168, 212, ${alpha})`;
            ctx.lineWidth = 2 * (1 - p * 0.6);
            ctx.beginPath();
            ctx.arc(347, 42, radius, 0, Math.PI * 2);
            ctx.stroke();
          }
        });
      } else if (themeKey === 'cityscape') {
        const sweepAngle = -0.35 + Math.sin(tick * 0.65) * 0.26;
        ctx.save();
        ctx.translate(325, 84);
        ctx.rotate(sweepAngle);
        const searchGrad = ctx.createLinearGradient(0, 0, 0, -86);
        searchGrad.addColorStop(0, 'rgba(232, 121, 249, 0.18)');
        searchGrad.addColorStop(1, 'rgba(232, 121, 249, 0)');
        ctx.fillStyle = searchGrad;
        ctx.beginPath();
        ctx.moveTo(-3, 0);
        ctx.lineTo(-18, -86);
        ctx.lineTo(18, -86);
        ctx.lineTo(3, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        for (const win of cityWindows) {
          const wave = Math.sin(tick * win.speed + win.phase);
          const lit = win.baseLit ? wave > -0.75 : wave > 0.62;
          if (!lit) continue;
          ctx.globalAlpha = 0.55 + 0.4 * (0.5 + 0.5 * wave);
          ctx.fillStyle = win.color;
          ctx.fillRect(win.x, win.y, win.w, win.h);
        }
        ctx.globalAlpha = 1;

        const beaconPulse = 0.5 + 0.5 * Math.sin(tick * 4.5);
        [
          { x: 307, y: 4.5 },
          { x: 362, y: 5.5 },
        ].forEach((b) => {
          ctx.fillStyle = `rgba(244, 63, 94, ${0.25 + 0.75 * beaconPulse})`;
          ctx.beginPath();
          ctx.arc(b.x, b.y, 1.4, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(251, 113, 133, ${0.32 * beaconPulse})`;
          ctx.beginPath();
          ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (themeKey === 'spring-paradise') {
        for (let i = 0; i < meadowBlades.length; i++) {
          const b = meadowBlades[i];
          const windWave =
            Math.sin(tick * 2.4 - b.phase) * 2.6 +
            Math.sin(tick * 5.1 - b.phase * 1.8) * 0.85;
          const tipOffsetX = (b.lean + windWave) * b.stiffness;
          const tipX = b.x + tipOffsetX;
          const tipY = b.y - b.h + Math.abs(tipOffsetX) * 0.14;
          const ctrlX = b.x + tipOffsetX * 0.35;
          const ctrlY = b.y - b.h * 0.55;

          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.moveTo(b.x - b.hw, b.y);
          ctx.quadraticCurveTo(ctrlX - b.hw * 0.35, ctrlY, tipX, tipY);
          ctx.quadraticCurveTo(ctrlX + b.hw * 0.35, ctrlY, b.x + b.hw, b.y);
          ctx.closePath();
          ctx.fill();

          if (b.hasSeedTip) {
            ctx.fillStyle = 'rgba(254, 249, 195, 0.78)';
            ctx.beginPath();
            ctx.ellipse(tipX, tipY - 0.6, 0.75, 1.4, tipOffsetX * 0.12, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        for (const p of springPollen) {
          if (!reducedMotion) {
            p.x += p.vx;
            p.y += p.vy + Math.sin(tick * 2.1 + p.phase) * 0.18;
            if (p.x < 170) {
              p.x = W + 6;
              p.y = 8 + Math.random() * 68;
            }
          }
          const glow = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(tick * 2.8 + p.phase));
          ctx.fillStyle = p.isDandelion
            ? `rgba(255, 255, 255, ${0.75 * glow})`
            : `rgba(254, 240, 138, ${0.8 * glow})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }

        const bx = 332 + Math.sin(tick * 1.15) * 26 + Math.cos(tick * 2.3) * 7;
        const by = 26 + Math.cos(tick * 1.65) * 8 + Math.sin(tick * 3.1) * 3;
        const wingBeat = Math.abs(Math.sin(tick * 11.5));
        const wingScaleX = 0.25 + 0.75 * wingBeat;

        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(-0.25 + Math.cos(tick * 1.15) * 0.22);

        ctx.save();
        ctx.scale(wingScaleX, 1);
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = '#713f12';
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.ellipse(-4.5, -2, 5.2, 3.2, -0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(-3.5, 2.2, 3.8, 2.3, 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#422006';
        ctx.beginPath();
        ctx.ellipse(0, 0, 0.9, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (themeKey === 'koi-pond') {
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.08)';
        ctx.lineWidth = 1.4;
        for (let c = 0; c < 4; c++) {
          ctx.beginPath();
          for (let x = 230; x <= W; x += 12) {
            const y =
              16 +
              c * 18 +
              Math.sin(x * 0.045 + tick * 1.5 + c * 1.6) * 5 +
              Math.cos(x * 0.08 - tick * 1.1) * 3;
            if (x === 230) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }

        for (const b of koiBubbles) {
          if (!reducedMotion) {
            b.y += b.vy;
            b.x += Math.sin(tick * 2.5 + b.phase) * 0.14;
            if (b.y < 6) {
              b.y = H - 4;
              b.x = 260 + Math.random() * 150;
            }
          }
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.stroke();
        }

        for (const rp of koiRipples) {
          const p = (tick * 0.38 + rp.phase) % 1;
          const rx = 6 + p * 34;
          const ry = 4 + p * 22;
          const alpha = (1 - p) * 0.28;
          ctx.strokeStyle = `rgba(186, 230, 253, ${alpha})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(rp.x, rp.y, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        const orbitBase = tick * 0.85;
        drawArticulatedKoi(
          ctx,
          354,
          43,
          orbitBase,
          26,
          17,
          { base: '#fff7ed', spot: '#ef4444', fin: 'rgba(255, 255, 255, 0.72)' },
          tick * 7.8,
        );
        drawArticulatedKoi(
          ctx,
          354,
          43,
          orbitBase + Math.PI,
          26,
          17,
          { base: '#facc15', spot: '#f97316', fin: 'rgba(254, 240, 138, 0.72)' },
          tick * 7.8 + 1.8,
        );
      } else if (themeKey === 'twilight') {
        const mwGrad = ctx.createLinearGradient(180, 84, 410, 0);
        mwGrad.addColorStop(0, 'rgba(147, 197, 253, 0)');
        mwGrad.addColorStop(0.5, 'rgba(191, 219, 254, 0.13)');
        mwGrad.addColorStop(1, 'rgba(147, 197, 253, 0)');
        ctx.fillStyle = mwGrad;
        ctx.fillRect(150, 0, 270, H);

        for (const st of twilightStars) {
          const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(tick * st.speed + st.phase));
          ctx.globalAlpha = twinkle;
          ctx.fillStyle = st.color;
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
          ctx.fill();

          if (st.hasSpikes) {
            const spikeLen = st.r * (3.2 + 2.2 * twinkle);
            ctx.strokeStyle = st.color;
            ctx.lineWidth = 0.75;
            ctx.beginPath();
            ctx.moveTo(st.x - spikeLen, st.y);
            ctx.lineTo(st.x + spikeLen, st.y);
            ctx.moveTo(st.x, st.y - spikeLen);
            ctx.lineTo(st.x, st.y + spikeLen);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;

        if (!reducedMotion) {
          if (!twilightShooter.active && Math.random() < 0.008) {
            twilightShooter = {
              active: true,
              x: 340 + Math.random() * 75,
              y: 6 + Math.random() * 20,
              vx: -4.2,
              vy: 1.65,
              life: 1.0,
            };
          }
          if (twilightShooter.active) {
            twilightShooter.x += twilightShooter.vx;
            twilightShooter.y += twilightShooter.vy;
            twilightShooter.life -= 0.032;
            if (twilightShooter.life <= 0) {
              twilightShooter.active = false;
            } else {
              const trailGrad = ctx.createLinearGradient(
                twilightShooter.x,
                twilightShooter.y,
                twilightShooter.x - twilightShooter.vx * 8,
                twilightShooter.y - twilightShooter.vy * 8,
              );
              trailGrad.addColorStop(0, `rgba(255, 255, 255, ${twilightShooter.life})`);
              trailGrad.addColorStop(1, 'rgba(147, 197, 253, 0)');
              ctx.strokeStyle = trailGrad;
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.moveTo(twilightShooter.x, twilightShooter.y);
              ctx.lineTo(
                twilightShooter.x - twilightShooter.vx * 8,
                twilightShooter.y - twilightShooter.vy * 8,
              );
              ctx.stroke();
            }
          }
        }
      } else if (themeKey === 'cherry-blossoms') {
        for (const pt of sakuraPetals) {
          if (!reducedMotion) {
            pt.x += pt.vx + Math.sin(tick * 1.4 + pt.flipPhase) * 0.16;
            pt.y += pt.vy;
            pt.rot += pt.rotSpeed;
            pt.flipPhase += 0.045;

            if (pt.y > H + 8 || pt.x < 210) {
              pt.x = 290 + Math.random() * 140;
              pt.y = -6;
            }
          }

          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);

          if (pt.isBokeh) {
            ctx.fillStyle = 'rgba(249, 168, 212, 0.22)';
            ctx.beginPath();
            ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const flipScale = 0.35 + 0.65 * Math.abs(Math.sin(pt.flipPhase));
            ctx.scale(1, flipScale);
            ctx.fillStyle = '#fbcfe8';
            ctx.beginPath();
            ctx.moveTo(0, -pt.size);
            ctx.bezierCurveTo(pt.size * 0.9, -pt.size * 0.6, pt.size * 0.8, pt.size * 0.6, 0, pt.size);
            ctx.bezierCurveTo(-pt.size * 0.8, pt.size * 0.6, -pt.size * 0.9, -pt.size * 0.6, 0, -pt.size);
            ctx.fill();
          }
          ctx.restore();
        }
      } else if (themeKey === 'vengeance') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const stepX = 2.5;

        const outerGrad = ctx.createLinearGradient(0, H - 44, 0, H);
        outerGrad.addColorStop(0, 'rgba(147, 51, 234, 0.15)');
        outerGrad.addColorStop(0.55, 'rgba(192, 38, 211, 0.55)');
        outerGrad.addColorStop(1, 'rgba(217, 70, 239, 0.85)');
        ctx.fillStyle = outerGrad;
        ctx.beginPath();
        ctx.moveTo(145, H);
        for (let x = 145; x <= W; x += stepX) {
          const h = getSoundwaveHeight(x, tick, 0.0, 1.35) * 1.16;
          ctx.lineTo(x, Math.max(14, H - h));
        }
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fill();

        const midGrad = ctx.createLinearGradient(0, H - 38, 0, H);
        midGrad.addColorStop(0, 'rgba(244, 114, 208, 0.45)');
        midGrad.addColorStop(0.5, 'rgba(232, 121, 249, 0.88)');
        midGrad.addColorStop(1, 'rgba(253, 224, 255, 0.98)');
        ctx.fillStyle = midGrad;
        ctx.beginPath();
        ctx.moveTo(145, H);
        const midPoints: { x: number; y: number }[] = [];
        for (let x = 145; x <= W; x += stepX) {
          const h = getSoundwaveHeight(x, tick * 1.08, 1.1, 1.75) * 0.94;
          const y = Math.max(18, H - h);
          midPoints.push({ x, y });
          ctx.lineTo(x, y);
        }
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 228, 250, 0.82)';
        ctx.lineWidth = 1.15;
        ctx.lineJoin = 'miter';
        ctx.beginPath();
        for (let i = 0; i < midPoints.length; i++) {
          if (i === 0) ctx.moveTo(midPoints[i].x, midPoints[i].y);
          else ctx.lineTo(midPoints[i].x, midPoints[i].y);
        }
        ctx.stroke();

        const coreGrad = ctx.createLinearGradient(0, H - 24, 0, H);
        coreGrad.addColorStop(0, 'rgba(251, 207, 232, 0.65)');
        coreGrad.addColorStop(0.55, 'rgba(255, 245, 255, 0.95)');
        coreGrad.addColorStop(1, 'rgba(255, 255, 255, 1)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.moveTo(165, H);
        for (let x = 165; x <= W; x += stepX) {
          const h = getSoundwaveHeight(x, tick * 1.15, 2.3, 2.1) * 0.62;
          ctx.lineTo(x, Math.max(32, H - h));
        }
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fill();

        ctx.lineCap = 'round';
        for (const sp of flameSparks) {
          const driftX = sp.vx + Math.sin(tick * 3.1 + sp.phase) * 0.38;
          if (!reducedMotion) {
            sp.x += driftX;
            sp.y += sp.vy;
            if (sp.y < 10) {
              sp.y = H - 6 + Math.random() * 5;
              sp.x = 190 + Math.pow(Math.random(), 0.78) * 226;
            }
          }
          const lifeAlpha = Math.max(0, Math.min(1, (sp.y - 10) / 48)) * sp.alpha;
          ctx.strokeStyle = `rgba(253, 224, 255, ${lifeAlpha})`;
          ctx.lineWidth = sp.r * 1.2;
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(sp.x - driftX * 2.2, sp.y - sp.vy * 2.2);
          ctx.stroke();
        }
        ctx.restore();
      } else if (themeKey === 'angel') {
        for (const sk of angelSparkles) {
          if (!reducedMotion) {
            sk.y += sk.vy;
            if (sk.y < 4) {
              sk.y = H - 6;
              sk.x = 220 + Math.random() * 190;
            }
          }
          const twinkle = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(tick * 1.8 + sk.phase));
          ctx.fillStyle = `rgba(252, 231, 243, ${0.75 * twinkle})`;
          if (sk.isSquare) {
            ctx.fillRect(sk.x - sk.size / 2, sk.y - sk.size / 2, sk.size, sk.size);
          } else {
            ctx.beginPath();
            ctx.arc(sk.x, sk.y, sk.size * 0.55, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        for (const f of angelFeathers) {
          if (!reducedMotion) {
            f.y += f.vy;
            f.swayPhase += 0.032;
            if (f.y > H + 8) {
              f.y = -8;
              f.x = 255 + Math.random() * 145;
            }
          }
          const fx = f.x + Math.sin(f.swayPhase) * 9;
          const tilt = Math.cos(f.swayPhase) * 0.45;
          ctx.save();
          ctx.translate(fx, f.y);
          ctx.rotate(tilt);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.beginPath();
          ctx.ellipse(0, 0, f.size, f.size * 0.36, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(233, 213, 255, 0.85)';
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(-f.size * 1.15, 0);
          ctx.lineTo(f.size * 0.9, 0);
          ctx.stroke();
          ctx.restore();
        }
      }
    };

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      drawStep(dt);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [themeKey]);

  if (!themeKey) {
    return null;
  }

  const plateClass = PLATE_CLASS_MAP[themeKey];

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty('--mx', `${x.toFixed(1)}%`);
    el.style.setProperty('--my', `${y.toFixed(1)}%`);
  };

  return (
    <div
      ref={cardRef}
      data-testid={testId}
      data-nameplate-theme={themeId}
      onPointerMove={handlePointerMove}
      onClick={!onMainClick ? onClick : undefined}
      className={`nameplate ${plateClass} ${variant === 'compact' ? 'nameplate-compact' : ''} ${
        active ? 'nameplate-active' : ''
      } ${onClick || onMainClick ? 'cursor-pointer' : 'cursor-default'} ${className}`}
    >
      <div className="readability-gradient" />

      {onMainClick ? (
        <button
          type="button"
          onClick={onMainClick}
          className="relative z-10 flex items-center flex-1 min-w-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9CFC33]/70 rounded-lg cursor-pointer"
        >
          {leftSlot && <span className="mr-2.5 shrink-0 flex items-center">{leftSlot}</span>}
          <span className="member-text-stack flex-1 min-w-0">
            <span className="plate-label">{label}</span>
            {substatus && <span className="member-substatus">{substatus}</span>}
          </span>
        </button>
      ) : (
        <>
          {leftSlot && <div className="relative z-10 mr-2.5 shrink-0 flex items-center">{leftSlot}</div>}

          <div className="member-text-stack flex-1 min-w-0">
            <span className="plate-label">{label}</span>
            {substatus && <span className="member-substatus">{substatus}</span>}
          </div>
        </>
      )}

      {rightSlot && (
        <div className="relative z-10 ml-2 shrink-0 flex items-center gap-1">{rightSlot}</div>
      )}

      {/* Theme-specific reference decorative & SVG artwork layers */}
      {themeKey === 'cat-beans' && (
        <>
          <div className="cat-halftone" />
          <canvas className="fx-canvas" ref={canvasRef} />
          <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
            <defs>
              <linearGradient id={`${uid}-catFurGrad`} x1="16" y1="10" x2="60" y2="92" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#ffd5a4" />
                <stop offset="35%" stopColor="#f2a65a" />
                <stop offset="78%" stopColor="#d97b38" />
                <stop offset="100%" stopColor="#b55922" />
              </linearGradient>
              <linearGradient id={`${uid}-catFurRim`} x1="16" y1="20" x2="34" y2="60" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fff1db" stopOpacity="0.78" />
                <stop offset="100%" stopColor="#ffd5a4" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={`${uid}-catFurShadow`} x1="40" y1="20" x2="62" y2="88" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#8c3b14" stopOpacity="0" />
                <stop offset="100%" stopColor="#6e290b" stopOpacity="0.52" />
              </linearGradient>
              <radialGradient id={`${uid}-beanPadGrad`} cx="38%" cy="32%" r="68%">
                <stop offset="0%" stopColor="#ffb3c6" />
                <stop offset="48%" stopColor="#f27a96" />
                <stop offset="88%" stopColor="#c94b6b" />
                <stop offset="100%" stopColor="#9e3350" />
              </radialGradient>
              <g id={`${uid}-tabby-paw-art`}>
                <ellipse cx="38" cy="44" rx="26" ry="34" fill="#d8b4fe" opacity="0.24" />
                <path
                  d="M17 94 L18.5 74 L16.8 70.5 L19 67 L19.6 52 L18 49 L20 45.5 L20.2 38 C20.2 31 23 26.5 27 25.5 C27 18.5 31.5 14.5 35.5 15 C38 12.5 43 12.5 45.5 15.8 C50 15 54.5 18.5 54.5 24.5 C59 26 62.5 31.5 61 39.5 L60.2 54 L62 57.5 L59.8 61 L58.8 75 L60.4 78.5 L58.2 82 L57 94 Z"
                  fill={`url(#${uid}-catFurGrad)`}
                />
                <path
                  d="M20.2 38 C20.2 31 23 26.5 27 25.5 C27 18.5 31.5 14.5 35.5 15 C32 19 26 36 24 94 L17 94 Z"
                  fill={`url(#${uid}-catFurRim)`}
                />
                <path
                  d="M44 15 C50 15 54.5 18.5 54.5 24.5 C59 26 62.5 31.5 61 39.5 L57 94 L44 94 C47 64 47 38 44 15 Z"
                  fill={`url(#${uid}-catFurShadow)`}
                />
                <path d="M19.5 54 C26 52.5 31.5 54.8 34.5 57.5 C30 59.8 25 60.2 19 59.5 Z" fill="#a84919" opacity="0.82" />
                <path d="M59.4 62 C51.5 60.5 45.5 62.8 42.5 65.5 C47 67.8 53 68.2 58.8 67.5 Z" fill="#a84919" opacity="0.82" />
                <path d="M18.2 75 C26 73.5 32 75.8 35 78.5 C30 80.8 24 81.2 17.8 80.5 Z" fill="#a84919" opacity="0.82" />
                <path d="M58 82 C50 80.5 44 82.8 41 85.5 C45.5 87.8 51.5 88.2 57.6 87.5 Z" fill="#a84919" opacity="0.82" />
                <path
                  d="M28 50 L27.5 56 M33 48 L32.8 54 M44 49 L44.4 55 M31 67 L30.6 73 M45 69 L45.5 75"
                  stroke="#c46629"
                  strokeWidth="1.1"
                  strokeLinecap="round"
                  opacity="0.55"
                />
                <path
                  d="M17 94 L18.5 74 L16.8 70.5 L19 67 L19.6 52 L18 49 L20 45.5 L20.2 38 C20.2 31 23 26.5 27 25.5 C27 18.5 31.5 14.5 35.5 15 C38 12.5 43 12.5 45.5 15.8 C50 15 54.5 18.5 54.5 24.5 C59 26 62.5 31.5 61 39.5 L60.2 54 L62 57.5 L59.8 61 L58.8 75 L60.4 78.5 L58.2 82 L57 94"
                  stroke="#4a1d1f"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path d="M27 25.5 C27.2 29 27.8 31.5 28.5 33" stroke="#6e291e" strokeWidth="1.5" strokeLinecap="round" />
                <path d="M35.8 15.5 C35.8 20 36 23.5 36.2 26" stroke="#6e291e" strokeWidth="1.5" strokeLinecap="round" />
                <path d="M45.5 16.2 C45.2 20.5 44.8 23.8 44.4 26" stroke="#6e291e" strokeWidth="1.5" strokeLinecap="round" />
                <path d="M54.2 24.8 C53.5 28.2 52.8 30.8 52.2 32.2" stroke="#6e291e" strokeWidth="1.5" strokeLinecap="round" />
                <ellipse cx="25.2" cy="33.0" rx="3.4" ry="4.4" transform="rotate(-15 25.2 33.0)" fill="#8c3b19" opacity="0.45" />
                <ellipse cx="32.6" cy="25.8" rx="3.5" ry="4.6" transform="rotate(-5 32.6 25.8)" fill="#8c3b19" opacity="0.45" />
                <ellipse cx="41.4" cy="25.6" rx="3.5" ry="4.6" transform="rotate(6 41.4 25.6)" fill="#8c3b19" opacity="0.45" />
                <ellipse cx="49.2" cy="32.0" rx="3.4" ry="4.4" transform="rotate(16 49.2 32.0)" fill="#8c3b19" opacity="0.45" />
                <ellipse cx="25.2" cy="32.2" rx="3.1" ry="4.2" transform="rotate(-15 25.2 32.2)" fill={`url(#${uid}-beanPadGrad)`} />
                <ellipse cx="24.3" cy="30.5" rx="1.15" ry="1.85" transform="rotate(-15 24.3 30.5)" fill="#ffe4ec" opacity="0.9" />
                <ellipse cx="32.6" cy="25.0" rx="3.2" ry="4.4" transform="rotate(-5 32.6 25.0)" fill={`url(#${uid}-beanPadGrad)`} />
                <ellipse cx="31.7" cy="23.2" rx="1.15" ry="1.95" transform="rotate(-5 31.7 23.2)" fill="#ffe4ec" opacity="0.9" />
                <ellipse cx="41.4" cy="24.8" rx="3.2" ry="4.4" transform="rotate(6 41.4 24.8)" fill={`url(#${uid}-beanPadGrad)`} />
                <ellipse cx="40.5" cy="23.0" rx="1.15" ry="1.95" transform="rotate(6 40.5 23.0)" fill="#ffe4ec" opacity="0.9" />
                <ellipse cx="49.2" cy="31.2" rx="3.1" ry="4.2" transform="rotate(16 49.2 31.2)" fill={`url(#${uid}-beanPadGrad)`} />
                <ellipse cx="48.3" cy="29.5" rx="1.15" ry="1.85" transform="rotate(16 48.3 29.5)" fill="#ffe4ec" opacity="0.9" />
                <path
                  d="M28.5 43.2 C28.5 38.0 33.4 35.0 38.0 35.0 C42.6 35.0 47.5 38.0 47.5 43.2 C47.5 46.8 44.0 48.4 41.0 47.7 C39.1 47.2 36.9 47.2 35.0 47.7 C32.0 48.4 28.5 46.8 28.5 43.2 Z"
                  fill="#8c3b19"
                  opacity="0.42"
                />
                <path
                  d="M28.8 42.2 C28.8 37.2 33.5 34.2 38.0 34.2 C42.5 34.2 47.2 37.2 47.2 42.2 C47.2 45.8 43.8 47.4 41.0 46.7 C39.1 46.2 36.9 46.2 35.0 46.7 C32.2 47.4 28.8 45.8 28.8 42.2 Z"
                  fill={`url(#${uid}-beanPadGrad)`}
                />
                <ellipse cx="35.4" cy="38.0" rx="3.8" ry="1.45" transform="rotate(-12 35.4 38.0)" fill="#ffe4ec" opacity="0.92" />
              </g>
            </defs>
          </svg>
          <div className="cat-clap-stage">
            <div className="cat-contact-shadow" />
            <div className="clap-impact-burst">
              <svg viewBox="0 0 44 32" width="100%" height="100%" fill="none">
                <line x1="22" y1="11" x2="22" y2="3" stroke="#fef08a" strokeWidth="2" strokeLinecap="round" />
                <line x1="13" y1="14" x2="7" y2="8" stroke="#fbcfe8" strokeWidth="2" strokeLinecap="round" />
                <line x1="31" y1="14" x2="37" y2="8" stroke="#fbcfe8" strokeWidth="2" strokeLinecap="round" />
                <path
                  d="M22 24 C22 24 17 20.5 17 17.5 C17 15.8 18.3 14.6 19.9 14.6 C20.9 14.6 21.6 15.2 22 15.9 C22.4 15.2 23.1 14.6 24.1 14.6 C25.7 14.6 27 15.8 27 17.5 C27 20.5 22 24 22 24 Z"
                  fill="#f472b6"
                />
              </svg>
            </div>
            <div className="cat-paw-left">
              <svg viewBox="0 0 74 96" width="100%" height="100%" fill="none">
                <use href={`#${uid}-tabby-paw-art`} />
              </svg>
            </div>
            <div className="cat-paw-right">
              <svg viewBox="0 0 74 96" width="100%" height="100%" fill="none">
                <g transform="translate(74, 0) scale(-1, 1)">
                  <use href={`#${uid}-tabby-paw-art`} />
                </g>
              </svg>
            </div>
          </div>
        </>
      )}

      {themeKey === 'cityscape' && (
        <>
          <svg className="city-clouds" viewBox="0 0 280 46" fill="none" aria-hidden="true">
            <path d="M18 32 Q42 15 72 26 Q102 12 135 25 Q165 14 195 28 L195 42 L18 42 Z" fill="#a855f7" opacity="0.22" />
            <path d="M110 24 Q142 8 178 19 Q212 7 246 21 Q264 15 278 24 L278 40 L110 40 Z" fill="#d8b4fe" opacity="0.22" />
          </svg>
          <svg className="art-layer" viewBox="0 0 420 84" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id={`${uid}-skyFar`} x1="0" y1="20" x2="0" y2="84" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#581c87" stopOpacity="0.52" />
                <stop offset="100%" stopColor="#1e083d" stopOpacity="0.96" />
              </linearGradient>
              <linearGradient id={`${uid}-skyMid`} x1="0" y1="14" x2="0" y2="84" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#7e22ce" stopOpacity="0.86" />
                <stop offset="100%" stopColor="#240645" stopOpacity="0.99" />
              </linearGradient>
              <linearGradient id={`${uid}-skyFront`} x1="0" y1="8" x2="0" y2="84" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#a855f7" />
                <stop offset="35%" stopColor="#581c87" />
                <stop offset="100%" stopColor="#150429" />
              </linearGradient>
              <linearGradient id={`${uid}-skyTall`} x1="0" y1="4" x2="0" y2="84" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#d946ef" />
                <stop offset="30%" stopColor="#6b21a8" />
                <stop offset="100%" stopColor="#120324" />
              </linearGradient>
            </defs>
            <rect x="172" y="54" width="22" height="30" fill={`url(#${uid}-skyFar)`} />
            <rect x="200" y="46" width="26" height="38" fill={`url(#${uid}-skyFar)`} />
            <rect x="252" y="38" width="28" height="46" fill={`url(#${uid}-skyFar)`} />
            <rect x="308" y="28" width="30" height="56" fill={`url(#${uid}-skyFar)`} />
            <rect x="364" y="34" width="26" height="50" fill={`url(#${uid}-skyFar)`} />

            <rect x="224" y="34" width="26" height="50" rx="1" fill={`url(#${uid}-skyMid)`} />
            <rect x="229" y="30" width="10" height="4" fill="#4c1d95" />
            <rect x="278" y="22" width="30" height="62" rx="1" fill={`url(#${uid}-skyMid)`} />
            <rect x="334" y="26" width="28" height="58" rx="1" fill={`url(#${uid}-skyMid)`} />

            <rect x="238" y="28" width="26" height="56" rx="1.5" fill={`url(#${uid}-skyFront)`} />
            <rect x="257" y="28" width="7" height="56" fill="#0d021c" opacity="0.45" />
            <line x1="238" y1="28.5" x2="264" y2="28.5" stroke="#f5d0fe" strokeWidth="1.2" opacity="0.85" />

            <rect x="292" y="18" width="30" height="66" rx="1.5" fill={`url(#${uid}-skyFront)`} />
            <rect x="297" y="13" width="20" height="5" rx="1" fill="#9333ea" />
            <rect x="314" y="18" width="8" height="66" fill="#0d021c" opacity="0.45" />
            <line x1="297" y1="13.5" x2="317" y2="13.5" stroke="#fae8ff" strokeWidth="1.3" opacity="0.9" />
            <line x1="307" y1="5" x2="307" y2="13" stroke="#f5d0fe" strokeWidth="1.5" />

            <rect x="346" y="19" width="32" height="65" rx="1.5" fill={`url(#${uid}-skyTall)`} />
            <rect x="370" y="19" width="8" height="65" fill="#0d021c" opacity="0.45" />
            <line x1="346" y1="19.5" x2="378" y2="19.5" stroke="#ffffff" strokeWidth="1.5" opacity="0.95" />
            <line x1="362" y1="6" x2="362" y2="19" stroke="#ffffff" strokeWidth="1.7" />
            <rect x="343.5" y="29" width="2.4" height="16" rx="1" fill="#38bdf8" />
            <rect x="377.5" y="34" width="2.4" height="14" rx="1" fill="#f472b6" />

            <rect x="384" y="30" width="30" height="54" rx="1.5" fill={`url(#${uid}-skyFront)`} />
            <rect x="406" y="30" width="8" height="54" fill="#0d021c" opacity="0.45" />
            <line x1="384" y1="30.5" x2="414" y2="30.5" stroke="#f5d0fe" strokeWidth="1.2" opacity="0.85" />
          </svg>
          <canvas className="fx-canvas" ref={canvasRef} />
        </>
      )}

      {themeKey === 'spring-paradise' && (
        <>
          <svg className="art-layer" viewBox="0 0 420 84" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id={`${uid}-meadowMain`} x1="145" y1="84" x2="418" y2="16" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#183f2b" />
                <stop offset="34%" stopColor="#2b6336" />
                <stop offset="68%" stopColor="#529e43" />
                <stop offset="100%" stopColor="#8cd459" />
              </linearGradient>
              <linearGradient id={`${uid}-meadowSunlit`} x1="230" y1="84" x2="420" y2="20" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#68b350" stopOpacity="0.1" />
                <stop offset="55%" stopColor="#bef264" stopOpacity="0.48" />
                <stop offset="100%" stopColor="#fef08a" stopOpacity="0.62" />
              </linearGradient>
              <linearGradient id={`${uid}-mountainShadow`} x1="140" y1="26" x2="360" y2="66" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#2b4c6e" stopOpacity="0.52" />
                <stop offset="100%" stopColor="#3e6b8a" stopOpacity="0.88" />
              </linearGradient>
              <linearGradient id={`${uid}-mountainSunFace`} x1="220" y1="24" x2="410" y2="60" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#5282a6" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#7eb2cc" stopOpacity="0.85" />
              </linearGradient>
              <linearGradient id={`${uid}-valleyMist`} x1="0" y1="42" x2="0" y2="68" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0" />
                <stop offset="50%" stopColor="#e0f2fe" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#e0f2fe" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={`${uid}-sunBeamGrad`} x1="405" y1="0" x2="215" y2="84" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#fef9c3" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={`${uid}-lotusPetalReal`} x1="0" y1="-13" x2="0" y2="4" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fff1f5" />
                <stop offset="42%" stopColor="#f9a8d4" />
                <stop offset="80%" stopColor="#ec4899" />
                <stop offset="100%" stopColor="#9d174d" />
              </linearGradient>
              <linearGradient id={`${uid}-lotusInnerPetal`} x1="0" y1="-12" x2="0" y2="2" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="55%" stopColor="#fbcfe8" />
                <stop offset="100%" stopColor="#db2777" />
              </linearGradient>
            </defs>

            <polygon points="348,0 420,0 320,84 235,84" fill={`url(#${uid}-sunBeamGrad)`} />
            <polygon points="392,0 420,0 385,84 342,84" fill={`url(#${uid}-sunBeamGrad)`} />

            <g className="spring-cloud-1" opacity="0.68">
              <ellipse cx="255" cy="18" rx="30" ry="8" fill="#bae6fd" />
              <ellipse cx="256" cy="16" rx="28" ry="7.5" fill="#f0f9ff" />
              <ellipse cx="276" cy="14" rx="22" ry="7.5" fill="#ffffff" />
              <ellipse cx="238" cy="19" rx="18" ry="6" fill="#e0f2fe" />
            </g>
            <g className="spring-cloud-2" opacity="0.84">
              <ellipse cx="355" cy="22" rx="36" ry="9" fill="#bae6fd" />
              <ellipse cx="355" cy="20" rx="35" ry="9" fill="#ffffff" />
              <ellipse cx="334" cy="18" rx="20" ry="7" fill="#fefce8" />
              <ellipse cx="378" cy="21" rx="22" ry="7" fill="#ffffff" />
            </g>

            <path d="M125 84 L192 40 L246 56 L312 26 L378 48 L420 33 L420 84 Z" fill={`url(#${uid}-mountainShadow)`} />
            <path d="M192 40 L214 50 L204 62 L188 56 Z" fill={`url(#${uid}-mountainSunFace)`} />
            <path d="M312 26 L346 42 L332 58 L306 46 Z" fill={`url(#${uid}-mountainSunFace)`} />
            <path d="M378 48 L420 33 L420 56 L372 60 Z" fill={`url(#${uid}-mountainSunFace)`} />

            <rect x="145" y="42" width="275" height="24" fill={`url(#${uid}-valleyMist)`} />

            <path d="M132 84 C202 78 262 61 316 40 C358 24 390 17 420 14 L420 84 Z" fill={`url(#${uid}-meadowMain)`} />
            <path d="M218 84 C276 67 338 44 420 22 L420 84 Z" fill={`url(#${uid}-meadowSunlit)`} />

            <path d="M175 84 C235 74 295 56 365 34 C388 27 406 23 420 21 L420 84 Z" fill="#173d24" opacity="0.28" />
            <path d="M245 84 C298 69 354 50 420 35 L420 84 Z" fill="#296633" opacity="0.32" />
            <ellipse cx="318" cy="62" rx="34" ry="9" transform="rotate(-18 318 62)" fill="#bef264" opacity="0.24" />
            <ellipse cx="368" cy="40" rx="28" ry="8" transform="rotate(-22 368 40)" fill="#fef08a" opacity="0.24" />

            <g className="spring-grass-sway">
              <g fill="#1e522d" opacity="0.72">
                <circle cx="256" cy="76" r="6" />
                <circle cx="263" cy="75" r="5" />
                <circle cx="312" cy="64" r="7" />
                <circle cx="320" cy="62" r="5.5" />
                <circle cx="358" cy="46" r="6.5" />
              </g>
              <path d="M268 79 L268 70 M288 73 L288 61 M305 80 L305 71 M322 65 L322 53 M338 75 L338 63 M350 54 L350 43 M364 66 L364 55" stroke="#1b4d27" strokeWidth="1.1" strokeLinecap="round" />
              <g transform="translate(268, 70)">
                <circle cx="-1.6" cy="-1.2" r="1.7" fill="#fde047" />
                <circle cx="1.6" cy="-1.2" r="1.7" fill="#facc15" />
                <circle cx="0" cy="1.5" r="1.7" fill="#fde047" />
                <circle cx="0" cy="0" r="1.1" fill="#b45309" />
              </g>
              <g transform="translate(288, 61)">
                <circle cx="-1.8" cy="0" r="1.8" fill="#fb7185" />
                <circle cx="1.8" cy="0" r="1.8" fill="#fda4af" />
                <circle cx="0" cy="-1.8" r="1.8" fill="#fb7185" />
                <circle cx="0" cy="1.8" r="1.8" fill="#f43f5e" />
                <circle cx="0" cy="0" r="1.2" fill="#fef08a" />
              </g>
              <g transform="translate(305, 71)">
                <ellipse cx="0" cy="0" rx="3.2" ry="1.3" fill="#ffffff" />
                <ellipse cx="0" cy="0" rx="1.3" ry="3.2" fill="#ffffff" />
                <circle cx="0" cy="0" r="1.2" fill="#f59e0b" />
              </g>
              <g transform="translate(322, 53)">
                <circle cx="-1.7" cy="-1" r="1.8" fill="#fef08a" />
                <circle cx="1.7" cy="-1" r="1.8" fill="#fde047" />
                <circle cx="0" cy="1.6" r="1.8" fill="#facc15" />
                <circle cx="0" cy="0" r="1.1" fill="#92400e" />
              </g>
              <g transform="translate(338, 63)">
                <circle cx="-1.8" cy="-1.1" r="1.9" fill="#fde047" />
                <circle cx="1.8" cy="-1.1" r="1.9" fill="#fef08a" />
                <circle cx="0" cy="1.7" r="1.9" fill="#facc15" />
                <circle cx="0" cy="0" r="1.2" fill="#92400e" />
              </g>
              <g transform="translate(350, 43)">
                <circle cx="-1.6" cy="0" r="1.7" fill="#fda4af" />
                <circle cx="1.6" cy="0" r="1.7" fill="#fecdd3" />
                <circle cx="0" cy="-1.6" r="1.7" fill="#fb7185" />
                <circle cx="0" cy="0" r="1.1" fill="#fde047" />
              </g>
              <g transform="translate(364, 55)">
                <ellipse cx="0" cy="0" rx="3.4" ry="1.4" fill="#ffffff" />
                <ellipse cx="0" cy="0" rx="1.4" ry="3.4" fill="#ffffff" />
                <circle cx="0" cy="0" r="1.2" fill="#f59e0b" />
              </g>
            </g>

            <g className="spring-blossom-sway" transform="translate(405, 10)">
              <ellipse cx="-10" cy="4" rx="9" ry="5" transform="rotate(-24 -10 4)" fill={`url(#${uid}-lotusPetalReal)`} stroke="#831843" strokeWidth="0.5" />
              <ellipse cx="-5" cy="11" rx="9" ry="5" transform="rotate(-64 -5 11)" fill={`url(#${uid}-lotusInnerPetal)`} stroke="#831843" strokeWidth="0.5" />
              <ellipse cx="5" cy="10" rx="8" ry="4.6" transform="rotate(34 5 10)" fill="#f9a8d4" />
              <circle cx="-1" cy="5" r="3.1" fill="#fde047" />
            </g>

            <g className="spring-blossom-sway">
              <path d="M358 84 C363 66 379 60 395 67 C384 76 373 82 358 84 Z" fill="#134223" />
              <path d="M362 82 Q377 73 391 68" stroke="#4ade80" strokeWidth="0.8" opacity="0.45" fill="none" />
              <path d="M397 66 C401 49 414 43 420 47 L420 68 Z" fill="#1e5c34" />
              <ellipse cx="375" cy="78" rx="17" ry="6.8" transform="rotate(-16 375 78)" fill="#184f2c" />
              <path d="M362 81 Q375 77 389 75" stroke="#86efac" strokeWidth="0.9" opacity="0.5" fill="none" />

              <g transform="translate(389, 65)">
                <ellipse cx="0" cy="5" rx="14" ry="5" fill="#0d2e18" opacity="0.42" />
                <ellipse cx="-13.5" cy="2" rx="12" ry="6.2" transform="rotate(-20 -13.5 2)" fill={`url(#${uid}-lotusPetalReal)`} stroke="#831843" strokeWidth="0.55" />
                <ellipse cx="13.5" cy="2" rx="12" ry="6.2" transform="rotate(20 13.5 2)" fill={`url(#${uid}-lotusPetalReal)`} stroke="#831843" strokeWidth="0.55" />
                <ellipse cx="-8.5" cy="-8.5" rx="11" ry="6" transform="rotate(-52 -8.5 -8.5)" fill={`url(#${uid}-lotusPetalReal)`} stroke="#831843" strokeWidth="0.55" />
                <ellipse cx="8.5" cy="-8.5" rx="11" ry="6" transform="rotate(52 8.5 -8.5)" fill={`url(#${uid}-lotusPetalReal)`} stroke="#831843" strokeWidth="0.55" />
                <ellipse cx="0" cy="-10.5" rx="7.2" ry="11.5" fill={`url(#${uid}-lotusInnerPetal)`} stroke="#9d174d" strokeWidth="0.55" />
                <line x1="0" y1="-2" x2="0" y2="-18" stroke="#f472b6" strokeWidth="0.6" opacity="0.55" />
                <ellipse cx="-4.5" cy="-3.5" rx="5.8" ry="8.5" transform="rotate(-24 -4.5 -3.5)" fill={`url(#${uid}-lotusInnerPetal)`} stroke="#9d174d" strokeWidth="0.5" />
                <ellipse cx="4.5" cy="-3.5" rx="5.8" ry="8.5" transform="rotate(24 4.5 -3.5)" fill={`url(#${uid}-lotusInnerPetal)`} stroke="#9d174d" strokeWidth="0.5" />
                <circle cx="0" cy="-1" r="4.8" fill="#b45309" />
                <circle cx="0" cy="-1.6" r="3.2" fill="#fde047" />
                <circle cx="-1.5" cy="-2.2" r="0.7" fill="#ffffff" />
                <circle cx="1.6" cy="-1.8" r="0.7" fill="#ffffff" />
                <circle cx="-9.5" cy="1.2" r="1.3" fill="#ffffff" opacity="0.9" />
              </g>

              <g transform="translate(413, 73)">
                <ellipse cx="-9.5" cy="-4" rx="9.5" ry="5.2" transform="rotate(-35 -9.5 -4)" fill={`url(#${uid}-lotusPetalReal)`} stroke="#831843" strokeWidth="0.5" />
                <ellipse cx="2" cy="-9.5" rx="8.5" ry="5.2" transform="rotate(15 2 -9.5)" fill={`url(#${uid}-lotusInnerPetal)`} stroke="#831843" strokeWidth="0.5" />
                <ellipse cx="-5" cy="5.5" rx="9.5" ry="5.2" transform="rotate(20 -5 5.5)" fill="#db2777" />
                <circle cx="-2" cy="-1" r="3.4" fill="#fde047" />
              </g>
            </g>
          </svg>
          <canvas className="fx-canvas" ref={canvasRef} />
        </>
      )}

      {themeKey === 'koi-pond' && (
        <>
          <svg className="art-layer" viewBox="0 0 420 84" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <radialGradient id={`${uid}-lilyPadGrad`} cx="40%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#588c52" />
                <stop offset="70%" stopColor="#355e32" />
                <stop offset="100%" stopColor="#1e3b1c" />
              </radialGradient>
            </defs>
            <circle cx="360" cy="44" r="58" fill="#38bdf8" opacity="0.12" />
            <g opacity="0.34">
              <ellipse cx="322" cy="68" rx="13" ry="8" fill="#0c2238" />
              <ellipse cx="338" cy="74" rx="10" ry="6" fill="#091a2b" />
              <ellipse cx="395" cy="46" rx="14" ry="9" fill="#0c2238" />
              <ellipse cx="290" cy="76" rx="11" ry="6" fill="#0a1d30" />
            </g>
            <g opacity="0.45">
              <ellipse cx="393" cy="83" rx="17" ry="11" fill="#051324" />
              <ellipse cx="348" cy="85" rx="14" ry="9" fill="#051324" />
              <ellipse cx="405" cy="21" rx="12" ry="8" fill="#051324" />
            </g>
            <g opacity="0.9">
              <path d="M386 81 A17 12 0 1 1 412 69 L399 76 Z" fill={`url(#${uid}-lilyPadGrad)`} stroke="#1b3619" strokeWidth="0.9" />
              <path d="M399 76 L391 67 M399 76 L406 66 M399 76 L388 76" stroke="#7cb374" strokeWidth="0.7" opacity="0.45" />
              <path d="M342 83 A14 10 0 1 1 364 75 L353 80 Z" fill={`url(#${uid}-lilyPadGrad)`} stroke="#1b3619" strokeWidth="0.8" />
              <path d="M402 14 A12 8 0 1 1 418 22 L410 17 Z" fill={`url(#${uid}-lilyPadGrad)`} opacity="0.85" />
            </g>
          </svg>
          <canvas className="fx-canvas" ref={canvasRef} />
        </>
      )}

      {themeKey === 'twilight' && (
        <>
          <div className="twilight-nebula" />
          <canvas className="fx-canvas" ref={canvasRef} />
        </>
      )}

      {themeKey === 'cherry-blossoms' && (
        <>
          <svg className="art-layer" viewBox="0 0 420 84" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id={`${uid}-sakuraPetalGrad`} x1="0" y1="-16" x2="0" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#ffe4ee" />
                <stop offset="52%" stopColor="#f5a3be" />
                <stop offset="88%" stopColor="#d45982" />
                <stop offset="100%" stopColor="#9d174d" />
              </linearGradient>
              <linearGradient id={`${uid}-sakuraBranchGrad`} x1="275" y1="84" x2="420" y2="38" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#1f072e" />
                <stop offset="55%" stopColor="#3b114f" />
                <stop offset="100%" stopColor="#581c75" />
              </linearGradient>
              <g id={`${uid}-sakura-blossom-rich`}>
                <circle cx="0" cy="0" r="14" fill="#f9a8d4" opacity="0.16" />
                {[0, 72, 144, 216, 288].map((deg) => (
                  <g key={deg} transform={deg === 0 ? undefined : `rotate(${deg})`}>
                    <path
                      d="M0 0 C-5.5 -7 -5.5 -14.5 -1.4 -16.5 L0 -14.2 L1.4 -16.5 C5.5 -14.5 5.5 -7 0 0 Z"
                      fill={`url(#${uid}-sakuraPetalGrad)`}
                      stroke="#4a1536"
                      strokeWidth="0.75"
                      strokeLinejoin="round"
                    />
                    <line x1="0" y1="-2" x2="0" y2="-11" stroke="#be185d" strokeWidth="0.5" opacity="0.45" />
                  </g>
                ))}
                <circle cx="0" cy="0" r="3.2" fill="#831843" />
                <path d="M0 0 L-3 -4.5 M0 0 L3.2 -4 M0 0 L4.5 1.8 M0 0 L-1.5 4.8 M0 0 L-4.5 1.2" stroke="#fbcfe8" strokeWidth="0.6" />
                <circle cx="-3" cy="-4.5" r="0.95" fill="#fde047" />
                <circle cx="3.2" cy="-4" r="0.95" fill="#fde047" />
                <circle cx="4.5" cy="1.8" r="0.95" fill="#fde047" />
                <circle cx="-1.5" cy="4.8" r="0.95" fill="#fde047" />
                <circle cx="-4.5" cy="1.2" r="0.95" fill="#fde047" />
              </g>
            </defs>

            <g opacity="0.32">
              <circle cx="328" cy="54" r="11" fill="#f472b6" />
              <circle cx="378" cy="28" r="13" fill="#f9a8d4" />
              <circle cx="302" cy="70" r="9" fill="#e879f9" />
            </g>

            <g className="sakura-cluster-sway">
              <path d="M275 84 Q340 76 420 42" stroke={`url(#${uid}-sakuraBranchGrad)`} strokeWidth="4.4" fill="none" strokeLinecap="round" />
              <path d="M277 82.5 Q341 74.5 419 40.5" stroke="#c084fc" strokeWidth="0.9" opacity="0.45" fill="none" />
              <path d="M356 72 Q386 55 416 26" stroke={`url(#${uid}-sakuraBranchGrad)`} strokeWidth="3.0" fill="none" strokeLinecap="round" />

              <ellipse cx="326" cy="71" rx="3.2" ry="5.5" transform="rotate(-35 326 71)" fill="#f472b6" stroke="#4a1536" strokeWidth="0.7" />
              <ellipse cx="401" cy="29" rx="3.0" ry="5.2" transform="rotate(-20 401 29)" fill="#fbcfe8" stroke="#4a1536" strokeWidth="0.7" />

              <use href={`#${uid}-sakura-blossom-rich`} transform="translate(288, 81) scale(0.72) rotate(14)" />
              <use href={`#${uid}-sakura-blossom-rich`} transform="translate(314, 78) scale(0.86, 0.74) rotate(-18)" />
              <use href={`#${uid}-sakura-blossom-rich`} transform="translate(340, 75) scale(0.96) rotate(22)" />
              <use href={`#${uid}-sakura-blossom-rich`} transform="translate(366, 68) scale(1.16) rotate(-12)" />
              <use href={`#${uid}-sakura-blossom-rich`} transform="translate(392, 56) scale(1.24, 1.12) rotate(16)" />
              <use href={`#${uid}-sakura-blossom-rich`} transform="translate(410, 36) scale(1.04) rotate(-26)" />
              <use href={`#${uid}-sakura-blossom-rich`} transform="translate(412, 71) scale(1.08) rotate(8)" />
              <use href={`#${uid}-sakura-blossom-rich`} transform="translate(384, 81) scale(0.92, 0.78) rotate(-14)" />
            </g>
          </svg>
          <canvas className="fx-canvas" ref={canvasRef} />
        </>
      )}

      {themeKey === 'vengeance' && (
        <>
          <div className="vengeance-glow" />
          <canvas className="fx-canvas" ref={canvasRef} />
        </>
      )}

      {themeKey === 'angel' && (
        <>
          <svg className="angel-clouds" viewBox="0 0 260 54" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id={`${uid}-angelCloudGrad`} x1="0" y1="14" x2="0" y2="54" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fbcfe8" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#581c87" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d="M20 54 Q45 28 82 38 Q115 20 155 34 Q190 18 228 32 Q248 26 260 36 L260 54 Z" fill={`url(#${uid}-angelCloudGrad)`} />
          </svg>
          <canvas className="fx-canvas" ref={canvasRef} />
          <div className="angel-heart-float">
            <svg viewBox="0 0 68 48" width="100%" height="100%" fill="none" aria-hidden="true">
              <defs>
                <radialGradient id={`${uid}-angelHeartGrad`} cx="36%" cy="30%" r="72%">
                  <stop offset="0%" stopColor="#ffe4f0" />
                  <stop offset="42%" stopColor="#f79bc0" />
                  <stop offset="82%" stopColor="#d65c89" />
                  <stop offset="100%" stopColor="#9e335c" />
                </radialGradient>
                <linearGradient id={`${uid}-wingPlumeGrad`} x1="0" y1="10" x2="0" y2="34" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="65%" stopColor="#ece6f7" />
                  <stop offset="100%" stopColor="#c3b4db" />
                </linearGradient>
                <linearGradient id={`${uid}-haloGoldGrad`} x1="22" y1="4" x2="46" y2="10" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="50%" stopColor="#facc15" />
                  <stop offset="100%" stopColor="#fde047" />
                </linearGradient>
              </defs>
              <ellipse cx="34" cy="7.5" rx="9.5" ry="2.6" stroke={`url(#${uid}-haloGoldGrad)`} strokeWidth="1.8" opacity="0.92" />
              <g className="angel-wing-left">
                <path
                  d="M25 20 C16 11 4 12.5 3 19 C2.4 23 7 24.5 11 24.5 C7.8 26.5 9.2 29.5 13.8 28.8 C12.4 31 15.5 32.5 19.5 30.2 L26 25 Z"
                  fill={`url(#${uid}-wingPlumeGrad)`}
                  stroke="#3b1832"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
                <path d="M11 24.5 L18.5 22.2 M13.8 28.8 L20.5 25.5 M9 18.5 L17.5 19.2" stroke="#b9a8d6" strokeWidth="1.15" strokeLinecap="round" />
              </g>
              <g className="angel-wing-right">
                <path
                  d="M43 20 C52 11 64 12.5 65 19 C65.6 23 61 24.5 57 24.5 C60.2 26.5 58.8 29.5 54.2 28.8 C55.6 31 52.5 32.5 48.5 30.2 L42 25 Z"
                  fill={`url(#${uid}-wingPlumeGrad)`}
                  stroke="#3b1832"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
                <path d="M57 24.5 L49.5 22.2 M54.2 28.8 L47.5 25.5 M59 18.5 L50.5 19.2" stroke="#b9a8d6" strokeWidth="1.15" strokeLinecap="round" />
              </g>
              <path
                d="M34 38.5 C34 38.5 20.5 29.8 20.5 20.8 C20.5 16.2 24.0 13.2 28.1 13.2 C30.8 13.2 32.9 14.7 34 16.7 C35.1 14.7 37.2 13.2 39.9 13.2 C44.0 13.2 47.5 16.2 47.5 20.8 C47.5 29.8 34 38.5 34 38.5 Z"
                fill={`url(#${uid}-angelHeartGrad)`}
                stroke="#3b1832"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              <path d="M27 31.5 Q34 35.8 41 31.5" stroke="#fbcfe8" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
              <ellipse cx="26.8" cy="18.6" rx="2.7" ry="1.4" transform="rotate(-32 26.8 18.6)" fill="#ffffff" opacity="0.92" />
            </svg>
          </div>
        </>
      )}
    </div>
  );
}
