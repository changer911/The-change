import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { DoomsdayTitleLogo } from './DoomsdayTitleLogo';
import doomIntroHdBackdrop from '@/assets/images/doom_throne_cathedral_hd_1796825724765.jpg';
import doomIntroFallback from '@/assets/images/latveria_storm_knight_1796807231424.jpg';

interface DoomsdayIntroProps {
  onEnter: () => void;
  disableAnimations?: boolean;
}

export function DoomsdayIntro({ onEnter, disableAnimations = false }: DoomsdayIntroProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [exiting, setExiting] = useState(false);
  const [imgSrc, setImgSrc] = useState(doomIntroHdBackdrop);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (disableAnimations) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    let animId = 0;

    const embers = Array.from({ length: 48 }, (_, idx) => {
      const isForeground = idx % 5 === 0;
      return {
        x: Math.random(),
        y: Math.random(),
        r: isForeground ? 2.1 + Math.random() * 1.8 : 0.8 + Math.random() * 1.4,
        vy: isForeground ? 0.0006 + Math.random() * 0.0007 : 0.00025 + Math.random() * 0.00045,
        vx: (Math.random() - 0.5) * 0.0003,
        alpha: isForeground ? 0.4 + Math.random() * 0.3 : 0.2 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        isForeground,
        isGold: idx % 6 === 0,
      };
    });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const render = (time: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      ctx.save();
      for (const e of embers) {
        e.y -= e.vy;
        e.x += e.vx + Math.sin(time * 0.001 + e.phase) * 0.00016;
        if (e.y < -0.02) {
          e.y = 1.02;
          e.x = Math.random();
        }
        const ex = e.x * w;
        const ey = e.y * h;
        const glowAlpha = e.alpha * (0.65 + 0.35 * Math.sin(time * 0.003 + e.phase));
        const emberColor = e.isGold
          ? `rgba(232, 210, 108, ${glowAlpha})`
          : `rgba(156, 252, 51, ${glowAlpha})`;

        ctx.fillStyle = emberColor;
        ctx.shadowColor = e.isGold ? '#D0E44E' : '#9CFC33';
        ctx.shadowBlur = e.isForeground ? 12 : 6;
        ctx.beginPath();
        ctx.arc(ex, ey, e.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [disableAnimations]);

  const triggerEnter = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => onEnter(), disableAnimations ? 50 : 550);
  };

  return (
    <div
      data-testid="doomsday-intro"
      className={`fixed inset-0 z-[250] overflow-hidden bg-[#020502] transition-opacity duration-500 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Full-Screen Cinematic Latverian Backdrop */}
      <div className={`w-full h-full relative overflow-hidden ${disableAnimations ? '' : 'animate-doom-zoom'}`}>
        {!imgError ? (
          <img
            src={imgSrc}
            alt="Avengers: Doomsday Intro Backdrop"
            referrerPolicy="no-referrer"
            onError={() => {
              if (imgSrc !== doomIntroFallback) {
                setImgSrc(doomIntroFallback);
              } else {
                setImgError(true);
              }
            }}
            className="w-full h-full object-cover object-center select-none"
          />
        ) : (
        <svg
          viewBox="0 0 1600 900"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="introLatveriaSky" cx="56%" cy="34%" r="72%">
              <stop offset="0%" stopColor="#266e3a" />
              <stop offset="32%" stopColor="#10331b" />
              <stop offset="68%" stopColor="#06140b" />
              <stop offset="100%" stopColor="#020503" />
            </radialGradient>
            <radialGradient id="introDoomAura" cx="56%" cy="38%" r="44%">
              <stop offset="0%" stopColor="#9CFC33" stopOpacity="0.34" />
              <stop offset="42%" stopColor="#309C48" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#040d06" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="introCloakGrad" x1="20%" y1="0%" x2="80%" y2="100%">
              <stop offset="0%" stopColor="#1e572d" />
              <stop offset="40%" stopColor="#0e2e17" />
              <stop offset="85%" stopColor="#051208" />
              <stop offset="100%" stopColor="#020603" />
            </linearGradient>
            <linearGradient id="introHoodShadow" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#030a05" />
              <stop offset="65%" stopColor="#07170c" />
              <stop offset="100%" stopColor="#020503" />
            </linearGradient>
            <linearGradient id="introSteelMask" x1="15%" y1="10%" x2="85%" y2="90%">
              <stop offset="0%" stopColor="#e6efe9" />
              <stop offset="28%" stopColor="#9aa8a0" />
              <stop offset="58%" stopColor="#5d6b63" />
              <stop offset="88%" stopColor="#2c3630" />
              <stop offset="100%" stopColor="#161c18" />
            </linearGradient>
            <radialGradient id="introArcaneOrb" cx="45%" cy="45%" r="55%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="25%" stopColor="#d9ff99" />
              <stop offset="55%" stopColor="#48C078" />
              <stop offset="100%" stopColor="#14532d" stopOpacity="0" />
            </radialGradient>
            <filter id="introGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <rect width="1600" height="900" fill="url(#introLatveriaSky)" />
          <circle cx="900" cy="340" r="560" fill="url(#introDoomAura)" />

          <g opacity="0.14" fill="#9CFC33">
            <polygon points="900,320 420,0 590,0" />
            <polygon points="900,320 1120,0 1340,0" />
            <polygon points="900,320 1560,120 1600,340" />
            <polygon points="900,320 220,260 320,440" />
          </g>

          <g fill="#040d07" opacity="0.78">
            <polygon points="110,900 135,540 165,480 195,540 220,900" />
            <polygon points="240,900 265,610 290,560 315,610 340,900" />
            <polygon points="1280,900 1310,520 1345,450 1380,520 1410,900" />
            <polygon points="1430,900 1455,600 1480,555 1505,600 1530,900" />
          </g>

          <g transform="translate(880, 445)">
            <path
              d="M -420 460 C -370 210, -250 110, -135 82 L 135 82 C 250 110, 370 210, 420 460 Z"
              fill="url(#introCloakGrad)"
              stroke="#2f6e3f"
              strokeWidth="2.5"
            />
            <path
              d="M -260 140 C -290 250, -300 350, -295 460 M -170 105 C -195 230, -200 340, -190 460 M 260 140 C 290 250, 300 350, 295 460 M 170 105 C 195 230, 200 340, 190 460"
              fill="none"
              stroke="#030a05"
              strokeWidth="7"
              strokeLinecap="round"
              opacity="0.85"
            />
            <path
              d="M -130 95 L 0 245 L 130 95 L 165 460 L -165 460 Z"
              fill="#111d16"
              stroke="#2e523a"
              strokeWidth="2"
            />
            <path
              d="M -125 148 Q 0 198 125 148"
              fill="none"
              stroke="#d9b938"
              strokeWidth="6"
              strokeDasharray="10 5"
            />
            <circle cx="-132" cy="146" r="22" fill="#c79442" stroke="#2e2204" strokeWidth="3" />
            <circle cx="132" cy="146" r="22" fill="#c79442" stroke="#2e2204" strokeWidth="3" />

            <path
              d="M 0 -275 C -125 -270, -182 -160, -176 5 C -172 68, -140 105, -96 116 L 96 116 C 140 105, 172 68, 176 5 C 182 -160, 125 -270, 0 -275 Z"
              fill="url(#introCloakGrad)"
              stroke="#48C078"
              strokeWidth="2.5"
            />
            <path
              d="M 0 -232 C -94 -226, -135 -138, -130 -5 C -127 46, -98 76, -62 86 L 62 86 C 98 76, 127 46, 130 -5 C 135 -138, 94 -226, 0 -232 Z"
              fill="url(#introHoodShadow)"
            />

            <g transform="translate(0, -52)">
              <path
                d="M -86 -85 L -42 -104 L 0 -108 L 42 -104 L 86 -85 L 91 8 L 74 56 L 45 96 L 0 118 L -45 96 L -74 56 L -91 8 Z"
                fill="url(#introSteelMask)"
                stroke="#0d1711"
                strokeWidth="3.5"
                strokeLinejoin="round"
              />
              <line x1="0" y1="-106" x2="0" y2="34" stroke="#eef7f1" strokeWidth="3.5" opacity="0.75" />
              <polygon
                points="-83,-54 -6,-28 -6,-62 -70,-82"
                fill="#4d5c54"
                stroke="#131c17"
                strokeWidth="2.5"
              />
              <polygon
                points="83,-54 6,-28 6,-62 70,-82"
                fill="#8e9e95"
                stroke="#131c17"
                strokeWidth="2.5"
              />
              {[
                [-66, -68],
                [-42, -60],
                [-18, -52],
                [18, -52],
                [42, -60],
                [66, -68],
                [-64, 65],
                [64, 65],
              ].map(([rx, ry], idx) => (
                <circle key={idx} cx={rx} cy={ry} r="3.6" fill="#dce8e0" stroke="#141c17" strokeWidth="1.5" />
              ))}
              <polygon points="-78,-32 -12,-15 -22,4 -74,-3" fill="#040806" />
              <polygon points="78,-32 12,-15 22,4 74,-3" fill="#040806" />
              <g filter="url(#introGlow)">
                <polygon points="-70,-24 -19,-12 -26,-2 -67,-9" fill="#eaffd0" stroke="#9CFC33" strokeWidth="2" />
                <polygon points="70,-24 19,-12 26,-2 67,-9" fill="#eaffd0" stroke="#9CFC33" strokeWidth="2" />
              </g>
              <rect x="-42" y="45" width="84" height="40" rx="4" fill="#0b120e" stroke="#223028" strokeWidth="2.5" />
              {[-30, -18, -6, 6, 18, 30].map((gx) => (
                <line key={gx} x1={gx} y1="47" x2={gx} y2="83" stroke="#6f8076" strokeWidth="4" />
              ))}
              <line x1="-40" y1="65" x2="40" y2="65" stroke="#6f8076" strokeWidth="3" />
            </g>

            <g transform="translate(-235, 165)">
              <circle cx="0" cy="-35" r="95" fill="url(#introArcaneOrb)" filter="url(#introGlow)" />
              <circle cx="0" cy="-35" r="24" fill="#f4ffe6" filter="url(#introGlow)" />
              <path
                d="M -38 85 L -28 10 L -12 -18 L 0 4 L 14 -22 L 26 6 L 38 85 Z"
                fill="#4b5951"
                stroke="#0e1712"
                strokeWidth="2.5"
              />
            </g>
          </g>
        </svg>
        )}
      </div>

      {/* Subtle Latverian Emerald & Purple Edge Vignette */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(48, 156, 72, 0.05) 35%, rgba(28, 14, 42, 0.34) 72%, rgba(2, 10, 5, 0.78) 100%)',
        }}
      />

      {/* Ambient Floating Embers Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />

      {/* Bottom Vignette */}
      <div
        className="absolute inset-x-0 bottom-0 h-64 pointer-events-none"
        style={{
          background:
            'linear-gradient(to top, rgba(4, 14, 8, 0.94) 0%, rgba(24, 16, 40, 0.52) 52%, transparent 100%)',
        }}
      />

      {/* Title & Enter Button */}
      <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 md:p-14 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <div className="flex flex-col items-start">
          <DoomsdayTitleLogo className="w-[290px] sm:w-[460px] md:w-[560px] max-w-[88vw] h-auto" />
          <span
            className="mt-2 pl-2 text-sm sm:text-lg font-black uppercase tracking-[0.46em]"
            style={{
              color: '#98c98e',
              textShadow: '0 2px 12px rgba(0, 0, 0, 0.95), 0 0 14px rgba(48, 156, 72, 0.5)',
            }}
          >
            DOOMSDAY
          </span>
        </div>

        <button
          type="button"
          onClick={triggerEnter}
          className="iphone-glass-btn iphone-glass-btn-primary relative z-20 px-8 py-4 rounded-2xl font-bold text-sm uppercase tracking-widest flex items-center justify-center gap-2.5 whitespace-nowrap shrink-0 text-[#f2faf0]"
        >
          <span>Enter Chat</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>
    </div>
  );
}
