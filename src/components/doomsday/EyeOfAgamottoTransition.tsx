import { useEffect, useRef } from 'react';

interface EyeOfAgamottoTransitionProps {
  roomName: string;
  onComplete?: () => void;
}

export function EyeOfAgamottoTransition({ roomName, onComplete }: EyeOfAgamottoTransitionProps) {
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
    const totalDuration = 2500;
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

    const motes = Array.from({ length: 56 }, () => ({
      angle: Math.random() * Math.PI * 2,
      radius: 24 + Math.random() * 190,
      speed: (0.008 + Math.random() * 0.016) * (Math.random() > 0.5 ? 1 : -1),
      radialDrift: 0.15 + Math.random() * 0.45,
      size: 1.1 + Math.random() * 2.2,
      phase: Math.random() * Math.PI * 2,
      isGold: Math.random() > 0.65,
    }));

    const drawEldritchMandala = (
      cx: number,
      cy: number,
      maxR: number,
      openAmount: number,
      timeSec: number,
      alpha: number,
    ) => {
      if (openAmount <= 0.02 || alpha <= 0.01) return;
      const r = maxR * (0.45 + 0.55 * openAmount);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalAlpha = alpha * openAmount;
      ctx.strokeStyle = '#7BD84B';
      ctx.shadowColor = '#309C48';
      ctx.shadowBlur = 16;

      ctx.save();
      ctx.rotate(timeSec * 0.45);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      ctx.stroke();

      const ticks = 24;
      for (let i = 0; i < ticks; i++) {
        const a = (i / ticks) * Math.PI * 2;
        const innerTick = i % 3 === 0 ? r * 0.86 : r * 0.92;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * innerTick, Math.sin(a) * innerTick);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.stroke();
      }
      ctx.restore();

      const sqHalf = r * 0.64;
      for (let s = 0; s < 2; s++) {
        ctx.save();
        ctx.rotate((s === 0 ? 1 : -1) * timeSec * 0.65 + (s * Math.PI) / 4);
        ctx.strokeStyle = s === 0 ? '#b8ff66' : '#5ce082';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-sqHalf, -sqHalf, sqHalf * 2, sqHalf * 2);

        const corners: [number, number][] = [
          [-sqHalf, -sqHalf],
          [sqHalf, -sqHalf],
          [sqHalf, sqHalf],
          [-sqHalf, sqHalf],
        ];
        ctx.fillStyle = '#e8ffd1';
        corners.forEach(([kx, ky]) => {
          ctx.beginPath();
          ctx.arc(kx, ky, 2.3, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
      }

      ctx.save();
      ctx.rotate(-timeSec * 1.1);
      ctx.strokeStyle = '#d9ffba';
      ctx.lineWidth = 2;
      for (let arc = 0; arc < 4; arc++) {
        const startA = (arc * Math.PI) / 2 + 0.18;
        const endA = startA + Math.PI / 3;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, startA, endA);
        ctx.stroke();
      }
      ctx.restore();

      ctx.restore();
    };

    const render = (now: number) => {
      const elapsed = Math.max(0, now - startTime);
      const progress = Math.max(0, Math.min(elapsed / totalDuration, 1));
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const cx = w * 0.5;
      const cy = h * 0.48;

      ctx.clearRect(0, 0, w, h);

      const fadeIn = progress < 0.12 ? progress / 0.12 : 1;
      const fadeOut = progress > 0.8 ? Math.max(0, 1 - (progress - 0.8) / 0.2) : 1;
      const masterAlpha = fadeIn * fadeOut;

      let openAmount = 0;
      if (progress < 0.16) {
        openAmount = 0;
      } else if (progress < 0.44) {
        const t = (progress - 0.16) / 0.28;
        openAmount = 1 - Math.pow(1 - t, 3);
      } else if (progress < 0.78) {
        openAmount = 1;
      } else {
        const t = (progress - 0.78) / 0.22;
        openAmount = Math.max(0, 1 - t * t);
      }

      const auraR = Math.max(200, Math.min(w, h) * (0.34 + 0.28 * openAmount));
      const auraGrad = ctx.createRadialGradient(cx, cy, 6, cx, cy, auraR);
      auraGrad.addColorStop(0, `rgba(195, 255, 224, ${(0.38 + 0.56 * openAmount) * masterAlpha})`);
      auraGrad.addColorStop(0.22, `rgba(38, 212, 128, ${(0.28 + 0.42 * openAmount) * masterAlpha})`);
      auraGrad.addColorStop(0.55, `rgba(14, 78, 46, ${0.34 * masterAlpha})`);
      auraGrad.addColorStop(0.82, `rgba(74, 34, 110, ${0.24 * masterAlpha})`);
      auraGrad.addColorStop(1, 'rgba(3, 12, 7, 0)');
      ctx.fillStyle = auraGrad;
      ctx.fillRect(0, 0, w, h);

      if (progress >= 0.08 && progress <= 0.88) {
        const seamIntensity =
          progress < 0.26
            ? (progress - 0.08) / 0.18
            : Math.max(0.28, 1 - (progress - 0.26) / 0.62);
        const beamHalfW = Math.min(w * 0.48, 390) * (0.4 + 0.6 * seamIntensity);
        const beamHalfH = 2.5 + 16 * openAmount;

        const beamGrad = ctx.createLinearGradient(cx - beamHalfW, cy, cx + beamHalfW, cy);
        beamGrad.addColorStop(0, 'rgba(36, 209, 125, 0)');
        beamGrad.addColorStop(0.32, `rgba(68, 240, 155, ${0.46 * seamIntensity * masterAlpha})`);
        beamGrad.addColorStop(0.5, `rgba(235, 255, 245, ${0.95 * seamIntensity * masterAlpha})`);
        beamGrad.addColorStop(0.68, `rgba(68, 240, 155, ${0.46 * seamIntensity * masterAlpha})`);
        beamGrad.addColorStop(1, 'rgba(36, 209, 125, 0)');

        ctx.save();
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.ellipse(cx, cy, beamHalfW, beamHalfH, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const mandalaRadius = Math.min(w, h) * 0.31;
      drawEldritchMandala(cx, cy, mandalaRadius, openAmount, elapsed * 0.001, masterAlpha);

      if (progress >= 0.34 && progress <= 0.72) {
        const waveT = (progress - 0.34) / 0.38;
        const waveR = 55 + waveT * Math.min(w, h) * 0.42;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(140, 255, 190, ${(1 - waveT) * 0.7 * masterAlpha})`;
        ctx.lineWidth = 3.2 * (1 - waveT);
        ctx.shadowColor = '#34d399';
        ctx.shadowBlur = 16;
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      for (const m of motes) {
        m.angle += m.speed;
        m.radius += m.radialDrift * (0.3 + openAmount);
        if (m.radius > 230) m.radius = 26 + Math.random() * 24;

        const mx = cx + Math.cos(m.angle) * m.radius;
        const my = cy + Math.sin(m.angle) * m.radius;
        const twinkle =
          (0.35 + 0.65 * Math.sin(now * 0.006 + m.phase)) *
          (0.25 + 0.75 * openAmount) *
          masterAlpha;

        ctx.fillStyle = m.isGold
          ? `rgba(245, 224, 146, ${twinkle})`
          : `rgba(110, 255, 180, ${twinkle})`;
        ctx.shadowColor = m.isGold ? '#e8c47c' : '#34d399';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(mx, my, m.size, 0, Math.PI * 2);
        ctx.fill();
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
    <div
      data-testid="agamotto-overlay"
      className="fixed inset-0 z-50 pointer-events-none overflow-hidden flex items-center justify-center animate-agamotto-overlay-fade"
    >
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(12, 54, 34, 0.80) 0%, rgba(18, 22, 34, 0.90) 56%, rgba(4, 14, 9, 0.96) 100%)',
        }}
      />

      <canvas
        ref={canvasRef}
        style={{ width: '100vw', height: '100vh' }}
        className="fixed inset-0 w-screen h-screen pointer-events-none"
      />

      <div
        className="relative z-10 flex items-center justify-center pointer-events-none animate-agamotto-relic-scale"
        style={{ marginTop: '-4vh' }}
      >
        <svg
          width="360"
          height="360"
          viewBox="0 0 300 300"
          className="w-[290px] h-[290px] sm:w-[360px] sm:h-[360px] overflow-visible drop-shadow-[0_32px_60px_rgba(0,0,0,0.98)]"
          aria-hidden="true"
        >
          <defs>
            {/* Realistic cast antiqued bronze & gold metal lighting */}
            <linearGradient id="agamottoBronzeOuter" x1="15%" y1="6%" x2="85%" y2="94%">
              <stop offset="0%" stopColor="#fff0bd" />
              <stop offset="18%" stopColor="#dfb056" />
              <stop offset="44%" stopColor="#9c6c22" />
              <stop offset="72%" stopColor="#5a390b" />
              <stop offset="92%" stopColor="#321e04" />
              <stop offset="100%" stopColor="#1b1002" />
            </linearGradient>

            <linearGradient id="agamottoBronzeBevel" x1="88%" y1="8%" x2="12%" y2="92%">
              <stop offset="0%" stopColor="#fff4cf" />
              <stop offset="22%" stopColor="#c7943e" />
              <stop offset="56%" stopColor="#7a5114" />
              <stop offset="84%" stopColor="#3c2506" />
              <stop offset="100%" stopColor="#211403" />
            </linearGradient>

            <linearGradient id="agamottoBronzeRecess" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#221403" />
              <stop offset="48%" stopColor="#4f330b" />
              <stop offset="100%" stopColor="#855a1c" />
            </linearGradient>

            <linearGradient id="agamottoShutterGrad" x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="#f5db96" />
              <stop offset="28%" stopColor="#b98632" />
              <stop offset="65%" stopColor="#694611" />
              <stop offset="100%" stopColor="#2b1b04" />
            </linearGradient>

            <radialGradient id="agamottoChamberBg" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#137548" />
              <stop offset="38%" stopColor="#083620" />
              <stop offset="76%" stopColor="#03160d" />
              <stop offset="100%" stopColor="#010704" />
            </radialGradient>

            {/* Realistic inner emerald refraction core */}
            <radialGradient id="agamottoStoneDepth" cx="48%" cy="46%" r="56%">
              <stop offset="0%" stopColor="#6bffbd" />
              <stop offset="34%" stopColor="#12b972" />
              <stop offset="68%" stopColor="#055835" />
              <stop offset="100%" stopColor="#012415" />
            </radialGradient>

            <radialGradient id="agamottoStoneCaustic" cx="42%" cy="38%" r="48%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
              <stop offset="28%" stopColor="#c7ffe6" stopOpacity="0.82" />
              <stop offset="62%" stopColor="#34d399" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#047857" stopOpacity="0" />
            </radialGradient>

            <linearGradient id="agamottoStoneTable" x1="10%" y1="5%" x2="90%" y2="95%">
              <stop offset="0%" stopColor="#eafff5" stopOpacity="0.88" />
              <stop offset="32%" stopColor="#6ee7b7" stopOpacity="0.55" />
              <stop offset="70%" stopColor="#059669" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#022c1b" stopOpacity="0.92" />
            </linearGradient>

            <linearGradient id="agamottoLeatherCord" x1="0%" y1="100%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#4f2c13" stopOpacity="1" />
              <stop offset="55%" stopColor="#6b3e1d" stopOpacity="0.95" />
              <stop offset="85%" stopColor="#2c1709" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#120803" stopOpacity="0" />
            </linearGradient>

            <clipPath id="agamottoApertureClip">
              <circle cx="150" cy="150" r="82" />
            </clipPath>

            <clipPath id="agamottoGemClip">
              <polygon points="-18,-33 18,-33 34,-15 34,15 18,33 -18,33 -34,15 -34,-15" />
            </clipPath>

            <filter id="agamottoBronzeGrain" x="-6%" y="-6%" width="112%" height="112%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.55 0.55"
                numOctaves={4}
                seed={12}
                result="noise"
              />
              <feColorMatrix
                type="matrix"
                values="0 0 0 0 0.85  0 0 0 0 0.72  0 0 0 0 0.40  0 0 0 0.16 0"
                in="noise"
                result="patina"
              />
              <feComposite in="patina" in2="SourceGraphic" operator="atop" />
            </filter>

            <filter id="agamottoEmeraldGlow" x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation="6.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <filter id="agamottoInnerDepth">
              <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#000000" floodOpacity="0.85" />
            </filter>
          </defs>

          {/* Woven Leather & Forged Brass Suspension Straps */}
          <g>
            <path d="M 103 52 Q 87 15 74 -26" fill="none" stroke="url(#agamottoLeatherCord)" strokeWidth="6.2" strokeLinecap="round" />
            <path d="M 103 52 Q 87 15 74 -26" fill="none" stroke="#c8934b" strokeWidth="1.3" strokeDasharray="3 3" opacity="0.65" />
            <polygon points="94,56 109,50 101,29 86,35" fill="url(#agamottoBronzeOuter)" stroke="#1f1203" strokeWidth="1.6" />
            <circle cx="98" cy="43" r="2.2" fill="#ffe9ad" stroke="#2c1a04" strokeWidth="0.9" />

            <path d="M 197 52 Q 213 15 226 -26" fill="none" stroke="url(#agamottoLeatherCord)" strokeWidth="6.2" strokeLinecap="round" />
            <path d="M 197 52 Q 213 15 226 -26" fill="none" stroke="#c8934b" strokeWidth="1.3" strokeDasharray="3 3" opacity="0.65" />
            <polygon points="191,50 206,56 214,35 199,29" fill="url(#agamottoBronzeOuter)" stroke="#1f1203" strokeWidth="1.6" />
            <circle cx="202" cy="43" r="2.2" fill="#ffe9ad" stroke="#2c1a04" strokeWidth="0.9" />
          </g>

          {/* Outer Cast Bronze Eye Housing & Beveled Filigree */}
          <g filter="url(#agamottoBronzeGrain)">
            {/* Backplate shadow flange */}
            <path
              d="M 10 150 C 48 68, 98 34, 150 34 C 202 34, 252 68, 290 150 C 252 232, 202 266, 150 266 C 98 266, 48 232, 10 150 Z"
              fill="#190e02"
              stroke="#0a0601"
              strokeWidth="2"
            />
            {/* Main sculpted cast-bronze almond body */}
            <path
              d="M 16 150 C 52 72, 100 39, 150 39 C 200 39, 248 72, 284 150 C 248 228, 200 261, 150 261 C 100 261, 52 228, 16 150 Z"
              fill="url(#agamottoBronzeOuter)"
              stroke="#1c1002"
              strokeWidth="2.4"
            />
            {/* Specular chamfer & engraved bevel contour */}
            <path
              d="M 28 150 C 58 82, 103 50, 150 50 C 197 50, 242 82, 272 150 C 242 218, 197 250, 150 250 C 103 250, 58 218, 28 150 Z"
              fill="none"
              stroke="#ffefc2"
              strokeWidth="1.3"
              opacity="0.72"
            />
            <path
              d="M 34 150 C 62 88, 106 56, 150 56 C 194 56, 238 88, 266 150 C 238 212, 194 244, 150 244 C 106 244, 62 212, 34 150 Z"
              fill="none"
              stroke="#2a1804"
              strokeWidth="1.8"
              opacity="0.75"
            />

            {/* Carved lateral lotus wing sockets */}
            <path d="M 24 150 Q 44 130 58 150 Q 44 170 24 150 Z" fill="url(#agamottoBronzeRecess)" stroke="#f7da92" strokeWidth="1.2" />
            <path d="M 32 150 Q 45 140 53 150 Q 45 160 32 150 Z" fill="#1e1103" stroke="#9e6d24" strokeWidth="0.9" />
            <path d="M 276 150 Q 256 130 242 150 Q 256 170 276 150 Z" fill="url(#agamottoBronzeRecess)" stroke="#f7da92" strokeWidth="1.2" />
            <path d="M 268 150 Q 255 140 247 150 Q 255 160 268 150 Z" fill="#1e1103" stroke="#9e6d24" strokeWidth="0.9" />

            {/* Beveled circular iris frame */}
            <circle cx="150" cy="150" r="101" fill="url(#agamottoBronzeBevel)" stroke="#1f1203" strokeWidth="2.4" />
            <circle cx="150" cy="150" r="99" fill="none" stroke="#fff3c7" strokeWidth="0.9" opacity="0.55" />
            <circle cx="150" cy="150" r="89" fill="url(#agamottoBronzeRecess)" stroke="#180d02" strokeWidth="2.6" />

            {/* Engraved arcane measurement ticks around brass bezel */}
            <circle
              cx="150"
              cy="150"
              r="94"
              fill="none"
              stroke="#fce8b6"
              strokeWidth="1"
              strokeDasharray="10 6"
              opacity="0.7"
            />
            {Array.from({ length: 12 }, (_, idx) => {
              const a = (idx / 12) * Math.PI * 2;
              const bx = 150 + Math.cos(a) * 94;
              const by = 150 + Math.sin(a) * 94;
              return (
                <g key={idx}>
                  <circle cx={bx + 0.6} cy={by + 0.8} r="3" fill="#170d02" />
                  <circle cx={bx} cy={by} r="2.7" fill="url(#agamottoBronzeOuter)" stroke="#382205" strokeWidth="0.9" />
                  <circle cx={bx - 0.8} cy={by - 0.8} r="0.9" fill="#fff8de" />
                </g>
              );
            })}
          </g>

          {/* Recessed Optical Chamber & Multi-Faceted Realistic Time Stone */}
          <g clipPath="url(#agamottoApertureClip)">
            <circle cx="150" cy="150" r="82" fill="url(#agamottoChamberBg)" />

            {/* Inner emerald light bounce cast onto chamber rim */}
            <circle
              cx="150"
              cy="150"
              r="76"
              fill="none"
              stroke="#34d399"
              strokeWidth="6"
              opacity="0.16"
            />
            <circle
              cx="150"
              cy="150"
              r="69"
              fill="none"
              stroke="#9c6c22"
              strokeWidth="2.2"
              strokeDasharray="16 7"
              opacity="0.82"
            />
            <circle cx="150" cy="150" r="54" fill="none" stroke="#6ee7b7" strokeWidth="1.2" opacity="0.6" />

            {/* Rear Cast Brass Retaining Arms */}
            {[
              [150, 72, 150, 118],
              [150, 228, 150, 182],
              [72, 150, 117, 150],
              [228, 150, 183, 150],
            ].map(([x1, y1, x2, y2], idx) => (
              <g key={`arm-${idx}`} filter="url(#agamottoInnerDepth)">
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#1f1203" strokeWidth="6.4" strokeLinecap="round" />
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="url(#agamottoBronzeOuter)" strokeWidth="4.2" strokeLinecap="round" />
              </g>
            ))}

            {/* Photorealistic Emerald-Cut Faceted Time Stone Gem */}
            <g transform="translate(150, 150)">
              <g
                filter="url(#agamottoEmeraldGlow)"
                className="animate-time-stone-pulse"
                style={{ transformOrigin: '0px 0px' }}
              >
                {/* Soft radiant caustic aura behind crystal */}
                <ellipse cx="0" cy="0" rx="52" ry="44" fill="rgba(52, 211, 153, 0.42)" />
                <circle cx="0" cy="0" r="36" fill="rgba(167, 243, 208, 0.38)" />

                {/* Outer gem body & dark refractive rim */}
                <polygon
                  points="-18,-33 18,-33 34,-15 34,15 18,33 -18,33 -34,15 -34,-15"
                  fill="url(#agamottoStoneDepth)"
                  stroke="#02321e"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />

                {/* 8 Realistic Step-Cut Crown & Pavilion Facets */}
                <polygon points="-18,-33 18,-33 12,-19 -12,-19" fill="#d8fff0" opacity="0.9" />
                <polygon points="18,-33 34,-15 20,-9 12,-19" fill="#6ee7b7" opacity="0.76" />
                <polygon points="34,-15 34,15 20,9 20,-9" fill="#047857" opacity="0.88" />
                <polygon points="34,15 18,33 12,19 20,9" fill="#a7f3d0" opacity="0.8" />
                <polygon points="18,33 -18,33 -12,19 12,19" fill="#024d30" opacity="0.9" />
                <polygon points="-18,33 -34,15 -20,9 -12,19" fill="#059669" opacity="0.84" />
                <polygon points="-34,15 -34,-15 -20,-9 -20,9" fill="#34d399" opacity="0.74" />
                <polygon points="-34,-15 -18,-33 -12,-19 -20,-9" fill="#ecfdf5" opacity="0.94" />

                {/* Second recessed step-cut bezel ring */}
                <polygon
                  points="-12,-19 12,-19 20,-9 20,9 12,19 -12,19 -20,9 -20,-9"
                  fill="url(#agamottoStoneTable)"
                  stroke="rgba(236, 253, 245, 0.78)"
                  strokeWidth="1"
                />

                {/* Internal refractive core & caustic light fractures */}
                <g clipPath="url(#agamottoGemClip)">
                  <circle cx="-5" cy="-5" r="28" fill="url(#agamottoStoneCaustic)" />
                  <polygon
                    points="-8,-12 8,-12 13,-5 13,5 8,12 -8,12 -13,5 -13,-5"
                    fill="#99ffd4"
                    opacity="0.46"
                    stroke="#ffffff"
                    strokeWidth="0.85"
                  />
                  <path
                    d="M -18 -11 L 0 0 L 18 -13 M -13 13 L 0 0 L 16 15 M 0 -19 L 0 19"
                    fill="none"
                    stroke="rgba(235, 255, 246, 0.74)"
                    strokeWidth="0.95"
                  />
                  {/* Crisp Fresnel glare reflection across upper crown */}
                  <polygon points="-24,-24 -4,-24 -18,-5" fill="#ffffff" opacity="0.72" />
                </g>

                {/* Specular diamond-star catchlight */}
                <path d="M -10 -13 Q -10 -7 -4 -7 Q -10 -7 -10 -1 Q -10 -7 -16 -7 Q -10 -7 -10 -13 Z" fill="#ffffff" />
                <path d="M 12 8 Q 12 12 17 12 Q 12 12 12 17 Q 12 12 7 12 Q 12 12 12 8 Z" fill="#ecfdf5" opacity="0.92" />
              </g>
            </g>

            {/* Foreground Brass Retaining Claw Tips Clasping the Gem Edge */}
            {[
              [150, 117],
              [150, 183],
              [116, 150],
              [184, 150],
            ].map(([cx, cy], idx) => (
              <g key={`claw-${idx}`} filter="url(#agamottoInnerDepth)">
                <circle cx={cx} cy={cy} r="4.2" fill="#e6b85c" stroke="#1f1203" strokeWidth="1.2" />
                <circle cx={cx - 0.8} cy={cy - 0.8} r="1.4" fill="#fff7d6" />
              </g>
            ))}

            {/* Curved Sculpted Bronze Eyelid Shutters with Interlocking Bevel */}
            <g className="animate-agamotto-top-lid" filter="url(#agamottoInnerDepth)">
              <path
                d="M 56 56 L 244 56 L 244 151 L 172 151 Q 150 132 128 151 L 56 151 Z"
                fill="url(#agamottoShutterGrad)"
                stroke="#1c1002"
                strokeWidth="2.4"
              />
              <path d="M 70 135 Q 150 96 230 135" fill="none" stroke="#ffefc2" strokeWidth="1.4" opacity="0.65" />
              <path d="M 86 116 Q 150 84 214 116" fill="none" stroke="#291704" strokeWidth="2.2" />
              <path d="M 62 150 L 128 150 Q 150 131 172 150 L 238 150" fill="none" stroke="#6ee7b7" strokeWidth="2.4" opacity="0.92" />
            </g>

            <g className="animate-agamotto-bottom-lid" filter="url(#agamottoInnerDepth)">
              <path
                d="M 56 244 L 244 244 L 244 149 L 172 149 Q 150 168 128 149 L 56 149 Z"
                fill="url(#agamottoShutterGrad)"
                stroke="#1c1002"
                strokeWidth="2.4"
              />
              <path d="M 70 165 Q 150 204 230 165" fill="none" stroke="#ffefc2" strokeWidth="1.4" opacity="0.65" />
              <path d="M 86 184 Q 150 216 214 184" fill="none" stroke="#291704" strokeWidth="2.2" />
              <path d="M 62 150 L 128 150 Q 150 169 172 150 L 238 150" fill="none" stroke="#6ee7b7" strokeWidth="2.4" opacity="0.92" />
            </g>

            {/* Recessed aperture inner ring occlusion shadow */}
            <circle cx="150" cy="150" r="81.5" fill="none" stroke="#120901" strokeWidth="3.5" />
          </g>
        </svg>
      </div>

      {roomName && (
        <div className="fixed bottom-8 inset-x-0 z-30 flex justify-center pointer-events-none">
          <div
            className="px-5 py-1.5 rounded-xl text-[11px] font-bold uppercase tracking-[0.34em] backdrop-blur-md"
            style={{
              background:
                'linear-gradient(135deg, rgba(8, 32, 18, 0.88) 0%, rgba(44, 22, 68, 0.86) 100%)',
              border: '1px solid rgba(199, 148, 66, 0.60)',
              color: '#c9ffe6',
              boxShadow: '0 0 26px rgba(40, 224, 142, 0.44)',
            }}
          >
            Time Stone · #{roomName}
          </div>
        </div>
      )}
    </div>
  );
}
