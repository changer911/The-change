import type { ReactNode } from 'react';
import type { StickerRenderCtx } from './stickerTypes';

export function renderHypeSticker(id: string, { g, u }: StickerRenderCtx): ReactNode | null {
  switch (id) {
    case 'fire_hype':
      return (
        <g>
          <defs>
            <linearGradient id={g('outer')} x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="52%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#ea580c" />
            </linearGradient>
            <linearGradient id={g('mid')} x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>

          <ellipse cx="50" cy="87" rx="22" ry="5" fill="#431407" opacity="0.34" />
          <g className="stk-flame">
            <path
              d="M50 8 C62 27 80 36 80 59 C80 78 66 88 50 88 C34 88 20 78 20 59 C20 43 32 33 38 22 C40 33 45 35 46 28 C48 20 49 14 50 8 Z"
              fill={u('outer')}
              stroke="#431407"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path
              d="M50 30 C59 45 69 50 69 65 C69 77 60 85 50 85 C40 85 31 77 31 65 C31 53 40 45 50 30 Z"
              fill={u('mid')}
            />
            <path d="M50 53 C55 62 60 65 60 73 C60 79 55 83 50 83 C45 83 40 79 40 73 C40 65 45 62 50 53 Z" fill="#fffbeb" />
          </g>

          {/* Rising embers */}
          <circle className="stk-pop-float" cx="18" cy="30" r="3.8" fill="#fde047" />
          <circle className="stk-pop-float" style={{ animationDelay: '0.35s' }} cx="82" cy="24" r="4.4" fill="#fb923c" />
          <circle className="stk-pop-float" style={{ animationDelay: '0.7s' }} cx="74" cy="11" r="2.8" fill="#fef08a" />
          <circle className="stk-pop-float" style={{ animationDelay: '0.95s' }} cx="28" cy="14" r="2.4" fill="#9CFC33" />
        </g>
      );

    case 'gg_crown':
      return (
        <g>
          <defs>
            <linearGradient id={g('badge')} x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="#c084fc" />
              <stop offset="55%" stopColor="#9333ea" />
              <stop offset="100%" stopColor="#581c87" />
            </linearGradient>
            <linearGradient id={g('gold')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="55%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>

          <ellipse cx="50" cy="86" rx="26" ry="5" fill="#1e0a33" opacity="0.34" />
          <g className="stk-crown">
            <path d="M20 43 L12 19 L34 31 L50 10 L66 31 L88 19 L80 43 Z" fill={u('gold')} stroke="#3b2000" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="12" cy="17" r="4.2" fill="#fef08a" stroke="#3b2000" strokeWidth="2" />
            <circle cx="50" cy="9" r="4.8" fill="#9CFC33" stroke="#0d2618" strokeWidth="2" />
            <circle cx="88" cy="17" r="4.2" fill="#fef08a" stroke="#3b2000" strokeWidth="2" />
            <circle cx="34" cy="37" r="2.8" fill="#f43f5e" />
            <circle cx="50" cy="37" r="2.8" fill="#38bdf8" />
            <circle cx="66" cy="37" r="2.8" fill="#f43f5e" />
          </g>

          <g className="stk-body-bounce">
            <rect x="16" y="42" width="68" height="41" rx="18" fill={u('badge')} stroke="#240b3d" strokeWidth="3" />
            <path d="M24 47 H76" stroke="#f3e8ff" strokeWidth="2.5" strokeLinecap="round" opacity="0.45" />
            <text x="50" y="71" textAnchor="middle" fontSize="27" fontWeight="900" fill="#fef08a" stroke="#240b3d" strokeWidth="1.5" paintOrder="stroke fill" fontFamily="system-ui, sans-serif">
              GG
            </text>
          </g>

          <path className="stk-pop-float" d="M86 45 L88 51 L94 53 L88 55 L86 61 L84 55 L78 53 L84 51 Z" fill="#fde047" />
          <path className="stk-pop-float" style={{ animationDelay: '0.5s' }} d="M12 52 L14 56 L18 58 L14 60 L12 64 L10 60 L6 58 L10 56 Z" fill="#9CFC33" />
        </g>
      );

    case 'party_blob':
      return (
        <g>
          <defs>
            <linearGradient id={g('blob')} x1="15%" y1="10%" x2="85%" y2="95%">
              <stop offset="0%" stopColor="#e879f9" />
              <stop offset="55%" stopColor="#a855f7" />
              <stop offset="100%" stopColor="#6d28d9" />
            </linearGradient>
            <linearGradient id={g('hat')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f472b6" />
              <stop offset="100%" stopColor="#db2777" />
            </linearGradient>
          </defs>

          <ellipse cx="50" cy="86" rx="25" ry="5" fill="#1e0a33" opacity="0.3" />
          <g className="stk-groove">
            <path d="M22 72 C22 42 78 42 78 72 C78 85 22 85 22 72 Z" fill={u('blob')} stroke="#240b3d" strokeWidth="3" />
            <path d="M32 54 Q46 47 64 52" fill="none" stroke="#fae8ff" strokeWidth="2.8" strokeLinecap="round" opacity="0.52" />
            {/* Party hat with stripes */}
            <polygon points="34,49 52,14 70,49" fill={u('hat')} stroke="#240b3d" strokeWidth="2.8" strokeLinejoin="round" />
            <path d="M40 38 L64 36 M45 27 L58 26" stroke="#fde047" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="52" cy="12" r="5.5" fill="#fef08a" stroke="#240b3d" strokeWidth="2.2" />

            <ellipse cx="33" cy="67" rx="4.5" ry="2.4" fill="#fbcfe8" opacity="0.7" />
            <ellipse cx="67" cy="67" rx="4.5" ry="2.4" fill="#fbcfe8" opacity="0.7" />
            <circle cx="40" cy="60" r="4" fill="#1e0a33" />
            <circle cx="41.4" cy="58.6" r="1.4" fill="#ffffff" />
            <circle cx="60" cy="60" r="4" fill="#1e0a33" />
            <circle cx="61.4" cy="58.6" r="1.4" fill="#ffffff" />
            <path d="M42 68 Q50 77 58 68 Z" fill="#1e0a33" />
            <path d="M46 71 Q50 74.5 54 71" fill="#fb7185" />
          </g>

          <rect className="stk-pop-float" x="12" y="20" width="8" height="8" rx="2" transform="rotate(20 16 24)" fill="#38bdf8" stroke="#082f49" strokeWidth="1.5" />
          <circle className="stk-pop-float" style={{ animationDelay: '0.3s' }} cx="84" cy="22" r="4.5" fill="#9CFC33" stroke="#0d2618" strokeWidth="1.5" />
          <rect className="stk-pop-float" style={{ animationDelay: '0.6s' }} x="78" y="42" width="9" height="5" rx="2" transform="rotate(-25 82 44)" fill="#fde047" />
        </g>
      );

    case 'rocket_boom':
      return (
        <g>
          <defs>
            <linearGradient id={g('hull')} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="42%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
            <linearGradient id={g('nose')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f87171" />
              <stop offset="100%" stopColor="#dc2626" />
            </linearGradient>
            <radialGradient id={g('port')} cx="35%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#bae6fd" />
              <stop offset="100%" stopColor="#0284c7" />
            </radialGradient>
          </defs>

          <g className="stk-rocket">
            {/* Boost flame */}
            <path className="stk-flame" d="M38 66 H62 L50 93 Z" fill="#f97316" stroke="#431407" strokeWidth="2.2" strokeLinejoin="round" />
            <path className="stk-flame" d="M44 66 H56 L50 83 Z" fill="#fde047" />

            {/* Neon emerald fins */}
            <polygon points="34,50 17,68 34,66" fill="#9CFC33" stroke="#0d2618" strokeWidth="2.6" strokeLinejoin="round" />
            <polygon points="66,50 83,68 66,66" fill="#9CFC33" stroke="#0d2618" strokeWidth="2.6" strokeLinejoin="round" />

            {/* Sleek hull */}
            <path d="M50 8 C66 23 70 46 67 66 H33 C30 46 34 23 50 8 Z" fill={u('hull')} stroke="#0f172a" strokeWidth="3" strokeLinejoin="round" />
            <path d="M50 8 C58 16 62 24 63 31 H37 C38 24 42 16 50 8 Z" fill={u('nose')} stroke="#0f172a" strokeWidth="2.5" strokeLinejoin="round" />

            {/* Glass porthole */}
            <circle cx="50" cy="45" r="9.5" fill={u('port')} stroke="#0f172a" strokeWidth="2.8" />
            <path d="M45 41 Q49 38 54 41" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" opacity="0.8" />
          </g>

          <path className="stk-pop-float" d="M16 18 L18 22 L22 24 L18 26 L16 30 L14 26 L10 24 L14 22 Z" fill="#fde047" />
          <path className="stk-pop-float" style={{ animationDelay: '0.45s' }} d="M84 26 L86 30 L90 32 L86 34 L84 38 L82 34 L78 32 L82 30 Z" fill="#38bdf8" />
        </g>
      );

    case 'trophy_win':
      return (
        <g>
          <defs>
            <linearGradient id={g('cup')} x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="48%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
            <linearGradient id={g('base')} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#84cc16" />
              <stop offset="50%" stopColor="#9CFC33" />
              <stop offset="100%" stopColor="#65a30d" />
            </linearGradient>
          </defs>

          <path className="stk-pop-float" d="M16 20 L18.5 26 L24 28.5 L18.5 31 L16 37 L13.5 31 L8 28.5 L13.5 26 Z" fill="#9CFC33" />
          <path className="stk-pop-float" style={{ animationDelay: '0.4s' }} d="M84 16 L86.5 22 L92 24.5 L86.5 27 L84 33 L81.5 27 L76 24.5 L81.5 22 Z" fill="#fef08a" />

          <ellipse cx="50" cy="88" rx="22" ry="4.5" fill="#1e1400" opacity="0.34" />
          <g className="stk-trophy-hop">
            <path d="M29 27 C12 27 12 51 31 51" fill="none" stroke="#3b2000" strokeWidth="10.5" strokeLinecap="round" />
            <path d="M29 27 C12 27 12 51 31 51" fill="none" stroke="#f59e0b" strokeWidth="5.5" strokeLinecap="round" />
            <path d="M71 27 C88 27 88 51 69 51" fill="none" stroke="#3b2000" strokeWidth="10.5" strokeLinecap="round" />
            <path d="M71 27 C88 27 88 51 69 51" fill="none" stroke="#f59e0b" strokeWidth="5.5" strokeLinecap="round" />

            <path d="M26 19 H74 V44 C74 60 63 67 50 67 C37 67 26 60 26 44 Z" fill={u('cup')} stroke="#3b2000" strokeWidth="3" strokeLinejoin="round" />
            <path d="M33 25 V44" stroke="#fffbeb" strokeWidth="3.2" strokeLinecap="round" opacity="0.65" />
            <rect x="43" y="66" width="14" height="11" fill="#f59e0b" stroke="#3b2000" strokeWidth="2.6" />
            <rect x="30" y="76" width="40" height="12" rx="5" fill={u('base')} stroke="#0d2618" strokeWidth="2.8" />
            <text x="50" y="51" textAnchor="middle" fontSize="23" fontWeight="900" fill="#3b2000" fontFamily="system-ui, sans-serif">
              W
            </text>
          </g>
        </g>
      );

    case 'disco_fever':
      return (
        <g>
          <defs>
            <radialGradient id={g('orb')} cx="35%" cy="30%" r="68%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#64748b" />
            </radialGradient>
          </defs>

          {/* Radiant party light cones */}
          <polygon className="stk-wave-arc" points="50,52 4,14 26,6" fill="#f472b6" opacity="0.5" />
          <polygon className="stk-wave-arc" style={{ animationDelay: '0.25s' }} points="50,52 96,14 74,6" fill="#38bdf8" opacity="0.5" />
          <polygon className="stk-wave-arc" style={{ animationDelay: '0.5s' }} points="50,52 6,86 28,94" fill="#9CFC33" opacity="0.5" />
          <polygon className="stk-wave-arc" style={{ animationDelay: '0.75s' }} points="50,52 94,86 72,94" fill="#facc15" opacity="0.5" />

          <line x1="50" y1="3" x2="50" y2="23" stroke="#f8fafc" strokeWidth="3.2" strokeLinecap="round" />

          <g className="stk-disco-spin">
            <circle cx="50" cy="52" r="28" fill={u('orb')} stroke="#1e1b4b" strokeWidth="3" />
            <rect x="34" y="34" width="10.5" height="10.5" rx="2" fill="#f472b6" />
            <rect x="46" y="34" width="10.5" height="10.5" rx="2" fill="#38bdf8" />
            <rect x="58" y="34" width="9" height="10.5" rx="2" fill="#fde047" />
            <rect x="27" y="46.5" width="11" height="11" rx="2" fill="#9CFC33" />
            <rect x="39.5" y="46.5" width="12" height="11" rx="2" fill="#ffffff" />
            <rect x="53" y="46.5" width="12" height="11" rx="2" fill="#c084fc" />
            <rect x="66.5" y="46.5" width="7.5" height="11" rx="2" fill="#fb7185" />
            <rect x="34" y="59.5" width="10.5" height="10.5" rx="2" fill="#38bdf8" />
            <rect x="46" y="59.5" width="10.5" height="10.5" rx="2" fill="#facc15" />
            <rect x="58" y="59.5" width="9" height="10.5" rx="2" fill="#f472b6" />
          </g>

          <path className="stk-pop-float" d="M21 22 L23.5 28 L29 30.5 L23.5 33 L21 39 L18.5 33 L13 30.5 L18.5 28 Z" fill="#fef08a" />
          <path className="stk-pop-float" style={{ animationDelay: '0.45s' }} d="M81 62 L83.5 68 L89 70.5 L83.5 73 L81 79 L78.5 73 L73 70.5 L78.5 68 Z" fill="#9CFC33" />
        </g>
      );

    case 'confetti_cannon':
      return (
        <g>
          <defs>
            <linearGradient id={g('cone')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#facc15" />
              <stop offset="55%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#db2777" />
            </linearGradient>
          </defs>

          {/* Launched colorful confetti ribbons & foil stars */}
          <rect className="stk-confetti-shoot" x="44" y="34" width="9" height="5" rx="2" fill="#9CFC33" />
          <rect className="stk-confetti-shoot" style={{ animationDelay: '0.22s' }} x="56" y="28" width="8" height="8" rx="2" fill="#38bdf8" />
          <circle className="stk-confetti-shoot" style={{ animationDelay: '0.44s' }} cx="66" cy="40" r="4.5" fill="#f472b6" />
          <path className="stk-confetti-shoot" style={{ animationDelay: '0.66s' }} d="M48 20 L50 25 L55 27 L50 29 L48 34 L46 29 L41 27 L46 25 Z" fill="#fde047" />
          <rect className="stk-confetti-shoot" style={{ animationDelay: '0.88s' }} x="34" y="28" width="10" height="4.5" rx="2" fill="#c084fc" />
          <path d="M44 48 Q58 26 78 24" fill="none" stroke="#9CFC33" strokeWidth="3.2" strokeLinecap="round" className="stk-wave-arc" />
          <path d="M48 54 Q68 48 86 58" fill="none" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round" className="stk-wave-arc" style={{ animationDelay: '0.3s' }} />

          {/* Tilted party popper cone */}
          <g className="stk-body-bounce">
            <polygon points="10,82 28,36 60,68" fill={u('cone')} stroke="#240b3d" strokeWidth="3.2" strokeLinejoin="round" />
            <ellipse cx="44" cy="52" rx="22.6" ry="8.5" transform="rotate(45 44 52)" fill="#4c1d95" stroke="#240b3d" strokeWidth="2.8" />
            <path d="M22 54 L42 74" stroke="#fef08a" strokeWidth="4.2" strokeLinecap="round" />
            <path d="M16 68 L30 78" stroke="#38bdf8" strokeWidth="3.8" strokeLinecap="round" />
          </g>

          <g className="stk-pop-float" style={{ animationDelay: '0.3s' }}>
            <rect x="52" y="69" width="42" height="17" rx="8.5" fill="#a855f7" stroke="#240b3d" strokeWidth="2" />
            <text x="73" y="81" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#fef08a" fontFamily="system-ui, sans-serif">
              TADA!
            </text>
          </g>
        </g>
      );

    case 'goat_bolt':
      return (
        <g>
          <defs>
            <linearGradient id={g('bolt')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#d9f99d" />
              <stop offset="52%" stopColor="#9CFC33" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
            <linearGradient id={g('crest')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#312e81" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
          </defs>

          <g className="stk-bolt-pulse">
            {/* Hexagon badge crest */}
            <polygon points="50,6 88,26 88,68 50,88 12,68 12,26" fill={u('crest')} stroke="#9CFC33" strokeWidth="3.2" strokeLinejoin="round" />
            {/* Electric bolt centerpiece */}
            <polygon points="56,12 28,50 48,50 42,80 74,40 53,40" fill={u('bolt')} stroke="#092417" strokeWidth="2.8" strokeLinejoin="round" />
            <polygon points="52,20 35,45 48,45" fill="#ffffff" opacity="0.4" />
          </g>

          {/* Bold GOAT ribbon */}
          <g className="stk-banner-pop">
            <rect x="18" y="64" width="64" height="22" rx="11" fill="#fde047" stroke="#351c00" strokeWidth="2.8" />
            <text x="50" y="79.5" textAnchor="middle" fontSize="13.5" fontWeight="900" fill="#271700" fontFamily="system-ui, sans-serif">
              GOAT
            </text>
          </g>
          <path className="stk-pop-float" d="M84 14 L86 19 L91 21 L86 23 L84 28 L82 23 L77 21 L82 19 Z" fill="#fef08a" />
        </g>
      );

    case 'money_rain':
      return (
        <g>
          <defs>
            <linearGradient id={g('bill')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6ee7b7" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
            <radialGradient id={g('coin')} cx="35%" cy="30%" r="68%">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="58%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#d97706" />
            </radialGradient>
          </defs>

          {/* Falling emerald bills & gold coins */}
          <g className="stk-coin-rain">
            <rect x="10" y="14" width="24" height="13" rx="3" transform="rotate(-18 22 20)" fill={u('bill')} stroke="#052e16" strokeWidth="2" />
            <circle cx="22" cy="20" r="3" fill="#d1fae5" />
          </g>
          <g className="stk-coin-rain" style={{ animationDelay: '0.45s' }}>
            <rect x="66" y="10" width="24" height="13" rx="3" transform="rotate(20 78 16)" fill={u('bill')} stroke="#052e16" strokeWidth="2" />
            <circle cx="78" cy="16" r="3" fill="#d1fae5" />
          </g>
          <g className="stk-coin-rain" style={{ animationDelay: '0.8s' }}>
            <circle cx="80" cy="40" r="8" fill={u('coin')} stroke="#431407" strokeWidth="2" />
            <text x="80" y="43.5" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#431407" fontFamily="system-ui, sans-serif">
              $
            </text>
          </g>

          {/* Big glossy center coin emblem */}
          <g className="stk-body-bounce">
            <ellipse cx="50" cy="87" rx="22" ry="5" fill="#052e16" opacity="0.34" />
            <circle cx="48" cy="56" r="27" fill={u('coin')} stroke="#431407" strokeWidth="3.2" />
            <circle cx="48" cy="56" r="20.5" fill="none" stroke="#fef9c3" strokeWidth="2.4" strokeDasharray="4 3" opacity="0.8" />
            <text x="48" y="66.5" textAnchor="middle" fontSize="31" fontWeight="900" fill="#431407" fontFamily="system-ui, sans-serif">
              $
            </text>
          </g>
          <path className="stk-pop-float" d="M18 46 L20 51 L25 53 L20 55 L18 60 L16 55 L11 53 L16 51 Z" fill="#9CFC33" />
        </g>
      );

    default:
      return null;
  }
}
