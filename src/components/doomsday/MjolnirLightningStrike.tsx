import { useEffect, useRef } from 'react';

interface BoltPoint {
  x: number;
  y: number;
}

interface LightningNode {
  pts: BoltPoint[];
  width: number;
  branches: LightningNode[];
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  decay: number;
  color: string;
}

export function MjolnirLightningStrike({ onComplete }: { onComplete?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const impactAnchorRef = useRef<SVGCircleElement | null>(null);
  const leftCapAnchorRef = useRef<SVGCircleElement | null>(null);
  const rightCapAnchorRef = useRef<SVGCircleElement | null>(null);
  const runeAnchorRef = useRef<SVGCircleElement | null>(null);
  const pommelAnchorRef = useRef<SVGCircleElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let animId = 0;
    let completed = false;
    const startTime = performance.now();
    const totalDuration = 2300;
    const finish = () => {
      if (completed) return;
      completed = true;
      onCompleteRef.current?.();
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const sparks: Spark[] = [];
    let activeStrike: {
      createdAt: number;
      holdMs: number;
      skyX: number;
      targetX: number;
      targetY: number;
      primary: LightningNode;
      secondary: LightningNode | null;
    } | null = null;
    let afterglowStrike: {
      primary: LightningNode;
      secondary: LightningNode | null;
      skyX: number;
      targetX: number;
      targetY: number;
      fadedAt: number;
    } | null = null;

    const createBoltPath = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      displace: number,
      minSegment = 7,
    ): BoltPoint[] => {
      const dist = Math.hypot(x2 - x1, y2 - y1);
      if (dist < minSegment) {
        return [
          { x: x1, y: y1 },
          { x: x2, y: y2 },
        ];
      }
      const midX = (x1 + x2) * 0.5 + (Math.random() - 0.5) * displace;
      const midY = (y1 + y2) * 0.5 + (Math.random() - 0.42) * displace * 0.78;
      const left = createBoltPath(x1, y1, midX, midY, displace * 0.52, minSegment);
      const right = createBoltPath(midX, midY, x2, y2, displace * 0.52, minSegment);
      return [...left.slice(0, -1), ...right];
    };

    const buildLightningTree = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      baseWidth: number,
      initialDisplace: number,
      depth = 2,
    ): LightningNode => {
      const trunk = createBoltPath(x1, y1, x2, y2, initialDisplace, depth === 2 ? 7 : 6);
      const branches: LightningNode[] = [];

      if (depth > 0 && trunk.length > 6) {
        const mainAngle = Math.atan2(y2 - y1, x2 - x1);
        const branchCount = depth === 2 ? 4 + Math.floor(Math.random() * 3) : 2;

        for (let b = 0; b < branchCount; b++) {
          const t = 0.14 + ((b + Math.random() * 0.65) / branchCount) * 0.74;
          const idx = Math.min(trunk.length - 2, Math.max(1, Math.floor(t * trunk.length)));
          const origin = trunk[idx];

          const side = b % 2 === 0 ? 1 : -1;
          const forkAngle = mainAngle + side * (0.28 + Math.random() * 0.48);
          const remainingDist = Math.hypot(x2 - origin.x, y2 - origin.y);
          const forkLen = Math.max(28, remainingDist * (0.34 + Math.random() * 0.34));

          const endX = origin.x + Math.cos(forkAngle) * forkLen;
          const endY = origin.y + Math.sin(forkAngle) * forkLen;

          branches.push(
            buildLightningTree(
              origin.x,
              origin.y,
              endX,
              endY,
              baseWidth * 0.48,
              initialDisplace * 0.44,
              depth - 1,
            ),
          );
        }
      }

      return { pts: trunk, width: baseWidth, branches };
    };

    const drawTaperedChannel = (
      pts: BoltPoint[],
      baseWidth: number,
      alpha: number,
      taperTip = false,
    ) => {
      if (pts.length < 2 || alpha <= 0.01) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.globalAlpha = Math.min(1, alpha * 0.32);
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = baseWidth * 5.2;
      ctx.shadowColor = '#0284c7';
      ctx.shadowBlur = 32;
      ctx.stroke();

      ctx.globalAlpha = Math.min(1, alpha * 0.72);
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = baseWidth * 2.1;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 16;
      ctx.stroke();

      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 8;
      if (!taperTip) {
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = baseWidth;
        ctx.stroke();
      } else {
        const segs = pts.length - 1;
        for (let i = 0; i < segs; i++) {
          const ratio = 1 - i / segs;
          ctx.globalAlpha = Math.min(1, alpha * (0.2 + 0.8 * ratio));
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = Math.max(0.45, baseWidth * (0.25 + 0.75 * ratio));
          ctx.stroke();
        }
      }

      ctx.restore();
    };

    const drawLightningTree = (node: LightningNode, alpha: number, isSubBranch = false) => {
      if (!node || alpha <= 0.01) return;
      drawTaperedChannel(node.pts, node.width, alpha, isSubBranch);
      for (const child of node.branches) {
        drawLightningTree(child, alpha * 0.86, true);
      }
    };

    const getAnchorPos = (
      el: SVGCircleElement | null,
      canvasRect: DOMRect,
      fallbackX: number,
      fallbackY: number,
    ): BoltPoint => {
      if (!el) return { x: fallbackX, y: fallbackY };
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0 && r.left === 0 && r.top === 0) {
        return { x: fallbackX, y: fallbackY };
      }
      return {
        x: r.left + r.width * 0.5 - canvasRect.left,
        y: r.top + r.height * 0.5 - canvasRect.top,
      };
    };

    const retargetPoints = (pts: BoltPoint[], dx: number, dy: number): BoltPoint[] => {
      if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) return pts;
      const denom = Math.max(1, pts.length - 1);
      return pts.map((p, i) => {
        const t = i / denom;
        const ease = t * t;
        return { x: p.x + dx * ease, y: p.y + dy * ease };
      });
    };

    const drawRetargetedTree = (
      node: LightningNode,
      alpha: number,
      dx: number,
      dy: number,
      isSubBranch = false,
    ) => {
      if (!node || alpha <= 0.01) return;
      const pts = isSubBranch ? node.pts.map((p) => ({ x: p.x + dx * 0.5, y: p.y + dy * 0.5 })) : retargetPoints(node.pts, dx, dy);
      drawTaperedChannel(pts, node.width, alpha, isSubBranch);
      for (const child of node.branches) {
        drawRetargetedTree(child, alpha * 0.86, dx, dy, true);
      }
    };

    const render = (now: number) => {
      const elapsed = Math.max(0, now - startTime);
      const progress = Math.max(0, Math.min(elapsed / totalDuration, 1));
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;

      ctx.clearRect(0, 0, w, h);

      const hammerSize = w < 640 ? 290 : 380;
      const fallbackImpactX = w * 0.56 - hammerSize * 0.04;
      const fallbackImpactY = h * 0.46 - hammerSize * 0.16;

      const impactPt = getAnchorPos(impactAnchorRef.current, rect, fallbackImpactX, fallbackImpactY);
      const impactX = impactPt.x;
      const impactY = impactPt.y;
      const leftCapPt = getAnchorPos(leftCapAnchorRef.current, rect, impactX - hammerSize * 0.26, impactY + hammerSize * 0.15);
      const rightCapPt = getAnchorPos(rightCapAnchorRef.current, rect, impactX + hammerSize * 0.26, impactY + hammerSize * 0.06);
      const runePt = getAnchorPos(runeAnchorRef.current, rect, impactX + hammerSize * 0.04, impactY + hammerSize * 0.12);
      const pommelPt = getAnchorPos(pommelAnchorRef.current, rect, impactX + hammerSize * 0.18, impactY + hammerSize * 0.42);

      const fadeOut = progress > 0.72 ? Math.max(0, 1 - (progress - 0.72) / 0.28) : 1;

      if (progress >= 0.05 && progress <= 0.85) {
        if (!activeStrike || now - activeStrike.createdAt > activeStrike.holdMs) {
          if (activeStrike) {
            afterglowStrike = {
              primary: activeStrike.primary,
              secondary: activeStrike.secondary,
              skyX: activeStrike.skyX,
              targetX: activeStrike.targetX,
              targetY: activeStrike.targetY,
              fadedAt: now,
            };
          }
          const skyStartX = impactX + (Math.random() - 0.5) * 120;
          const hasSecondary = Math.random() > 0.3;
          const secondStartX =
            impactX + (Math.random() > 0.5 ? 160 : -160) + (Math.random() - 0.5) * 45;

          activeStrike = {
            createdAt: now,
            holdMs: 52 + Math.random() * 34,
            skyX: skyStartX,
            targetX: impactX,
            targetY: impactY,
            primary: buildLightningTree(skyStartX, -15, impactX, impactY, 4.6, 102, 2),
            secondary: hasSecondary
              ? buildLightningTree(secondStartX, -15, impactX, impactY, 2.4, 82, 1)
              : null,
          };
        }

        const strokeAge = (now - activeStrike.createdAt) / activeStrike.holdMs;
        const returnStrokePulse =
          strokeAge < 0.28 ? 1.0 : 0.65 + 0.28 * Math.sin(strokeAge * Math.PI * 3);
        const intensity = returnStrokePulse * fadeOut;

        const cloudGlow = ctx.createRadialGradient(
          activeStrike.skyX,
          0,
          8,
          activeStrike.skyX,
          20,
          Math.max(220, w * 0.38),
        );
        cloudGlow.addColorStop(0, `rgba(224, 242, 254, ${0.46 * intensity})`);
        cloudGlow.addColorStop(0.32, `rgba(56, 189, 248, ${0.22 * intensity})`);
        cloudGlow.addColorStop(1, 'rgba(2, 12, 24, 0)');
        ctx.fillStyle = cloudGlow;
        ctx.fillRect(0, 0, w, h * 0.55);

        const flashGrad = ctx.createRadialGradient(
          impactX,
          impactY,
          8,
          impactX,
          impactY,
          Math.max(240, Math.max(w, h) * 0.48),
        );
        flashGrad.addColorStop(0, `rgba(240, 249, 255, ${0.32 * intensity})`);
        flashGrad.addColorStop(0.3, `rgba(56, 189, 248, ${0.14 * intensity})`);
        flashGrad.addColorStop(1, 'rgba(2, 12, 24, 0)');
        ctx.fillStyle = flashGrad;
        ctx.fillRect(0, 0, w, h);

        if (afterglowStrike) {
          const glowAge = (now - afterglowStrike.fadedAt) / 110;
          if (glowAge < 1) {
            const afterAlpha = (1 - glowAge) * 0.34 * fadeOut;
            const adx = impactX - afterglowStrike.targetX;
            const ady = impactY - afterglowStrike.targetY;
            drawRetargetedTree(afterglowStrike.primary, afterAlpha, adx, ady, false);
            if (afterglowStrike.secondary) {
              drawRetargetedTree(afterglowStrike.secondary, afterAlpha * 0.7, adx, ady, false);
            }
          }
        }

        const dx = impactX - activeStrike.targetX;
        const dy = impactY - activeStrike.targetY;
        drawRetargetedTree(activeStrike.primary, intensity, dx, dy, false);
        if (activeStrike.secondary) {
          drawRetargetedTree(activeStrike.secondary, intensity * 0.8, dx, dy, false);
        }

        // Direct contact plasma flare anchored onto Mjolnir's crown bevel
        const flareRadius = Math.max(14, 58 * intensity);
        const contactGrad = ctx.createRadialGradient(impactX, impactY, 1, impactX, impactY, flareRadius);
        contactGrad.addColorStop(0, '#ffffff');
        contactGrad.addColorStop(0.24, '#e0f2fe');
        contactGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.7)');
        contactGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.save();
        ctx.globalAlpha = intensity;
        ctx.fillStyle = contactGrad;
        ctx.beginPath();
        ctx.arc(impactX, impactY, flareRadius, 0, Math.PI * 2);
        ctx.fill();

        const streakHalfW = flareRadius * 2.4;
        const streakGrad = ctx.createLinearGradient(
          impactX - streakHalfW,
          impactY,
          impactX + streakHalfW,
          impactY,
        );
        streakGrad.addColorStop(0, 'rgba(125, 211, 252, 0)');
        streakGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
        streakGrad.addColorStop(1, 'rgba(125, 211, 252, 0)');
        ctx.fillStyle = streakGrad;
        ctx.fillRect(impactX - streakHalfW, impactY - 1.8, streakHalfW * 2, 3.6);
        ctx.restore();

        // Conductive lightning arcs physically hugging Mjolnir's head, Norse rune, and hilt
        const surfaceRoutes: [BoltPoint, BoltPoint][] = [
          [impactPt, leftCapPt],
          [impactPt, rightCapPt],
          [impactPt, runePt],
          [runePt, pommelPt],
        ];
        surfaceRoutes.forEach(([fromPt, toPt], routeIdx) => {
          if (routeIdx === 3 && Math.random() > 0.55) return;
          const arcPts = createBoltPath(fromPt.x, fromPt.y, toPt.x, toPt.y, 14, 5);
          drawTaperedChannel(arcPts, routeIdx === 2 ? 1.7 : 1.3, intensity * 0.92, true);
        });

        const ringPhase = ((progress - 0.05) * 3.2) % 1;
        ctx.save();
        ctx.beginPath();
        ctx.arc(impactX, impactY, 16 + ringPhase * 180, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(186, 230, 253, ${(1 - ringPhase) * 0.65 * fadeOut})`;
        ctx.lineWidth = 3 * (1 - ringPhase);
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 14;
        ctx.stroke();
        ctx.restore();

        if (Math.random() < 0.92) {
          for (let s = 0; s < 4; s++) {
            const ang = -Math.PI * 0.92 + Math.random() * Math.PI * 0.84;
            const spd = 3.5 + Math.random() * 8.5;
            sparks.push({
              x: impactX + (Math.random() - 0.5) * 16,
              y: impactY + (Math.random() - 0.5) * 10,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 1.2,
              size: 1.4 + Math.random() * 1.8,
              life: 1,
              decay: 0.035 + Math.random() * 0.025,
              color: Math.random() > 0.3 ? '#bae6fd' : '#ffffff',
            });
          }
        }
      }

      ctx.save();
      ctx.lineCap = 'round';
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        const prevX = sp.x;
        const prevY = sp.y;
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.24;
        sp.vx *= 0.985;
        sp.life -= sp.decay;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = sp.life * fadeOut;
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = sp.size * sp.life;
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(sp.x, sp.y);
        ctx.stroke();
      }
      ctx.restore();

      if (progress < 1) {
        animId = requestAnimationFrame(render);
      } else {
        finish();
      }
    };

    animId = requestAnimationFrame(render);
    const safetyTimer = window.setTimeout(finish, totalDuration + 150);
    return () => {
      cancelAnimationFrame(animId);
      window.clearTimeout(safetyTimer);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div data-testid="mjolnir-overlay" className="fixed inset-0 z-50 pointer-events-none overflow-hidden">
      <div
        className="fixed z-10 pointer-events-none"
        style={{
          left: '56%',
          top: '46%',
          transform: 'translate(-50%, -50%)',
        }}
      >
        <div className="animate-mjolnir-strike">
          <svg
            width="380"
            height="380"
            viewBox="0 0 240 240"
            className="w-[290px] h-[290px] sm:w-[380px] sm:h-[380px] overflow-visible drop-shadow-[0_26px_48px_rgba(0,0,0,0.95)]"
            aria-hidden="true"
          >
          <defs>
            <linearGradient id="uruTopBevel" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#eef6fc" />
              <stop offset="30%" stopColor="#b2c2cf" />
              <stop offset="72%" stopColor="#758491" />
              <stop offset="100%" stopColor="#46515c" />
            </linearGradient>
            <linearGradient id="uruFrontFace" x1="8%" y1="0%" x2="92%" y2="100%">
              <stop offset="0%" stopColor="#9aa8b5" />
              <stop offset="28%" stopColor="#717f8c" />
              <stop offset="62%" stopColor="#4e5963" />
              <stop offset="88%" stopColor="#353d45" />
              <stop offset="100%" stopColor="#23292e" />
            </linearGradient>
            <linearGradient id="uruBottomBevel" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#252c33" />
              <stop offset="50%" stopColor="#3d4752" />
              <stop offset="100%" stopColor="#1b2026" />
            </linearGradient>
            <linearGradient id="uruLeftCap" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#657380" />
              <stop offset="55%" stopColor="#3c464f" />
              <stop offset="100%" stopColor="#1e2429" />
            </linearGradient>
            <linearGradient id="uruRightCap" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#d7e4ed" />
              <stop offset="45%" stopColor="#8fa0ad" />
              <stop offset="100%" stopColor="#465159" />
            </linearGradient>
            <radialGradient id="uruLightningBounce" cx="50%" cy="15%" r="68%">
              <stop offset="0%" stopColor="#e0f7ff" stopOpacity="0.82" />
              <stop offset="35%" stopColor="#38bdf8" stopOpacity="0.42" />
              <stop offset="70%" stopColor="#0284c7" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="asgardSilver" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#465159" />
              <stop offset="28%" stopColor="#dce7f0" />
              <stop offset="52%" stopColor="#8b9aa6" />
              <stop offset="78%" stopColor="#eef6fc" />
              <stop offset="100%" stopColor="#333c42" />
            </linearGradient>
            <linearGradient id="leatherWrapGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#261409" />
              <stop offset="28%" stopColor="#6b3d1e" />
              <stop offset="52%" stopColor="#854d27" />
              <stop offset="78%" stopColor="#4a2812" />
              <stop offset="100%" stopColor="#1c0e06" />
            </linearGradient>
            <filter id="uruForgedGrain" x="-5%" y="-5%" width="110%" height="110%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.55 0.35"
                numOctaves={4}
                seed={14}
                result="noise"
              />
              <feColorMatrix
                type="matrix"
                values="0 0 0 0 0.72  0 0 0 0 0.80  0 0 0 0 0.88  0 0 0 0.16 0"
                in="noise"
                result="grain"
              />
              <feComposite in="grain" in2="SourceGraphic" operator="atop" />
            </filter>
            <filter id="runeLightningGlow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <g transform="translate(120, 106) rotate(-22)">
            <path
              d="M -3 94 C -24 114, -14 134, 0 134 C 14 134, 24 114, 3 94"
              fill="none"
              stroke="#1f1007"
              strokeWidth="7.5"
              strokeLinecap="round"
            />
            <path
              d="M -3 94 C -24 114, -14 134, 0 134 C 14 134, 24 114, 3 94"
              fill="none"
              stroke="#63381b"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M -3 94 C -24 114, -14 134, 0 134 C 14 134, 24 114, 3 94"
              fill="none"
              stroke="#a8693b"
              strokeWidth="1.2"
              strokeDasharray="3 2.5"
              strokeLinecap="round"
              opacity="0.85"
            />
            <rect
              x="-5.5"
              y="95"
              width="11"
              height="6"
              rx="1.5"
              fill="#4a2812"
              stroke="#1a0d05"
              strokeWidth="1.2"
            />

            <rect
              x="-8"
              y="26"
              width="16"
              height="62"
              rx="2"
              fill="url(#leatherWrapGrad)"
              stroke="#170b04"
              strokeWidth="1.6"
            />
            {[29, 36.5, 44, 51.5, 59, 66.5, 74, 81.5].map((wy, idx) => (
              <g key={wy}>
                <polygon
                  points={`-8.6,${wy} 8.6,${wy + 2.4} 8.6,${wy + 8.8} -8.6,${wy + 6.4}`}
                  fill="url(#leatherWrapGrad)"
                  stroke="#170b04"
                  strokeWidth="1.2"
                />
                <line
                  x1="-7.5"
                  y1={wy + 0.8}
                  x2="7.5"
                  y2={wy + 3.1}
                  stroke="#9c6137"
                  strokeWidth="0.9"
                  opacity={idx % 2 === 0 ? '0.65' : '0.45'}
                />
                <line
                  x1="-2.5"
                  y1={wy + 2.4}
                  x2="-2.5"
                  y2={wy + 5.6}
                  stroke="#b87c4f"
                  strokeWidth="0.7"
                  opacity="0.55"
                />
                <line
                  x1="3"
                  y1={wy + 3.2}
                  x2="3"
                  y2={wy + 6.4}
                  stroke="#b87c4f"
                  strokeWidth="0.7"
                  opacity="0.55"
                />
              </g>
            ))}

            <polygon
              points="-11,23 11,23 9.5,29 -9.5,29"
              fill="url(#asgardSilver)"
              stroke="#1a2026"
              strokeWidth="1.3"
            />
            <line x1="-10" y1="26" x2="10" y2="26" stroke="#283138" strokeWidth="1" />
            <polygon
              points="-9.5,87 9.5,87 12,92 -12,92"
              fill="url(#asgardSilver)"
              stroke="#1a2026"
              strokeWidth="1.3"
            />
            <polygon
              points="-12,92 12,92 8,97 -8,97"
              fill="#5d6a75"
              stroke="#1a2026"
              strokeWidth="1.3"
            />
            <line
              x1="-10.5"
              y1="92"
              x2="10.5"
              y2="92"
              stroke="#eef6fc"
              strokeWidth="0.9"
              opacity="0.7"
            />

            <g filter="url(#uruForgedGrain)">
              <polygon
                points="-13,-31 13,-31 16,-27 -16,-27"
                fill="url(#asgardSilver)"
                stroke="#181e24"
                strokeWidth="1.4"
              />
              <ellipse
                cx="0"
                cy="-31"
                rx="11"
                ry="2.5"
                fill="#e0f2fe"
                stroke="#1e293b"
                strokeWidth="1.1"
              />
              <polygon
                points="-50,-27 50,-27 60,-18 -60,-18"
                fill="url(#uruTopBevel)"
                stroke="#181e24"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <rect
                x="-60"
                y="-18"
                width="120"
                height="41"
                fill="url(#uruFrontFace)"
                stroke="#181e24"
                strokeWidth="1.7"
              />
              <polygon
                points="-60,23 60,23 50,31 -50,31"
                fill="url(#uruBottomBevel)"
                stroke="#181e24"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <polygon
                points="-60,-18 -69,-11 -69,16 -60,23"
                fill="url(#uruLeftCap)"
                stroke="#181e24"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <polygon
                points="-69,-11 -72,-8 -72,13 -69,16"
                fill="#262e36"
                stroke="#14191f"
                strokeWidth="1.2"
              />
              <polygon
                points="60,-18 69,-11 69,16 60,23"
                fill="url(#uruRightCap)"
                stroke="#181e24"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <polygon
                points="69,-11 72,-8 72,13 69,16"
                fill="#768694"
                stroke="#14191f"
                strokeWidth="1.2"
              />
              <polyline
                points="-69,-11 -60,-18 -50,-27 50,-27 60,-18 69,-11"
                fill="none"
                stroke="#f0f9ff"
                strokeWidth="1.3"
                opacity="0.85"
              />
              <line x1="-60" y1="-18" x2="60" y2="-18" stroke="#e0f2fe" strokeWidth="1.2" opacity="0.75" />
              <line x1="-60" y1="-18" x2="-60" y2="23" stroke="#cbd5e1" strokeWidth="1" opacity="0.55" />
              <g stroke="#1c2329" strokeWidth="1.1" strokeLinecap="round" opacity="0.65">
                <path d="M -46 -11 L -40 -7" />
                <path d="M 38 14 L 45 10" />
                <path d="M -32 16 L -28 19" />
                <path d="M 44 -12 L 49 -14" />
              </g>
              <rect
                x="-53"
                y="-13"
                width="106"
                height="31"
                rx="1"
                fill="none"
                stroke="#1e262e"
                strokeWidth="1.6"
              />
              <rect
                x="-51.5"
                y="-11.5"
                width="103"
                height="28"
                rx="0.5"
                fill="none"
                stroke="rgba(224, 242, 254, 0.45)"
                strokeWidth="0.85"
              />
              <path
                d="M -49 -9.5 Q -44 -12 -39 -9.5 T -29 -9.5 T -19 -9.5 T -9 -9.5 T 1 -9.5 T 11 -9.5 T 21 -9.5 T 31 -9.5 T 41 -9.5 T 49 -9.5"
                fill="none"
                stroke="rgba(203, 225, 242, 0.42)"
                strokeWidth="0.95"
              />
              <path
                d="M -49 14.5 Q -44 12 -39 14.5 T -29 14.5 T -19 14.5 T -9 14.5 T 1 14.5 T 11 14.5 T 21 14.5 T 31 14.5 T 41 14.5 T 49 14.5"
                fill="none"
                stroke="rgba(203, 225, 242, 0.42)"
                strokeWidth="0.95"
              />
              <polygon
                points="-50,-27 50,-27 60,-18 60,23 -60,23 -60,-18"
                fill="url(#uruLightningBounce)"
              />
            </g>

            <g
              stroke="#12181f"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            >
              <circle cx="0" cy="2.5" r="9.5" />
              <path d="M 0 -7.5 L 8.5 7.5 L -8.5 7.5 Z" />
              <path d="M -6.5 -2.5 L 6.5 -2.5 L 0 9 Z" />
            </g>
            <g
              filter="url(#runeLightningGlow)"
              className="animate-mjolnir-runes"
              stroke="#e0f7ff"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            >
              <circle cx="0" cy="2.5" r="9.5" stroke="#7dd3fc" />
              <path d="M 0 -7.5 L 8.5 7.5 L -8.5 7.5 Z" />
              <path d="M -6.5 -2.5 L 6.5 -2.5 L 0 9 Z" stroke="#bae6fd" />
            </g>

            {/* Invisible anchor targets tracked every frame so lightning stays locked onto Mjolnir */}
            <circle ref={impactAnchorRef} cx="0" cy="-28" r="2" fill="none" stroke="none" />
            <circle ref={leftCapAnchorRef} cx="-68" cy="2" r="2" fill="none" stroke="none" />
            <circle ref={rightCapAnchorRef} cx="68" cy="2" r="2" fill="none" stroke="none" />
            <circle ref={runeAnchorRef} cx="0" cy="2.5" r="2" fill="none" stroke="none" />
            <circle ref={pommelAnchorRef} cx="0" cy="92" r="2" fill="none" stroke="none" />
          </g>
          </svg>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        style={{ width: '100vw', height: '100vh' }}
        className="fixed inset-0 z-20 w-screen h-screen pointer-events-none"
      />
    </div>
  );
}
