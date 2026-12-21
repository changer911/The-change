import type { ReactNode } from 'react';

function buildTaperedArcPath(
  cx: number,
  cy: number,
  rMid: number,
  startDeg: number,
  endDeg: number,
  maxHalfThickness: number,
) {
  const steps = 18;
  const outerPts: string[] = [];
  const innerPts: string[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = ((startDeg + (endDeg - startDeg) * t) * Math.PI) / 180;
    const taper = Math.sin(t * Math.PI);
    const halfThick = maxHalfThickness * taper;

    const rOut = rMid + halfThick;
    const rIn = rMid - halfThick;

    outerPts.push(`${(cx + Math.cos(angle) * rOut).toFixed(2)},${(cy + Math.sin(angle) * rOut).toFixed(2)}`);
    innerPts.unshift(`${(cx + Math.cos(angle) * rIn).toFixed(2)},${(cy + Math.sin(angle) * rIn).toFixed(2)}`);
  }

  return `M ${outerPts[0]} L ${outerPts.slice(1).join(' L ')} L ${innerPts.join(' L ')} Z`;
}

function NervousEmotionDecorationSvg() {
  const arcs = [
    buildTaperedArcPath(50, 50, 61.5, -166, -104, 1.4),
    buildTaperedArcPath(50, 50, 56.0, -158, -112, 1.2),
    buildTaperedArcPath(50, 50, 61.5, -16, 42, 1.4),
    buildTaperedArcPath(50, 50, 56.0, -8, 34, 1.2),
    buildTaperedArcPath(50, 50, 61.5, 68, 124, 1.4),
    buildTaperedArcPath(50, 50, 56.0, 76, 116, 1.2),
  ];

  return (
    <svg
      viewBox="-22 -22 144 144"
      className="absolute -inset-[22%] w-[144%] h-[144%] z-30 pointer-events-none overflow-visible animate-nervous-shiver"
      aria-hidden="true"
    >
      <g fill="#5cc8ff">
        {arcs.map((d, idx) => (
          <path key={idx} d={d} />
        ))}
      </g>

      <g>
        <g transform="translate(77, 13) rotate(28)">
          <path
            d="M 0 -11 C 0 -11, 7.5 -0.5, 7.5 4.2 A 7.5 7.5 0 1 1 -7.5 4.2 C -7.5 -0.5, 0 -11, 0 -11 Z"
            fill="#5cc8ff"
            stroke="#111214"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path
            d="M -3.6 1.2 Q -4.6 4.8 -2.4 7.4"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.65"
            strokeLinecap="round"
          />
        </g>

        <g transform="translate(92, 23) rotate(28)">
          <path
            d="M 0 -8 C 0 -8, 5.4 -0.4, 5.4 3.1 A 5.4 5.4 0 1 1 -5.4 3.1 C -5.4 -0.4, 0 -8, 0 -8 Z"
            fill="#5cc8ff"
            stroke="#111214"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path
            d="M -2.5 0.9 Q -3.2 3.5 -1.6 5.4"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
        </g>
      </g>

      <g>
        <path
          d="M 12.5 71.5 C 17.8 71.5 22.4 73.2 25.4 76.0 L 32.2 71.2 L 28.5 79.4 C 29.2 81.1 29.5 82.9 29.5 84.8 C 29.5 92.3 21.9 98.3 12.5 98.3 C 3.1 98.3 -4.5 92.3 -4.5 84.8 C -4.5 77.3 3.1 71.5 12.5 71.5 Z"
          fill="#ffffff"
          stroke="#111214"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path
          d="M 5.2 84.5 C 7.2 79.2, 11.4 79.4, 10.2 85.4 C 9.0 91.0, 13.8 91.2, 14.8 84.6 C 15.8 78.4, 20.4 79.2, 18.6 85.6 C 17.0 91.2, 21.6 90.4, 21.8 84.4 C 22.0 80.2, 16.4 79.8, 12.6 84.8 C 9.2 89.2, 4.2 88.2, 5.2 84.5 Z"
          fill="none"
          stroke="#52b8ff"
          strokeWidth="2.15"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

function AngerEmotionDecorationSvg() {
  const arcs = [
    buildTaperedArcPath(50, 50, 61.5, -172, -82, 1.35),
    buildTaperedArcPath(50, 50, 56.5, -165, -89, 1.15),
    buildTaperedArcPath(50, 50, 61.5, -22, 44, 1.35),
    buildTaperedArcPath(50, 50, 56.5, -15, 37, 1.15),
    buildTaperedArcPath(50, 50, 61.5, 65, 119, 1.35),
    buildTaperedArcPath(50, 50, 56.5, 72, 112, 1.15),
  ];

  const veinBrackets = [
    'M 75 7 Q 82 12 73 17',
    'M 86 2 Q 85 11 94 9',
    'M 74 24 Q 82 19 81 28',
    'M 97 16 Q 88 18 92 26',
  ];

  return (
    <svg
      viewBox="-22 -22 144 144"
      className="absolute -inset-[22%] w-[144%] h-[144%] z-30 pointer-events-none overflow-visible animate-anger-tremble"
      aria-hidden="true"
    >
      <g fill="#ef3b2d">
        {arcs.map((d, idx) => (
          <path key={idx} d={d} />
        ))}
      </g>

      <g transform="rotate(6 85 15)">
        {veinBrackets.map((d, idx) => (
          <path
            key={`outline-${idx}`}
            d={d}
            fill="none"
            stroke="#111214"
            strokeWidth="6.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {veinBrackets.map((d, idx) => (
          <path
            key={`fill-${idx}`}
            d={d}
            fill="none"
            stroke="#ef3b2d"
            strokeWidth="3.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </g>

      <g>
        <path
          d="M 15 71 C 21 71 26 73.5 28.5 77.2 L 34.5 74.5 L 30.8 81.2 C 31.3 82.6 31.5 84 31.5 85.5 C 31.5 93.2 24.1 99.5 15 99.5 C 5.9 99.5 -1.5 93.2 -1.5 85.5 C -1.5 77.8 5.9 71 15 71 Z"
          fill="#ffffff"
          stroke="#111214"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <g transform="rotate(-14 14.5 85.5)">
          <path
            d="M 12.6 77.2 C 12.6 76.1 16.4 76.1 16.4 77.2 L 15.7 87.2 C 15.6 88 13.4 88 13.3 87.2 Z"
            fill="#111214"
          />
          <circle cx="14.5" cy="92.2" r="2.05" fill="#111214" />
        </g>
      </g>
    </svg>
  );
}

function buildFourPointSparklePath(cx: number, cy: number, rx: number, ry: number) {
  return `M ${cx} ${(cy - ry).toFixed(2)} Q ${cx} ${cy} ${(cx + rx).toFixed(2)} ${cy} Q ${cx} ${cy} ${cx} ${(cy + ry).toFixed(2)} Q ${cx} ${cy} ${(cx - rx).toFixed(2)} ${cy} Q ${cx} ${cy} ${cx} ${(cy - ry).toFixed(2)} Z`;
}

function buildRoundedStarPath(cx: number, cy: number, outerR: number, innerR: number, points = 5) {
  const coords: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / points;
    coords.push(`${(cx + Math.cos(angle) * r).toFixed(2)},${(cy + Math.sin(angle) * r).toFixed(2)}`);
  }
  return `M ${coords[0]} L ${coords.slice(1).join(' L ')} Z`;
}

function LovestruckEmotionDecorationSvg() {
  const sparkles = [
    { d: buildFourPointSparklePath(-5, 22, 8.2, 11.2), strokeW: 2.2 },
    { d: buildFourPointSparklePath(-12.5, 35, 4.6, 6.4), strokeW: 1.9 },
    { d: buildFourPointSparklePath(105, 76, 8.2, 11.2), strokeW: 2.2 },
    { d: buildFourPointSparklePath(111.5, 62, 4.6, 6.4), strokeW: 1.9 },
  ];

  return (
    <svg
      viewBox="-22 -22 144 144"
      className="absolute -inset-[22%] w-[144%] h-[144%] z-30 pointer-events-none overflow-visible animate-lovestruck-float"
      aria-hidden="true"
    >
      <g>
        {sparkles.map((sp, idx) => (
          <path
            key={idx}
            d={sp.d}
            fill="#ffffff"
            stroke="#111214"
            strokeWidth={sp.strokeW}
            strokeLinejoin="round"
          />
        ))}
      </g>

      <g>
        <g transform="translate(79, 6) rotate(-14)">
          <path
            d={buildRoundedStarPath(0, 0, 12.2, 6.0)}
            fill="#ffd633"
            stroke="#111214"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <circle cx="-2.6" cy="-2.8" r="1.4" fill="#fff7b8" />
        </g>

        <g transform="translate(97, 17) rotate(14)">
          <path
            d={buildRoundedStarPath(0, 0, 7.8, 3.8)}
            fill="#ffd633"
            stroke="#111214"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
        </g>

        <g transform="translate(101, 35) rotate(14)">
          <path
            d="M -1.2 4.8 L -1.2 -8.2 C 3.2 -7.4, 6.6 -4.6, 6.2 -0.6 C 5.8 1.5, 4.0 2.5, 2.5 1.8 C 3.6 -0.2, 2.4 -2.6, -1.2 -3.2 L -1.2 4.8 Z"
            fill="#ff5ca8"
            stroke="#111214"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <ellipse
            cx="-4.2"
            cy="5.4"
            rx="5.0"
            ry="3.7"
            transform="rotate(-24 -4.2 5.4)"
            fill="#ff5ca8"
            stroke="#111214"
            strokeWidth="2.2"
          />
          <ellipse
            cx="-5.5"
            cy="4.3"
            rx="1.5"
            ry="0.9"
            transform="rotate(-24 -5.5 4.3)"
            fill="#ffcce5"
          />
        </g>
      </g>

      <g>
        <path
          d="M 14.5 71.2 C 20.6 71.2 25.8 73.5 28.4 77.0 L 35.0 73.6 L 30.9 80.9 C 31.5 82.4 31.8 84.0 31.8 85.6 C 31.8 93.4 24.1 99.6 14.5 99.6 C 4.9 99.6 -2.8 93.4 -2.8 85.6 C -2.8 77.8 4.9 71.2 14.5 71.2 Z"
          fill="#ffffff"
          stroke="#111214"
          strokeWidth="2.7"
          strokeLinejoin="round"
        />
        <g transform="translate(14.2, 85.8) rotate(-8)">
          <path
            d="M 0 6.8 C -0.4 6.4, -7.8 1.5, -7.8 -3.1 C -7.8 -5.8, -5.6 -7.8, -3.1 -7.8 C -1.5 -7.8, -0.4 -6.9, 0 -5.7 C 0.4 -6.9, 1.5 -7.8, 3.1 -7.8 C 5.6 -7.8, 7.8 -5.8, 7.8 -3.1 C 7.8 1.5, 0.4 6.4, 0 6.8 Z"
            fill="#ff4d8d"
          />
          <path
            d="M -4.8 -3.8 Q -4.8 -5.4 -3.2 -5.6"
            fill="none"
            stroke="#ffd6e7"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </g>
      </g>
    </svg>
  );
}

function SoulLeavingBodyDecorationSvg() {
  return (
    <svg
      viewBox="-26 -24 150 148"
      className="absolute -inset-[24%] w-[148%] h-[148%] z-30 pointer-events-none overflow-visible animate-soul-float"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="soulBodyGrad" x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="68%" stopColor="#f1f5f9" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
      </defs>

      <g>
        {/* Wispy ghost curving cleanly around the OUTER bottom-left rim without overlapping the profile center */}
        <path
          d="M 52 108
             C 30 111, 7 101, -6 83
             C -19 65, -21 40, -17 18
             C -14 0, -9 -17, 6 -19
             C 20 -21, 27 -7, 19 8
             C 10 22, -1 33, 0 53
             C 1 73, 13 91, 33 101
             C 41 105, 47 107, 52 108 Z"
          fill="url(#soulBodyGrad)"
          stroke="#181b22"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Subtle inner shading along the outer curve */}
        <path
          d="M -11 32 C -12 58, -3 80, 21 97"
          fill="none"
          stroke="rgba(148, 163, 184, 0.45)"
          strokeWidth="2.1"
          strokeLinecap="round"
        />

        {/* Sad ghost face on the floating head (outer top-left) */}
        <g transform="translate(5.5, -1) rotate(8)">
          {/* Slanted worried/sad eyebrows (/ \) */}
          <path
            d="M -10.5 -5.8 L -4.2 -8.2"
            fill="none"
            stroke="#181b22"
            strokeWidth="2.0"
            strokeLinecap="round"
          />
          <path
            d="M 10.5 -5.8 L 4.2 -8.2"
            fill="none"
            stroke="#181b22"
            strokeWidth="2.0"
            strokeLinecap="round"
          />

          {/* Teary downcast eyes */}
          <ellipse cx="-6.2" cy="-2.2" rx="2.1" ry="2.4" fill="#181b22" />
          <circle cx="-6.9" cy="-3.0" r="0.8" fill="#ffffff" />
          <ellipse cx="6.2" cy="-2.2" rx="2.1" ry="2.4" fill="#181b22" />
          <circle cx="5.5" cy="-3.0" r="0.8" fill="#ffffff" />

          {/* Tiny blue teardrops */}
          <path
            d="M -7.6 0.4 C -7.6 0.4, -5.2 3.2, -6.2 4.8 C -6.8 5.7, -8.3 5.5, -8.6 4.4 C -8.9 3.2, -7.6 0.4, -7.6 0.4 Z"
            fill="#60a5fa"
          />
          <path
            d="M 7.8 0.6 C 7.8 0.6, 9.7 3.0, 8.8 4.4 C 8.3 5.2, 7.0 5.0, 6.8 4.0 C 6.6 2.9, 7.8 0.6, 7.8 0.6 Z"
            fill="#60a5fa"
          />

          {/* Subtle sad blush */}
          <ellipse cx="-8.8" cy="3.2" rx="2.7" ry="1.4" fill="#fda4af" opacity="0.65" />
          <ellipse cx="8.8" cy="3.2" rx="2.7" ry="1.4" fill="#fda4af" opacity="0.65" />

          {/* Downturned trembling sad frown */}
          <path
            d="M -5.4 8.2 Q 0 3.2 5.4 8.2"
            fill="none"
            stroke="#181b22"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M -2.2 10.6 Q 0 9.6 2.2 10.6"
            fill="none"
            stroke="#94a3b8"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </g>
      </g>
    </svg>
  );
}

function MultiverseCrownSvg({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const cls =
    size === 'lg'
      ? 'w-11 h-7 -top-5'
      : size === 'sm'
      ? 'w-5 h-3.5 -top-2.5'
      : 'w-7 h-4.5 -top-3.5';

  return (
    <svg
      viewBox="0 0 64 40"
      className={`${cls} absolute left-1/2 -translate-x-1/2 z-30 pointer-events-none overflow-visible drop-shadow-[0_0_10px_rgba(192,132,252,0.95)]`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="chaosCrownBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f3e8ff" />
          <stop offset="30%" stopColor="#c084fc" />
          <stop offset="68%" stopColor="#7e22ce" />
          <stop offset="100%" stopColor="#9CFC33" />
        </linearGradient>
        <linearGradient id="chaosCrownBand" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#581c87" />
          <stop offset="50%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#309C48" />
        </linearGradient>
      </defs>
      <path
        d="M8 31 L5 13 L19 22 L32 6 L45 22 L59 13 L56 31 Z"
        fill="url(#chaosCrownBody)"
        stroke="#1e0936"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <rect
        x="8"
        y="29"
        width="48"
        height="6"
        rx="2.5"
        fill="url(#chaosCrownBand)"
        stroke="#1e0936"
        strokeWidth="1.8"
      />
      <circle cx="32" cy="18" r="3.4" fill="#9CFC33" stroke="#ffffff" strokeWidth="1" />
      <circle cx="19" cy="25" r="2.3" fill="#38bdf8" />
      <circle cx="45" cy="25" r="2.3" fill="#f43f5e" />
      <circle cx="32" cy="32" r="2.1" fill="#ffffff" />
    </svg>
  );
}

export function AvatarDecorationFrame({
  designId,
  size = 'md',
  children,
}: {
  designId?: string | null;
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
}) {
  const orbitRadius = size === 'lg' ? 42 : size === 'sm' ? 19 : 25;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0">
      {designId === 'design-ember-halo' && (
        <>
          <span
            className="absolute -inset-1.5 rounded-full pointer-events-none animate-spin"
            style={{
              animationDuration: '8s',
              background:
                'conic-gradient(from 0deg, #9CFC33, #309C48, #d9b938, transparent 65%, #9CFC33)',
              padding: '2px',
              WebkitMask:
                'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
              WebkitMaskComposite: 'xor',
              maskComposite: 'exclude',
            }}
          />
          <span
            className="absolute -inset-1 rounded-full pointer-events-none animate-pulse"
            style={{
              boxShadow: '0 0 14px rgba(123, 216, 75, 0.65), 0 0 8px rgba(217, 185, 56, 0.5)',
              border: '1.5px solid rgba(156, 252, 51, 0.7)',
            }}
          />
        </>
      )}

      {designId === 'design-nervous-emotion' && (
        <>
          <NervousEmotionDecorationSvg />
          <span
            className="absolute -inset-0.5 rounded-full pointer-events-none"
            style={{
              boxShadow: '0 0 12px rgba(92, 200, 255, 0.5)',
              border: '1.5px solid rgba(92, 200, 255, 0.7)',
            }}
          />
        </>
      )}

      {designId === 'design-anger-emotion' && (
        <>
          <AngerEmotionDecorationSvg />
          <span
            className="absolute -inset-0.5 rounded-full pointer-events-none"
            style={{
              boxShadow: '0 0 12px rgba(239, 68, 68, 0.55)',
              border: '1.5px solid rgba(239, 68, 68, 0.75)',
            }}
          />
        </>
      )}

      {designId === 'design-lovestruck-emotion' && (
        <>
          <LovestruckEmotionDecorationSvg />
          <span
            className="absolute -inset-0.5 rounded-full pointer-events-none"
            style={{
              boxShadow: '0 0 14px rgba(255, 92, 168, 0.55)',
              border: '1.5px solid rgba(255, 133, 192, 0.78)',
            }}
          />
        </>
      )}

      {designId === 'design-soul-leaving-body' && (
        <>
          <SoulLeavingBodyDecorationSvg />
          <span
            className="absolute -inset-0.5 rounded-full pointer-events-none"
            style={{
              boxShadow: '0 0 14px rgba(147, 197, 253, 0.5)',
              border: '1.5px solid rgba(147, 197, 253, 0.72)',
            }}
          />
        </>
      )}

      {designId === 'design-multiverse-crown' && (
        <>
          <span
            className="absolute -inset-2 rounded-full pointer-events-none animate-spin"
            style={{
              animationDuration: '5.5s',
              background:
                'conic-gradient(from 90deg, #c084fc, #9CFC33, #fde047, #7c3aed, #38bdf8, #c084fc)',
              padding: '2.5px',
              WebkitMask:
                'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
              WebkitMaskComposite: 'xor',
              maskComposite: 'exclude',
            }}
          />
          <span
            className="absolute -inset-1 rounded-full pointer-events-none animate-spin"
            style={{
              animationDuration: '9s',
              animationDirection: 'reverse',
              background:
                'conic-gradient(from 210deg, rgba(156, 252, 51, 0.9), transparent 45%, rgba(192, 132, 252, 0.95), transparent 85%)',
              padding: '1.5px',
              WebkitMask:
                'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
              WebkitMaskComposite: 'xor',
              maskComposite: 'exclude',
            }}
          />

          <MultiverseCrownSvg size={size} />

          <span
            className="absolute inset-0 pointer-events-none animate-spin"
            style={{ animationDuration: '4.5s' }}
          >
            <span
              className="absolute top-1/2 left-1/2 w-2 h-2 rounded-full"
              style={{
                transform: `translate(-50%, -50%) translateY(-${orbitRadius}px)`,
                backgroundColor: '#9CFC33',
                boxShadow: '0 0 8px #9CFC33, 0 0 14px #9CFC33',
              }}
            />
            <span
              className="absolute top-1/2 left-1/2 w-2 h-2 rounded-full"
              style={{
                transform: `translate(-50%, -50%) translateY(${orbitRadius}px)`,
                backgroundColor: '#c084fc',
                boxShadow: '0 0 8px #c084fc, 0 0 14px #a855f7',
              }}
            />
            {size !== 'sm' && (
              <>
                <span
                  className="absolute top-1/2 left-1/2 w-1.5 h-1.5 rounded-full"
                  style={{
                    transform: `translate(-50%, -50%) translateX(${orbitRadius}px)`,
                    backgroundColor: '#fde047',
                    boxShadow: '0 0 8px #fde047',
                  }}
                />
                <span
                  className="absolute top-1/2 left-1/2 w-1.5 h-1.5 rounded-full"
                  style={{
                    transform: `translate(-50%, -50%) translateX(-${orbitRadius}px)`,
                    backgroundColor: '#38bdf8',
                    boxShadow: '0 0 8px #38bdf8',
                  }}
                />
              </>
            )}
          </span>

          <span
            className="absolute -inset-1.5 rounded-full pointer-events-none animate-pulse"
            style={{
              boxShadow: '0 0 18px rgba(168, 85, 247, 0.85), 0 0 10px rgba(156, 252, 51, 0.65)',
              border: '1.5px solid rgba(216, 180, 254, 0.85)',
            }}
          />
        </>
      )}

      <div className="relative z-10">{children}</div>
    </div>
  );
}
