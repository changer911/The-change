import { useEffect, useRef } from 'react';

export function DoomEyeBeamStrike({ onComplete }: { onComplete?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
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
    const totalDuration = 2400;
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

    const cameraSparks = Array.from({ length: 55 }, () => {
      const angle = Math.random() * Math.PI * 2;
      return {
        angle,
        dist: 10 + Math.random() * 60,
        speed: 6 + Math.random() * 14,
        size: 1.5 + Math.random() * 3,
        isLeftEye: Math.random() > 0.5,
      };
    });

    const drawPlasmaArc = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      jitter: number,
      width: number,
      color: string,
      blur: number,
    ) => {
      const steps = 10;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const spread = Math.sin(t * Math.PI) * jitter * (0.4 + t * 1.4);
        const px = x1 + (x2 - x1) * t + (Math.random() - 0.5) * spread;
        const py = y1 + (y2 - y1) * t + (Math.random() - 0.5) * spread;
        ctx.lineTo(px, py);
      }
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.shadowColor = color;
      ctx.shadowBlur = blur;
      ctx.stroke();
      ctx.restore();
    };

    const drawLensFlare = (cx: number, cy: number, radius: number, intensity: number) => {
      if (radius <= 0 || intensity <= 0) return;
      const safeRadius = Math.max(1.5, radius);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, intensity));
      const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, safeRadius);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.22, '#e6ff99');
      grad.addColorStop(0.5, '#7BD84B');
      grad.addColorStop(1, 'rgba(48, 156, 72, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, safeRadius, 0, Math.PI * 2);
      ctx.fill();

      const flareW = safeRadius * 3.4;
      const streakGrad = ctx.createLinearGradient(cx - flareW, cy, cx + flareW, cy);
      streakGrad.addColorStop(0, 'rgba(156, 252, 51, 0)');
      streakGrad.addColorStop(0.5, 'rgba(225, 255, 190, 0.95)');
      streakGrad.addColorStop(1, 'rgba(156, 252, 51, 0)');
      ctx.fillStyle = streakGrad;
      ctx.fillRect(cx - flareW, cy - 2.2, flareW * 2, 4.4);
      ctx.restore();
    };

    const render = (now: number) => {
      const elapsed = Math.max(0, now - startTime);
      const progress = Math.max(0, Math.min(elapsed / totalDuration, 1));
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;

      ctx.clearRect(0, 0, w, h);

      const bustSize = Math.min(w * 0.88, h * 0.76, 460);
      const scaleFactor =
        progress < 0.14
          ? 0.86 + (progress / 0.14) * 0.14
          : progress < 0.76
          ? 1.0 + ((progress - 0.14) / 0.62) * 0.12
          : 1.12 - ((progress - 0.76) / 0.24) * 0.06;

      const renderedSize = bustSize * scaleFactor;
      const centerX = w * 0.5;
      const centerY = h * 0.45;
      const topLeftX = centerX - renderedSize * 0.5;
      const topLeftY = centerY - renderedSize * 0.5;

      const eyeLX = topLeftX + (96 / 240) * renderedSize;
      const eyeLY = topLeftY + (103 / 240) * renderedSize;
      const eyeRX = topLeftX + (144 / 240) * renderedSize;
      const eyeRY = topLeftY + (103 / 240) * renderedSize;

      const fadeOut = progress > 0.76 ? Math.max(0, 1 - (progress - 0.76) / 0.24) : 1;

      if (progress < 0.16) {
        const charge = progress / 0.16;
        drawLensFlare(eyeLX, eyeLY, 28 * charge, charge);
        drawLensFlare(eyeRX, eyeRY, 28 * charge, charge);
      }

      if (progress >= 0.12 && progress <= 0.82) {
        const rampIn = progress < 0.18 ? (progress - 0.12) / 0.06 : 1;
        const pulse = 0.86 + 0.14 * Math.sin(progress * Math.PI * 16);
        const beamAlpha = rampIn * pulse * fadeOut;

        const targetLX = w * 0.16 + Math.sin(progress * 18) * 14;
        const targetLY = h * 1.06;
        const targetRX = w * 0.84 - Math.sin(progress * 18) * 14;
        const targetRY = h * 1.06;

        ctx.save();
        ctx.globalAlpha = beamAlpha;

        const screenHitGrad = ctx.createRadialGradient(
          centerX,
          h * 0.85,
          w * 0.08,
          centerX,
          h * 0.65,
          Math.max(w, h) * 0.85,
        );
        screenHitGrad.addColorStop(0, 'rgba(156, 252, 51, 0.34)');
        screenHitGrad.addColorStop(0.45, 'rgba(48, 156, 72, 0.20)');
        screenHitGrad.addColorStop(1, 'rgba(10, 32, 16, 0.45)');
        ctx.fillStyle = screenHitGrad;
        ctx.fillRect(0, 0, w, h);

        const beams = [
          { sx: eyeLX, sy: eyeLY, tx: targetLX, ty: targetLY },
          { sx: eyeRX, sy: eyeRY, tx: targetRX, ty: targetRY },
        ];

        beams.forEach((b) => {
          const startHalfW = 5 * scaleFactor;
          const endHalfW = Math.max(w * 0.24, 150) * (0.9 + 0.1 * pulse);

          const outerGrad = ctx.createLinearGradient(b.sx, b.sy, b.tx, b.ty);
          outerGrad.addColorStop(0, 'rgba(156, 252, 51, 0.92)');
          outerGrad.addColorStop(0.35, 'rgba(72, 192, 120, 0.65)');
          outerGrad.addColorStop(0.8, 'rgba(48, 156, 72, 0.42)');
          outerGrad.addColorStop(1, 'rgba(123, 216, 75, 0.18)');

          ctx.fillStyle = outerGrad;
          ctx.beginPath();
          ctx.moveTo(b.sx - startHalfW * 1.8, b.sy);
          ctx.lineTo(b.sx + startHalfW * 1.8, b.sy);
          ctx.lineTo(b.tx + endHalfW * 1.45, b.ty);
          ctx.lineTo(b.tx - endHalfW * 1.45, b.ty);
          ctx.closePath();
          ctx.fill();

          const midGrad = ctx.createLinearGradient(b.sx, b.sy, b.tx, b.ty);
          midGrad.addColorStop(0, '#ffffff');
          midGrad.addColorStop(0.25, '#D0E44E');
          midGrad.addColorStop(0.7, 'rgba(156, 252, 51, 0.78)');
          midGrad.addColorStop(1, 'rgba(123, 216, 75, 0.35)');

          ctx.fillStyle = midGrad;
          ctx.beginPath();
          ctx.moveTo(b.sx - startHalfW, b.sy);
          ctx.lineTo(b.sx + startHalfW, b.sy);
          ctx.lineTo(b.tx + endHalfW * 0.85, b.ty);
          ctx.lineTo(b.tx - endHalfW * 0.85, b.ty);
          ctx.closePath();
          ctx.fill();

          const coreGrad = ctx.createLinearGradient(b.sx, b.sy, b.tx, b.ty);
          coreGrad.addColorStop(0, '#ffffff');
          coreGrad.addColorStop(0.45, '#f2ffd9');
          coreGrad.addColorStop(1, 'rgba(208, 228, 78, 0.55)');

          ctx.fillStyle = coreGrad;
          ctx.beginPath();
          ctx.moveTo(b.sx - startHalfW * 0.42, b.sy);
          ctx.lineTo(b.sx + startHalfW * 0.42, b.sy);
          ctx.lineTo(b.tx + endHalfW * 0.32, b.ty);
          ctx.lineTo(b.tx - endHalfW * 0.32, b.ty);
          ctx.closePath();
          ctx.fill();

          drawPlasmaArc(b.sx, b.sy, b.tx - endHalfW * 0.5, b.ty, 42, 3, '#9CFC33', 18);
          drawPlasmaArc(b.sx, b.sy, b.tx + endHalfW * 0.5, b.ty, 42, 2.2, '#ffffff', 12);

          const ringPhase = ((progress - 0.12) * 3.4) % 1;
          const impactY = h * 0.88;
          ctx.beginPath();
          ctx.ellipse(
            b.tx,
            impactY,
            40 + ringPhase * 190,
            24 + ringPhase * 110,
            0,
            0,
            Math.PI * 2,
          );
          ctx.strokeStyle = `rgba(208, 228, 78, ${(1 - ringPhase) * 0.7})`;
          ctx.lineWidth = 4 * (1 - ringPhase);
          ctx.shadowColor = '#9CFC33';
          ctx.shadowBlur = 20;
          ctx.stroke();
        });

        drawLensFlare(eyeLX, eyeLY, 46 * pulse, beamAlpha);
        drawLensFlare(eyeRX, eyeRY, 46 * pulse, beamAlpha);

        for (const sp of cameraSparks) {
          sp.dist += sp.speed;
          if (sp.dist > Math.max(w, h) * 0.75) {
            sp.dist = 12;
          }
          const ox = sp.isLeftEye ? eyeLX : eyeRX;
          const oy = sp.isLeftEye ? eyeLY : eyeRY;
          const px = ox + Math.cos(sp.angle) * sp.dist;
          const py = oy + Math.sin(sp.angle) * sp.dist;
          const tailX = ox + Math.cos(sp.angle) * Math.max(0, sp.dist - sp.speed * 2.4);
          const tailY = oy + Math.sin(sp.angle) * Math.max(0, sp.dist - sp.speed * 2.4);

          ctx.strokeStyle = sp.dist > 180 ? '#D0E44E' : '#ffffff';
          ctx.lineWidth = sp.size * (0.6 + sp.dist / 320);
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(px, py);
          ctx.stroke();
        }

        ctx.restore();
      }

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
    <div
      data-testid="doom-beam-overlay"
      className="fixed inset-0 z-50 pointer-events-none overflow-hidden flex items-center justify-center animate-doom-overlay-fade"
    >
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(16, 48, 24, 0.35) 0%, rgba(4, 12, 6, 0.84) 100%)',
        }}
      />

      <div
        className="relative pointer-events-none animate-doom-emerge"
        style={{
          width: 'min(88vw, 76vh, 460px)',
          height: 'min(88vw, 76vh, 460px)',
          marginTop: '-6vh',
        }}
      >
        <svg
          viewBox="0 0 240 240"
          className="w-full h-full overflow-visible drop-shadow-[0_28px_56px_rgba(0,0,0,0.98)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="doomHoodOuter" x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="#1e542c" />
              <stop offset="28%" stopColor="#12361b" />
              <stop offset="68%" stopColor="#091f0f" />
              <stop offset="100%" stopColor="#030c05" />
            </linearGradient>
            <radialGradient id="doomHoodInner" cx="50%" cy="44%" r="54%">
              <stop offset="0%" stopColor="#173d21" />
              <stop offset="48%" stopColor="#07140a" />
              <stop offset="100%" stopColor="#010402" />
            </radialGradient>
            <linearGradient id="doomMaskSteel" x1="12%" y1="5%" x2="88%" y2="95%">
              <stop offset="0%" stopColor="#dfe8e2" />
              <stop offset="22%" stopColor="#9aa8a0" />
              <stop offset="48%" stopColor="#6a7870" />
              <stop offset="76%" stopColor="#424f47" />
              <stop offset="100%" stopColor="#1e2621" />
            </linearGradient>
            <linearGradient id="doomMaskLeftPlane" x1="0%" y1="20%" x2="100%" y2="80%">
              <stop offset="0%" stopColor="#5b6961" />
              <stop offset="55%" stopColor="#3c4740" />
              <stop offset="100%" stopColor="#1c241f" />
            </linearGradient>
            <linearGradient id="doomMaskRightPlane" x1="0%" y1="15%" x2="100%" y2="85%">
              <stop offset="0%" stopColor="#cfdcd4" />
              <stop offset="50%" stopColor="#86968d" />
              <stop offset="100%" stopColor="#44524a" />
            </linearGradient>
            <linearGradient id="doomNoseRidge" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#59665f" />
              <stop offset="48%" stopColor="#eef7f1" />
              <stop offset="65%" stopColor="#9eb0a5" />
              <stop offset="100%" stopColor="#38453d" />
            </linearGradient>
            <linearGradient id="doomChinGuard" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#7c8c83" />
              <stop offset="45%" stopColor="#4f5e55" />
              <stop offset="100%" stopColor="#202923" />
            </linearGradient>
            <radialGradient id="eyeBounceLight" cx="50%" cy="43%" r="36%">
              <stop offset="0%" stopColor="#b8ff66" stopOpacity="0.62" />
              <stop offset="45%" stopColor="#48C078" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#309C48" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="latverianGold" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#fff099" />
              <stop offset="35%" stopColor="#d9b938" />
              <stop offset="75%" stopColor="#8c7111" />
              <stop offset="100%" stopColor="#3d3004" />
            </radialGradient>
            <filter id="forgedSteelTexture" x="-5%" y="-5%" width="110%" height="110%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.65 0.08"
                numOctaves={3}
                seed={7}
                result="noise"
              />
              <feColorMatrix
                type="matrix"
                values="0 0 0 0 0.75  0 0 0 0 0.82  0 0 0 0 0.78  0 0 0 0.11 0"
                in="noise"
                result="tintedGrain"
              />
              <feComposite in="tintedGrain" in2="SourceGraphic" operator="atop" />
            </filter>
            <filter id="doomEyeGlow" x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation="3.8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <path
            d="M 16 232 C 20 174, 48 148, 82 142 L 158 142 C 192 148, 220 174, 224 232 Z"
            fill="url(#doomHoodOuter)"
            stroke="#245932"
            strokeWidth="1.4"
          />
          <path
            d="M 44 162 C 36 184, 34 208, 36 232 M 62 152 C 55 180, 54 206, 58 232 M 196 162 C 204 184, 206 208, 204 232 M 178 152 C 185 180, 186 206, 182 232"
            fill="none"
            stroke="#040d06"
            strokeWidth="3.2"
            strokeLinecap="round"
            opacity="0.85"
          />
          <path
            d="M 76 148 L 120 202 L 164 148 L 178 232 L 62 232 Z"
            fill="#0d1c12"
            stroke="#1f4229"
            strokeWidth="1.4"
          />
          <polygon points="82,152 118,176 118,198 76,174" fill="#1a2920" stroke="#334d3c" strokeWidth="1" />
          <polygon points="158,152 122,176 122,198 164,174" fill="#23362a" stroke="#3f5e4a" strokeWidth="1" />
          <path
            d="M 80 166 Q 120 184 160 166"
            fill="none"
            stroke="url(#latverianGold)"
            strokeWidth="2.8"
            strokeDasharray="4.5 2"
            strokeLinecap="round"
          />
          <circle cx="70" cy="165" r="10.5" fill="url(#latverianGold)" stroke="#332703" strokeWidth="1.3" />
          <circle cx="70" cy="165" r="3.4" fill="#5e4b08" stroke="#f5dc78" strokeWidth="0.8" />
          <circle cx="170" cy="165" r="10.5" fill="url(#latverianGold)" stroke="#332703" strokeWidth="1.3" />
          <circle cx="170" cy="165" r="3.4" fill="#5e4b08" stroke="#f5dc78" strokeWidth="0.8" />

          <path
            d="M 120 19 C 72 21, 49 64, 51 128 C 52 152, 65 166, 82 170 L 158 170 C 175 166, 188 152, 189 128 C 191 64, 168 21, 120 19 Z"
            fill="url(#doomHoodOuter)"
            stroke="#3c7347"
            strokeWidth="1.6"
          />
          <path
            d="M 120 34 C 83 36, 67 72, 69 124 C 70 144, 82 156, 97 160 L 143 160 C 158 156, 170 144, 171 124 C 173 72, 157 36, 120 34 Z"
            fill="url(#doomHoodInner)"
            stroke="#020503"
            strokeWidth="2.5"
          />
          <path
            d="M 73 118 C 71 74, 86 40, 120 37 C 154 40, 169 74, 167 118"
            fill="none"
            stroke="#7BD84B"
            strokeWidth="1.5"
            opacity="0.45"
          />
          <path
            d="M 85 138 L 120 162 L 155 138 L 150 158 L 90 158 Z"
            fill="#141c17"
            stroke="#2a3830"
            strokeWidth="1.2"
          />

          <g filter="url(#forgedSteelTexture)">
            <path
              d="M 84 74 L 103 66 L 120 64 L 137 66 L 156 74 L 158 112 L 151 132 L 139 149 L 120 158 L 101 149 L 89 132 L 82 112 Z"
              fill="url(#doomMaskSteel)"
              stroke="#101a14"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <polygon
              points="84,74 120,64 120,158 101,149 89,132 82,112"
              fill="url(#doomMaskLeftPlane)"
              opacity="0.65"
            />
            <polygon
              points="156,74 120,64 120,158 139,149 151,132 158,112"
              fill="url(#doomMaskRightPlane)"
              opacity="0.55"
            />
            <rect x="81" y="92" width="5" height="16" rx="1" fill="#3a453f" stroke="#141c17" strokeWidth="1" />
            <rect x="154" y="92" width="5" height="16" rx="1" fill="#5e6e65" stroke="#141c17" strokeWidth="1" />
            <path
              d="M 85 114 L 103 123 L 99 147 M 155 114 L 137 123 L 141 147"
              fill="none"
              stroke="#1b241e"
              strokeWidth="1.6"
            />
            <polygon points="114,88 120,86 120,124 110,120" fill="#46544c" />
            <polygon points="126,88 120,86 120,124 130,120" fill="#b5c4bb" />
            <path
              d="M 120 65 L 120 123"
              stroke="url(#doomNoseRidge)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <polygon
              points="112,120 120,125 128,120 120,117"
              fill="#8a9990"
              stroke="#243029"
              strokeWidth="0.9"
            />
            <ellipse cx="114.5" cy="122.5" rx="2.3" ry="1.2" fill="#0d1410" />
            <ellipse cx="125.5" cy="122.5" rx="2.3" ry="1.2" fill="#0d1410" />
            <polygon
              points="85,87 118,98 118,84 91,75"
              fill="#5d6b63"
              stroke="#18211c"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <polygon
              points="155,87 122,98 122,84 149,75"
              fill="#92a399"
              stroke="#18211c"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <line x1="120" y1="82" x2="120" y2="97" stroke="#141c17" strokeWidth="2" />

            {[
              { x: 92, y: 81 },
              { x: 102, y: 84 },
              { x: 112, y: 87 },
              { x: 128, y: 87 },
              { x: 138, y: 84 },
              { x: 148, y: 81 },
              { x: 93, y: 136 },
              { x: 147, y: 136 },
            ].map((rv, idx) => (
              <g key={idx}>
                <circle cx={rv.x} cy={rv.y} r="1.9" fill="#18211c" />
                <circle cx={rv.x - 0.3} cy={rv.y - 0.3} r="1.2" fill="#cfdcd4" />
              </g>
            ))}

            <polygon points="87,96 115,103 111,111 89,108" fill="#050a07" stroke="#243029" strokeWidth="1.4" />
            <polygon points="153,96 125,103 129,111 151,108" fill="#050a07" stroke="#243029" strokeWidth="1.4" />
            <polygon points="102,128 138,128 135,145 105,145" fill="#0c120e" stroke="#222e27" strokeWidth="1.6" />
            <line x1="103" y1="136.5" x2="137" y2="136.5" stroke="#5c6b62" strokeWidth="1.4" />
            {[107, 112, 117, 123, 128, 133].map((vx) => (
              <g key={vx}>
                <line x1={vx} y1="129" x2={vx} y2="144" stroke="#6f8076" strokeWidth="2.1" />
                <line x1={vx + 0.7} y1="129" x2={vx + 0.7} y2="144" stroke="#18211c" strokeWidth="0.9" />
              </g>
            ))}
            <polygon
              points="104,145 136,145 132,153 120,158 108,153"
              fill="url(#doomChinGuard)"
              stroke="#141c17"
              strokeWidth="1.4"
            />
            <path
              d="M 84 74 L 120 64 L 156 74 L 158 112 L 139 149 L 120 158 L 101 149 L 82 112 Z"
              fill="url(#eyeBounceLight)"
            />
          </g>

          <g filter="url(#doomEyeGlow)" className="animate-doom-eyes">
            <polygon
              points="90,99 112,104 109,108.5 91.5,105.5"
              fill="#f4ffe6"
              stroke="#9CFC33"
              strokeWidth="1.3"
            />
            <polygon
              points="150,99 128,104 131,108.5 148.5,105.5"
              fill="#f4ffe6"
              stroke="#9CFC33"
              strokeWidth="1.3"
            />
          </g>
        </svg>
      </div>

      <canvas
        ref={canvasRef}
        style={{ width: '100vw', height: '100vh' }}
        className="fixed inset-0 w-screen h-screen pointer-events-none z-10"
      />
    </div>
  );
}
