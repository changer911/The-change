export function DoomsdayTitleLogo({ className = '' }: { className?: string }) {
  const lettersPath = `
    M 66 10 L 86 10 L 86 76 L 69 60 L 69 36 L 49 72 L 69 72 L 69 63 L 86 79 L 86 95 L 69 95 L 69 86 L 42 86 L 31 110 L 12 110 Z
    M 72 99 L 88 84 L 88 104 L 72 104 Z
    M 112 24 L 129 24 L 144 74 L 159 24 L 176 24 L 152 96 L 136 96 Z
    M 188 24 L 244 24 L 244 38 L 204 38 L 204 53 L 238 53 L 238 67 L 204 67 L 204 82 L 244 82 L 244 96 L 188 96 Z
    M 258 24 L 274 24 L 306 71 L 306 24 L 322 24 L 322 96 L 306 96 L 274 49 L 274 96 L 258 96 Z
    M 352 24 L 398 24 L 398 38 L 354 38 L 352 40 L 352 80 L 354 82 L 386 82 L 386 66 L 368 66 L 368 53 L 402 53 L 402 96 L 350 96 L 336 82 L 336 38 Z
    M 416 24 L 472 24 L 472 38 L 432 38 L 432 53 L 466 53 L 466 67 L 432 67 L 432 82 L 472 82 L 472 96 L 416 96 Z
    M 486 24 L 536 24 L 548 36 L 548 56 L 536 67 L 550 96 L 532 96 L 520 69 L 502 69 L 502 96 L 486 96 Z
    M 502 38 L 502 55 L 530 55 L 532 53 L 532 40 L 530 38 Z
    M 576 24 L 622 24 L 622 38 L 580 38 L 578 40 L 578 51 L 580 53 L 610 53 L 624 66 L 624 83 L 610 96 L 562 96 L 562 82 L 606 82 L 608 80 L 608 69 L 606 67 L 576 67 L 562 54 L 562 37 Z
  `;

  return (
    <svg
      viewBox="0 0 640 120"
      className={`block select-none overflow-visible drop-shadow-[0_10px_28px_rgba(0,0,0,0.95)] ${className}`}
      aria-label="Avengers"
    >
      <defs>
        <linearGradient id="avengersSteelFace" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#f0f7f2" />
          <stop offset="28%" stopColor="#b5c4ba" />
          <stop offset="52%" stopColor="#7c8c82" />
          <stop offset="76%" stopColor="#cddad1" />
          <stop offset="100%" stopColor="#65756b" />
        </linearGradient>
        <linearGradient id="avengersEmeraldBevel" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0f3d22" />
          <stop offset="40%" stopColor="#38b86d" />
          <stop offset="65%" stopColor="#9cfc33" />
          <stop offset="100%" stopColor="#0a2917" />
        </linearGradient>
      </defs>

      <circle
        cx="58"
        cy="60"
        r="43"
        fill="none"
        stroke="url(#avengersEmeraldBevel)"
        strokeWidth="5.5"
        strokeDasharray="212 58"
        strokeDashoffset="-18"
        opacity="0.9"
      />
      <circle
        cx="58"
        cy="60"
        r="43"
        fill="none"
        stroke="url(#avengersSteelFace)"
        strokeWidth="2.5"
        strokeDasharray="212 58"
        strokeDashoffset="-18"
      />

      <path
        d={lettersPath}
        fillRule="evenodd"
        transform="translate(3.5, 3.5)"
        fill="url(#avengersEmeraldBevel)"
        stroke="#061a0e"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      <path
        d={lettersPath}
        fillRule="evenodd"
        fill="url(#avengersSteelFace)"
        stroke="#103820"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      <path
        d={lettersPath}
        fillRule="evenodd"
        fill="none"
        stroke="rgba(235, 255, 242, 0.45)"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}
