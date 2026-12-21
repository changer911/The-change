import type { ReactNode } from 'react';
import type { StickerRenderCtx } from './stickerTypes';

export function renderGreetingsSticker(id: string, { g, u }: StickerRenderCtx): ReactNode | null {
  switch (id) {
    case 'wave_hi':
      return (
        <g>
          <defs>
            <linearGradient id={g('body')} x1="25%" y1="10%" x2="75%" y2="95%">
              <stop offset="0%" stopColor="#6ee7b7" />
              <stop offset="52%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#047857" />
            </linearGradient>
            <linearGradient id={g('belly')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#d1fae5" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#6ee7b7" stopOpacity="0.55" />
            </linearGradient>
            <linearGradient id={g('badge')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#d9f99d" />
              <stop offset="100%" stopColor="#84cc16" />
            </linearGradient>
            <linearGradient id={g('hand')} x1="20%" y1="0%" x2="80%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>

          {/* Soft floating HI! pill bubble */}
          <g className="stk-pop-float">
            <rect x="4" y="6" width="36" height="22" rx="11" fill={u('badge')} stroke="#0f2918" strokeWidth="2.6" />
            <path d="M24 27 L29 34 L32 26 Z" fill="#84cc16" stroke="#0f2918" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M12 10.5 H31" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
            <text x="22" y="21.5" textAnchor="middle" fontSize="12" fontWeight="900" fill="#0d2214" fontFamily="system-ui, sans-serif">
              HI!
            </text>
          </g>

          <g className="stk-body-bounce">
            {/* Soft contact shadow */}
            <ellipse cx="47" cy="87" rx="23" ry="5.5" fill="#062014" opacity="0.34" />

            {/* Sprout tuft */}
            <path d="M43 44 C40 33 51 31 51 43" fill="#a3e635" stroke="#0d2618" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M51 44 C54 35 63 37 57 46" fill="#34d399" stroke="#0d2618" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />

            {/* Left resting arm */}
            <ellipse cx="22" cy="68" rx="6.5" ry="10" transform="rotate(20 22 68)" fill={u('body')} stroke="#0d2618" strokeWidth="2.6" />

            {/* Rounded plush body */}
            <path d="M24 66 C24 41 70 41 70 66 L70 79 C70 86 24 86 24 79 Z" fill={u('body')} stroke="#0d2618" strokeWidth="3" strokeLinejoin="round" />
            {/* Specular forehead sheen */}
            <path d="M33 49 Q45 43 57 47" fill="none" stroke="#ecfdf5" strokeWidth="3.2" strokeLinecap="round" opacity="0.58" />
            {/* Soft belly patch */}
            <ellipse cx="47" cy="75" rx="14.5" ry="8" fill={u('belly')} />

            {/* Rosy blush cheeks */}
            <ellipse cx="34" cy="63" rx="5" ry="2.8" fill="#fb7185" opacity="0.72" />
            <ellipse cx="60" cy="63" rx="5" ry="2.8" fill="#fb7185" opacity="0.72" />

            {/* Blinking expressive eyes */}
            <g className="stk-blink">
              <circle cx="38" cy="56" r="4.4" fill="#0b1f14" />
              <circle cx="39.5" cy="54.3" r="1.6" fill="#ffffff" />
              <circle cx="36.8" cy="57.4" r="0.8" fill="#a7f3d0" />
              <circle cx="56" cy="56" r="4.4" fill="#0b1f14" />
              <circle cx="57.5" cy="54.3" r="1.6" fill="#ffffff" />
              <circle cx="54.8" cy="57.4" r="0.8" fill="#a7f3d0" />
            </g>

            {/* Friendly open grin */}
            <path d="M40 63 Q47 73 54 63 Z" fill="#0b1f14" stroke="#0b1f14" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M43.5 67.5 Q47 71.5 50.5 67.5 Q47 66 43.5 67.5 Z" fill="#fb7185" />

            {/* Waving right arm + expressive hand */}
            <g className="stk-hand-wave">
              <path d="M66 63 Q76 52 79 39" fill="none" stroke="#0d2618" strokeWidth="15" strokeLinecap="round" />
              <path d="M66 63 Q76 52 79 39" fill="none" stroke={u('body')} strokeWidth="10" strokeLinecap="round" />
              {/* Fingers */}
              <ellipse cx="74" cy="27" rx="2.6" ry="5.8" transform="rotate(-24 74 27)" fill={u('hand')} stroke="#351c00" strokeWidth="2.1" />
              <ellipse cx="79.5" cy="24" rx="2.6" ry="6.2" transform="rotate(-6 79.5 24)" fill={u('hand')} stroke="#351c00" strokeWidth="2.1" />
              <ellipse cx="85" cy="25.5" rx="2.5" ry="5.8" transform="rotate(14 85 25.5)" fill={u('hand')} stroke="#351c00" strokeWidth="2.1" />
              <ellipse cx="89.5" cy="31" rx="2.3" ry="4.8" transform="rotate(36 89.5 31)" fill={u('hand')} stroke="#351c00" strokeWidth="2.1" />
              <ellipse cx="71.5" cy="35" rx="2.7" ry="4.8" transform="rotate(-62 71.5 35)" fill={u('hand')} stroke="#351c00" strokeWidth="2.1" />
              {/* Palm */}
              <circle cx="80.5" cy="36" r="8.6" fill={u('hand')} stroke="#351c00" strokeWidth="2.5" />
              <path d="M76 32 Q80 29 84 32" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" opacity="0.6" />
            </g>
          </g>

          {/* Animated wave arcs & sparkle */}
          <g className="stk-wave-arc" stroke="#fef08a" strokeWidth="2.6" strokeLinecap="round" fill="none">
            <path d="M90 17 Q96 24 94 31" />
            <path d="M66 15 Q61 21 62 28" />
          </g>
          <path className="stk-pop-float" style={{ animationDelay: '0.35s' }} d="M12 41 L14 45 L18 47 L14 49 L12 53 L10 49 L6 47 L10 45 Z" fill="#fef08a" />
        </g>
      );

    case 'clap_hype':
      return (
        <g>
          <defs>
            <linearGradient id={g('handL')} x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="65%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
            <linearGradient id={g('handR')} x1="85%" y1="0%" x2="15%" y2="100%">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="60%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#ea580c" />
            </linearGradient>
          </defs>

          <ellipse cx="50" cy="86" rx="26" ry="5.5" fill="#1e1400" opacity="0.3" />

          {/* Impact rays & stars */}
          <g className="stk-wave-arc" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round">
            <line x1="50" y1="8" x2="50" y2="21" />
            <line x1="31" y1="15" x2="38" y2="25" />
            <line x1="69" y1="15" x2="62" y2="25" />
            <line x1="20" y1="29" x2="29" y2="33" stroke="#9CFC33" />
            <line x1="80" y1="29" x2="71" y2="33" stroke="#9CFC33" />
          </g>

          {/* Left palm */}
          <g className="stk-clap-l">
            <path
              d="M21 67 C18 57 22 44 27 33 C30 27 36 28 37 35 L42 29 C45 26 50 30 48 36 L48 64 C48 75 39 81 30 78 C25 76 22 72 21 67 Z"
              fill={u('handL')}
              stroke="#3b2000"
              strokeWidth="2.9"
              strokeLinejoin="round"
            />
            <path d="M29 45 Q31 54 31 64" fill="none" stroke="#d97706" strokeWidth="2.2" strokeLinecap="round" opacity="0.6" />
            <path d="M25 56 Q26 48 29 40" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
          </g>

          {/* Right palm */}
          <g className="stk-clap-r">
            <path
              d="M79 67 C82 57 78 44 73 33 C70 27 64 28 63 35 L58 29 C55 26 50 30 52 36 L52 64 C52 75 61 81 70 78 C75 76 78 72 79 67 Z"
              fill={u('handR')}
              stroke="#3b2000"
              strokeWidth="2.9"
              strokeLinejoin="round"
            />
            <path d="M71 45 Q69 54 69 64" fill="none" stroke="#d97706" strokeWidth="2.2" strokeLinecap="round" opacity="0.6" />
            <path d="M75 56 Q74 48 71 40" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
          </g>

          {/* Floating mini applause star */}
          <path className="stk-pop-float" d="M50 76 L52 81 L57 83 L52 85 L50 90 L48 85 L43 83 L48 81 Z" fill="#fef08a" />
        </g>
      );

    case 'salute_boss':
      return (
        <g>
          <defs>
            <linearGradient id={g('face')} x1="20%" y1="10%" x2="80%" y2="95%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="58%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#ea580c" />
            </linearGradient>
            <linearGradient id={g('cap')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#065f46" />
            </linearGradient>
            <linearGradient id={g('badge')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6ee7b7" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
          </defs>

          <g className="stk-pop-float">
            <rect x="4" y="6" width="40" height="20" rx="10" fill={u('badge')} stroke="#092417" strokeWidth="2.5" />
            <path d="M12 10.5 H36" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" opacity="0.6" />
            <text x="24" y="20" textAnchor="middle" fontSize="11" fontWeight="900" fill="#052013" fontFamily="system-ui, sans-serif">
              SIR!
            </text>
          </g>

          <g className="stk-body-bounce">
            <ellipse cx="48" cy="87" rx="22" ry="5" fill="#201100" opacity="0.32" />
            <circle cx="48" cy="58" r="27" fill={u('face')} stroke="#341900" strokeWidth="3" />
            {/* Specular curve */}
            <path d="M31 44 Q43 35 58 38" fill="none" stroke="#fef9c3" strokeWidth="3" strokeLinecap="round" opacity="0.6" />

            {/* Crisp emerald officer cap */}
            <path d="M21 46 C25 28 71 28 75 46 Z" fill={u('cap')} stroke="#092417" strokeWidth="2.8" strokeLinejoin="round" />
            <path d="M19 46 Q48 41 77 46 Q48 51 19 46 Z" fill="#0f2f1f" stroke="#092417" strokeWidth="2.2" />
            <circle cx="48" cy="38" r="4" fill="#fde047" stroke="#092417" strokeWidth="1.8" />

            {/* Determined brows & eyes */}
            <path d="M31 50 L43 52" stroke="#341900" strokeWidth="3" strokeLinecap="round" />
            <path d="M53 52 L65 50" stroke="#341900" strokeWidth="3" strokeLinecap="round" />
            <g className="stk-blink">
              <circle cx="38" cy="58" r="4" fill="#2a1400" />
              <circle cx="39.3" cy="56.5" r="1.4" fill="#ffffff" />
              <circle cx="58" cy="58" r="4" fill="#2a1400" />
              <circle cx="59.3" cy="56.5" r="1.4" fill="#ffffff" />
            </g>
            {/* Proud grin */}
            <path d="M39 70 Q48 75 57 69" fill="none" stroke="#341900" strokeWidth="3" strokeLinecap="round" />

            {/* Saluting hand */}
            <g className="stk-salute">
              <path d="M63 69 Q80 58 77 44" fill="none" stroke="#341900" strokeWidth="14" strokeLinecap="round" />
              <path d="M63 69 Q80 58 77 44" fill="none" stroke="#f59e0b" strokeWidth="9" strokeLinecap="round" />
              <path d="M60 44 L86 35 L89 45 L62 53 Z" fill={u('face')} stroke="#341900" strokeWidth="2.6" strokeLinejoin="round" />
              <line x1="67" y1="45" x2="82" y2="40" stroke="#b45309" strokeWidth="1.7" strokeLinecap="round" />
            </g>
          </g>

          <path className="stk-pop-float" style={{ animationDelay: '0.45s' }} d="M84 14 L86.5 20 L92 22.5 L86.5 25 L84 31 L81.5 25 L76 22.5 L81.5 20 Z" fill="#9CFC33" stroke="#092417" strokeWidth="1.5" strokeLinejoin="round" />
        </g>
      );

    case 'hug_warm':
      return (
        <g>
          <defs>
            <linearGradient id={g('pink')} x1="15%" y1="10%" x2="85%" y2="95%">
              <stop offset="0%" stopColor="#fda4af" />
              <stop offset="55%" stopColor="#fb7185" />
              <stop offset="100%" stopColor="#e11d48" />
            </linearGradient>
            <linearGradient id={g('gold')} x1="15%" y1="10%" x2="85%" y2="95%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="55%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>

          <ellipse cx="50" cy="84" rx="34" ry="5.5" fill="#2d0a16" opacity="0.28" />

          <g className="stk-hug-squeeze">
            <circle cx="36" cy="58" r="22.5" fill={u('pink')} stroke="#3b0918" strokeWidth="2.9" />
            <circle cx="64" cy="58" r="22.5" fill={u('gold')} stroke="#381d00" strokeWidth="2.9" />
            <path d="M24 44 Q32 39 41 42" fill="none" stroke="#fff1f2" strokeWidth="2.6" strokeLinecap="round" opacity="0.6" />
            <path d="M58 42 Q66 39 74 44" fill="none" stroke="#fef9c3" strokeWidth="2.6" strokeLinecap="round" opacity="0.6" />

            {/* Left blob cozy happy face */}
            <ellipse cx="26" cy="60" rx="3.8" ry="2.2" fill="#ffe4e6" opacity="0.7" />
            <path d="M25 54 Q29.5 49 34 54" fill="none" stroke="#3b0918" strokeWidth="2.7" strokeLinecap="round" />
            <path d="M38 54 Q42.5 49 47 54" fill="none" stroke="#3b0918" strokeWidth="2.7" strokeLinecap="round" />
            <path d="M32 63 Q37 68 42 63" fill="none" stroke="#3b0918" strokeWidth="2.5" strokeLinecap="round" />

            {/* Right blob cozy happy face */}
            <ellipse cx="74" cy="60" rx="3.8" ry="2.2" fill="#fb7185" opacity="0.55" />
            <path d="M54 54 Q58.5 49 63 54" fill="none" stroke="#381d00" strokeWidth="2.7" strokeLinecap="round" />
            <path d="M67 54 Q71.5 49 76 54" fill="none" stroke="#381d00" strokeWidth="2.7" strokeLinecap="round" />
            <path d="M60 63 Q65 68 70 63" fill="none" stroke="#381d00" strokeWidth="2.5" strokeLinecap="round" />

            {/* Wrapping hug arms with outlines */}
            <path d="M18 62 C30 78 48 76 59 64" fill="none" stroke="#3b0918" strokeWidth="11.5" strokeLinecap="round" />
            <path d="M18 62 C30 78 48 76 59 64" fill="none" stroke="#f43f5e" strokeWidth="6.8" strokeLinecap="round" />
            <path d="M82 62 C70 78 52 76 41 64" fill="none" stroke="#381d00" strokeWidth="11.5" strokeLinecap="round" />
            <path d="M82 62 C70 78 52 76 41 64" fill="none" stroke="#facc15" strokeWidth="6.8" strokeLinecap="round" />
          </g>

          {/* Rising glossy hearts */}
          <path className="stk-heart-rise" d="M50 25 C50 19 42 19 42 26 C42 32 50 37 50 37 C50 37 58 32 58 26 C58 19 50 19 50 25 Z" fill="#f43f5e" stroke="#3b0918" strokeWidth="2" />
          <path className="stk-heart-rise" style={{ animationDelay: '0.6s' }} d="M23 28 C23 24 17 24 17 29 C17 33 23 36 23 36 C23 36 29 33 29 29 C29 24 23 24 23 28 Z" fill="#fda4af" />
          <path className="stk-heart-rise" style={{ animationDelay: '1.1s' }} d="M77 24 C77 20 71 20 71 25 C71 29 77 32 77 32 C77 32 83 29 83 25 C83 20 77 20 77 24 Z" fill="#f472b6" />
        </g>
      );

    case 'welcome_banner':
      return (
        <g>
          <defs>
            <linearGradient id={g('ribbon')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="55%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
            <linearGradient id={g('tail')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
          </defs>

          <rect className="stk-pop-float" x="12" y="18" width="9" height="9" rx="2.5" transform="rotate(24 16 22)" fill="#9CFC33" stroke="#0d2618" strokeWidth="1.8" />
          <circle className="stk-pop-float" style={{ animationDelay: '0.35s' }} cx="84" cy="19" r="5" fill="#f472b6" stroke="#310918" strokeWidth="1.8" />
          <path className="stk-pop-float" style={{ animationDelay: '0.7s' }} d="M50 7 L53.5 15.5 L62.5 15.5 L55.5 21 L58 29.5 L50 24.5 L42 29.5 L44.5 21 L37.5 15.5 L46.5 15.5 Z" fill="#fde047" stroke="#3b2600" strokeWidth="2.2" strokeLinejoin="round" />

          <g className="stk-banner-pop">
            <polygon points="5,45 22,38 22,68 5,62 12,53.5" fill={u('tail')} stroke="#082f49" strokeWidth="2.5" strokeLinejoin="round" />
            <polygon points="95,45 78,38 78,68 95,62 88,53.5" fill={u('tail')} stroke="#082f49" strokeWidth="2.5" strokeLinejoin="round" />
            <rect x="16" y="34" width="68" height="36" rx="12" fill={u('ribbon')} stroke="#351f00" strokeWidth="3" />
            <rect x="20" y="38" width="60" height="28" rx="9" fill="none" stroke="#fffbeb" strokeWidth="1.6" opacity="0.6" />
            <text x="50" y="57" textAnchor="middle" fontSize="13.2" fontWeight="900" fill="#271700" fontFamily="system-ui, sans-serif">
              WELCOME
            </text>
          </g>

          <rect className="stk-pop-float" style={{ animationDelay: '0.2s' }} x="34" y="74" width="32" height="16" rx="8" fill="#9CFC33" stroke="#0d2618" strokeWidth="2" />
          <text className="stk-pop-float" style={{ animationDelay: '0.2s' }} x="50" y="85.5" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#0d2618" fontFamily="system-ui, sans-serif">
            IN!
          </text>
        </g>
      );

    case 'high_five':
      return (
        <g>
          <defs>
            <linearGradient id={g('hL')} x1="10%" y1="0%" x2="90%" y2="100%">
              <stop offset="0%" stopColor="#6ee7b7" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
            <linearGradient id={g('hR')} x1="90%" y1="0%" x2="10%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>

          {/* Golden slap impact burst */}
          <g className="stk-bonk-burst">
            <polygon points="50,6 54,19 67,12 58,24 72,29 57,30 50,42 43,30 28,29 42,24 33,12 46,19" fill="#fde047" stroke="#3b2000" strokeWidth="2" strokeLinejoin="round" />
            <circle cx="50" cy="24" r="5" fill="#ffffff" />
          </g>

          {/* Left high-five hand */}
          <g className="stk-highfive-l">
            <path d="M18 76 C12 63 14 47 22 33 C25 27 32 28 33 36 L37 25 C40 20 47 24 45 32 L47 58 C48 72 40 82 28 81 C22 81 19 79 18 76 Z" fill={u('hL')} stroke="#092417" strokeWidth="2.9" strokeLinejoin="round" />
            <path d="M22 50 L27 37" stroke="#d1fae5" strokeWidth="2.2" strokeLinecap="round" opacity="0.65" />
          </g>

          {/* Right high-five hand */}
          <g className="stk-highfive-r">
            <path d="M82 76 C88 63 86 47 78 33 C75 27 68 28 67 36 L63 25 C60 20 53 24 55 32 L53 58 C52 72 60 82 72 81 C78 81 81 79 82 76 Z" fill={u('hR')} stroke="#3b2000" strokeWidth="2.9" strokeLinejoin="round" />
            <path d="M78 50 L73 37" stroke="#fef9c3" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
          </g>

          <g className="stk-pop-float" style={{ animationDelay: '0.2s' }}>
            <rect x="27" y="75" width="46" height="17" rx="8.5" fill="#a855f7" stroke="#1e0a33" strokeWidth="2.2" />
            <text x="50" y="87" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#fef08a" fontFamily="system-ui, sans-serif">
              UP TOP!
            </text>
          </g>
        </g>
      );

    case 'peeking_hi':
      return (
        <g>
          <defs>
            <linearGradient id={g('buddy')} x1="15%" y1="10%" x2="85%" y2="95%">
              <stop offset="0%" stopColor="#6ee7b7" />
              <stop offset="55%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#047857" />
            </linearGradient>
            <linearGradient id={g('wall')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#c4b5fd" />
              <stop offset="100%" stopColor="#6d28d9" />
            </linearGradient>
          </defs>

          {/* Peeking cute buddy sliding in from behind edge */}
          <g className="stk-peek">
            <circle cx="52" cy="54" r="26" fill={u('buddy')} stroke="#092417" strokeWidth="3" />
            <path d="M36 39 Q50 30 65 37" fill="none" stroke="#d1fae5" strokeWidth="3" strokeLinecap="round" opacity="0.6" />
            {/* Cute cat-like rounded ears */}
            <polygon points="36,34 32,16 48,28" fill={u('buddy')} stroke="#092417" strokeWidth="2.8" strokeLinejoin="round" />
            <polygon points="38,31 36,22 44,28" fill="#a7f3d0" />
            <polygon points="66,34 72,17 56,28" fill={u('buddy')} stroke="#092417" strokeWidth="2.8" strokeLinejoin="round" />
            <polygon points="64,31 67,22 59,28" fill="#a7f3d0" />

            {/* Shy rosy cheeks */}
            <ellipse cx="42" cy="60" rx="5" ry="2.8" fill="#fb7185" opacity="0.72" />
            <ellipse cx="66" cy="60" rx="5" ry="2.8" fill="#fb7185" opacity="0.72" />

            {/* Big sparkling eyes */}
            <g className="stk-blink">
              <circle cx="46" cy="51" r="5" fill="#092417" />
              <circle cx="47.8" cy="49" r="1.9" fill="#ffffff" />
              <circle cx="63" cy="51" r="5" fill="#092417" />
              <circle cx="64.8" cy="49" r="1.9" fill="#ffffff" />
            </g>

            {/* Sweet cat smile */}
            <path d="M49 61 Q52 65 55 61 Q58 65 61 61" fill="none" stroke="#092417" strokeWidth="2.4" strokeLinecap="round" />

            {/* Little waving paw */}
            <g className="stk-hand-wave">
              <ellipse cx="81" cy="58" rx="7.5" ry="9" fill="#fde047" stroke="#351c00" strokeWidth="2.4" />
              <circle cx="77" cy="50" r="2.2" fill="#fde047" stroke="#351c00" strokeWidth="1.6" />
              <circle cx="82" cy="48.5" r="2.2" fill="#fde047" stroke="#351c00" strokeWidth="1.6" />
              <circle cx="86.5" cy="51" r="2.1" fill="#fde047" stroke="#351c00" strokeWidth="1.6" />
            </g>
          </g>

          {/* Left wall / doorframe card they peek behind */}
          <rect x="8" y="20" width="22" height="68" rx="8" fill={u('wall')} stroke="#1e0a33" strokeWidth="3" />
          <line x1="15" y1="28" x2="15" y2="80" stroke="#ede9fe" strokeWidth="2.5" strokeLinecap="round" opacity="0.45" />
          {/* Little gripping paws on the wall edge */}
          <ellipse cx="30" cy="47" rx="5.5" ry="4.5" fill="#a7f3d0" stroke="#092417" strokeWidth="2.2" />
          <ellipse cx="30" cy="69" rx="5.5" ry="4.5" fill="#a7f3d0" stroke="#092417" strokeWidth="2.2" />

          {/* Tiny speech note */}
          <g className="stk-pop-float">
            <rect x="52" y="6" width="38" height="17" rx="8.5" fill="#fef08a" stroke="#351c00" strokeWidth="2" />
            <text x="71" y="18" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#2b1700" fontFamily="system-ui, sans-serif">
              PSST!
            </text>
          </g>
        </g>
      );

    case 'gm_sun':
      return (
        <g>
          <defs>
            <radialGradient id={g('sun')} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="55%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#f97316" />
            </radialGradient>
            <linearGradient id={g('cloud')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#dbeafe" />
            </linearGradient>
          </defs>

          {/* Spinning golden sun halo rays */}
          <g className="stk-sun-spin">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <polygon
                key={deg}
                points="50,6 44,21 56,21"
                fill="#fde047"
                stroke="#431407"
                strokeWidth="1.9"
                strokeLinejoin="round"
                transform={`rotate(${deg} 50 48)`}
              />
            ))}
          </g>

          {/* Rising cheerful sun character */}
          <g className="stk-sun-rise">
            <circle cx="50" cy="48" r="24" fill={u('sun')} stroke="#431407" strokeWidth="3" />
            <path d="M35 37 Q46 28 60 32" fill="none" stroke="#fffbeb" strokeWidth="3" strokeLinecap="round" opacity="0.65" />
            <ellipse cx="36" cy="52" rx="4.5" ry="2.6" fill="#fb7185" opacity="0.68" />
            <ellipse cx="64" cy="52" rx="4.5" ry="2.6" fill="#fb7185" opacity="0.68" />
            <path d="M37 45 Q41.5 39 46 45" fill="none" stroke="#431407" strokeWidth="3" strokeLinecap="round" />
            <path d="M54 45 Q58.5 39 63 45" fill="none" stroke="#431407" strokeWidth="3" strokeLinecap="round" />
            <path d="M41 53 Q50 63 59 53" fill="#431407" stroke="#431407" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M45 57 Q50 61 55 57" fill="#fb7185" />
          </g>

          {/* Fluffy clouds across horizon */}
          <path
            d="M14 78 C8 78 6 69 13 66 C14 58 26 56 32 62 C38 56 50 58 53 65 C60 58 72 59 75 66 C86 64 92 73 84 80 C82 82 78 83 74 83 H20 C17 83 15 81 14 78 Z"
            fill={u('cloud')}
            stroke="#1e3a5f"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <text x="50" y="77" textAnchor="middle" fontSize="14.5" fontWeight="900" fill="#ea580c" stroke="#431407" strokeWidth="0.6" fontFamily="system-ui, sans-serif">
            GM!
          </text>
          <path className="stk-pop-float" d="M16 18 L18 23 L23 25 L18 27 L16 32 L14 27 L9 25 L14 23 Z" fill="#fef08a" />
          <path className="stk-pop-float" style={{ animationDelay: '0.5s' }} d="M84 16 L86 20 L90 22 L86 24 L84 28 L82 24 L78 22 L82 20 Z" fill="#9CFC33" />
        </g>
      );

    default:
      return null;
  }
}
