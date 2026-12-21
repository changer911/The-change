export function AnimatedDiya() {
  return (
    <div className="relative flex flex-col items-center justify-end w-32 h-44">
      <div className="absolute top-4 w-24 h-24 bg-amber-400/50 rounded-full blur-2xl animate-diya-glow pointer-events-none" />
      <div className="relative z-10 flex flex-col items-center animate-diya-flame drop-shadow-[0_0_18px_rgba(251,191,36,0.9)]">
        <svg width="56" height="84" viewBox="0 0 60 90" fill="none" aria-hidden="true">
          <path
            d="M30 0C30 0 55 35 55 60C55 76.5685 41.5685 90 25 90C18.4315 90 5 76.5685 5 60C5 35 30 0 30 0Z"
            fill="url(#diyaFlameGrad)"
          />
          <path
            d="M30 25C30 25 44 48 44 64C44 74 36 82 25 82C19 82 14 74 14 64C14 48 30 25 30 25Z"
            fill="url(#diyaInnerGrad)"
            className="animate-diya-glow"
          />
          <defs>
            <linearGradient id="diyaFlameGrad" x1="30" y1="0" x2="30" y2="90" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFBEB" />
              <stop offset="30%" stopColor="#FDE047" />
              <stop offset="65%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#DC2626" />
            </linearGradient>
            <linearGradient id="diyaInnerGrad" x1="30" y1="25" x2="30" y2="82" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="50%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
        </svg>
        <div className="w-1.5 h-3 bg-amber-900/70 rounded-t-sm -mt-1" />
      </div>
      <svg className="relative z-10 w-40 h-16 mt-1 drop-shadow-lg" viewBox="0 0 100 45" aria-hidden="true">
        <path d="M50 40C20 40 5 22 5 12C5 10 15 10 50 10C85 10 95 10 95 12C95 22 80 40 50 40Z" fill="#B45309" />
        <path d="M50 36C25 36 10 20 10 12C20 13 40 14 50 14C60 14 80 13 90 12C90 20 75 36 50 36Z" fill="#D97706" />
        <path d="M5 12C15 14 35 15 50 15C65 15 85 14 95 12C95 11 85 9 50 9C15 9 5 11 5 12Z" fill="#FBBF24" />
      </svg>
    </div>
  );
}
