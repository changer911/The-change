import type { ReactNode } from 'react';
import type { StickerRenderCtx } from './stickerTypes';

export function renderVibesSticker(id: string, { g, u }: StickerRenderCtx): ReactNode | null {
  switch (id) {
    case 'heart_eyes':
      return (
        <g>
          <defs>
            <radialGradient id={g('face')} cx="35%" cy="28%" r="70%">
              <stop offset="0%" stopColor="#fecdd3" />
              <stop offset="56%" stopColor="#fb7185" />
              <stop offset="100%" stopColor="#e11d48" />
            </radialGradient>
          </defs>

          <ellipse cx="50" cy="87" rx="22" ry="5" fill="#310913" opacity="0.28" />
          <g className="stk-body-bounce">
            <circle cx="50" cy="55" r="30" fill={u('face')} stroke="#3b0918" strokeWidth="3" />
            <path d="M31 39 Q46 29 63 34" fill="none" stroke="#fff1f2" strokeWidth="3" strokeLinecap="round" opacity="0.62" />
            <ellipse cx="34" cy="60" rx="5.2" ry="3" fill="#ffe4e6" opacity="0.68" />
            <ellipse cx="66" cy="60" rx="5.2" ry="3" fill="#ffe4e6" opacity="0.68" />

            {/* Glossy heart eyes */}
            <path d="M38 43 C38 37 29.5 37 29.5 44.5 C29.5 49.5 38 54 38 54 C38 54 46.5 49.5 46.5 44.5 C46.5 37 38 37 38 43 Z" fill="#fff1f2" stroke="#3b0918" strokeWidth="2.1" />
            <path d="M62 43 C62 37 53.5 37 53.5 44.5 C53.5 49.5 62 54 62 54 C62 54 70.5 49.5 70.5 44.5 C70.5 37 62 37 62 43 Z" fill="#fff1f2" stroke="#3b0918" strokeWidth="2.1" />
            <path d="M39 63 Q50 74 61 63" fill="none" stroke="#3b0918" strokeWidth="3.2" strokeLinecap="round" />
          </g>

          <path className="stk-heart-rise" d="M21 29 C21 24 14 24 14 30 C14 35 21 39 21 39 C21 39 28 35 28 30 C28 24 21 24 21 29 Z" fill="#f43f5e" stroke="#3b0918" strokeWidth="1.6" />
          <path className="stk-heart-rise" style={{ animationDelay: '0.55s' }} d="M79 23 C79 18 72 18 72 24 C72 29 79 33 79 33 C79 33 86 29 86 24 C86 18 79 18 79 23 Z" fill="#f472b6" />
          <path className="stk-heart-rise" style={{ animationDelay: '1.05s' }} d="M51 12 C51 8 46 8 46 13 C46 17 51 20 51 20 C51 20 56 17 56 13 C56 8 51 8 51 12 Z" fill="#fda4af" />
        </g>
      );

    case 'cool_shades':
      return (
        <g>
          <defs>
            <radialGradient id={g('face')} cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#a5f3fc" />
              <stop offset="56%" stopColor="#22d3ee" />
              <stop offset="100%" stopColor="#0284c7" />
            </radialGradient>
            <linearGradient id={g('lens')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#020617" />
            </linearGradient>
          </defs>

          <ellipse cx="50" cy="87" rx="22" ry="5" fill="#082f49" opacity="0.32" />
          <g className="stk-body-bounce">
            <circle cx="50" cy="53" r="30.5" fill={u('face')} stroke="#082f49" strokeWidth="3" />
            <path d="M31 37 Q46 27 62 32" fill="none" stroke="#ecfeff" strokeWidth="3" strokeLinecap="round" opacity="0.65" />
            <path d="M35 64 Q50 74 65 62" fill="none" stroke="#082f49" strokeWidth="3.5" strokeLinecap="round" />

            {/* Deal-with-it shades dropping smoothly */}
            <g className="stk-shades">
              <rect x="19" y="39" width="27" height="15" rx="4.5" fill={u('lens')} stroke="#020617" strokeWidth="1.8" />
              <rect x="54" y="39" width="27" height="15" rx="4.5" fill={u('lens')} stroke="#020617" strokeWidth="1.8" />
              <rect x="44" y="42" width="12" height="5.5" fill="#0f172a" />
              <line x1="25" y1="42" x2="31" y2="51" stroke="#e2e8f0" strokeWidth="2.6" strokeLinecap="round" opacity="0.85" />
              <line x1="60" y1="42" x2="66" y2="51" stroke="#e2e8f0" strokeWidth="2.6" strokeLinecap="round" opacity="0.85" />
            </g>

            <path className="stk-pop-float" d="M84 26 L86 32 L92 34 L86 36 L84 42 L82 36 L76 34 L82 32 Z" fill="#fef08a" />
          </g>
        </g>
      );

    case 'dance_vibe':
      return (
        <g>
          <defs>
            <linearGradient id={g('head')} x1="15%" y1="10%" x2="85%" y2="95%">
              <stop offset="0%" stopColor="#ddd6fe" />
              <stop offset="56%" stopColor="#a78bfa" />
              <stop offset="100%" stopColor="#6d28d9" />
            </linearGradient>
            <linearGradient id={g('cup')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#d9f99d" />
              <stop offset="100%" stopColor="#4ade80" />
            </linearGradient>
          </defs>

          <ellipse cx="50" cy="87" rx="22" ry="5" fill="#1e1b4b" opacity="0.3" />
          <g className="stk-groove">
            <path d="M21 50 C21 22 79 22 79 50" fill="none" stroke="#0f172a" strokeWidth="7.5" strokeLinecap="round" />
            <path d="M25 46 C26 26 74 26 75 46" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" opacity="0.55" />

            <circle cx="50" cy="56" r="26" fill={u('head')} stroke="#1e1b4b" strokeWidth="3" />
            <path d="M36 42 Q49 35 62 39" fill="none" stroke="#f5f3ff" strokeWidth="2.8" strokeLinecap="round" opacity="0.55" />

            {/* Neon emerald ear cups */}
            <rect x="14" y="45" width="12.5" height="24" rx="6" fill={u('cup')} stroke="#0f172a" strokeWidth="2.7" />
            <rect x="73.5" y="45" width="12.5" height="24" rx="6" fill={u('cup')} stroke="#0f172a" strokeWidth="2.7" />

            <ellipse cx="35" cy="60" rx="4.2" ry="2.2" fill="#f472b6" opacity="0.6" />
            <ellipse cx="65" cy="60" rx="4.2" ry="2.2" fill="#f472b6" opacity="0.6" />
            <path d="M35 53 Q40.5 47 46 53" fill="none" stroke="#1e1b4b" strokeWidth="3.1" strokeLinecap="round" />
            <path d="M54 53 Q59.5 47 65 53" fill="none" stroke="#1e1b4b" strokeWidth="3.1" strokeLinecap="round" />
            <path d="M41 64 Q50 72 59 64" fill="none" stroke="#1e1b4b" strokeWidth="3" strokeLinecap="round" />
          </g>

          <text className="stk-pop-float" x="12" y="25" fontSize="17" fontWeight="900" fill="#fde047">♪</text>
          <text className="stk-pop-float" style={{ animationDelay: '0.5s' }} x="81" y="27" fontSize="19" fontWeight="900" fill="#f472b6">♫</text>
        </g>
      );

    case 'sleepy_zzz':
      return (
        <g>
          <defs>
            <radialGradient id={g('face')} cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#c7d2fe" />
              <stop offset="56%" stopColor="#818cf8" />
              <stop offset="100%" stopColor="#4338ca" />
            </radialGradient>
          </defs>

          <ellipse cx="46" cy="87" rx="22" ry="5" fill="#1e1b4b" opacity="0.32" />
          <g className="stk-body-bounce">
            <circle cx="46" cy="58" r="28" fill={u('face')} stroke="#1e1b4b" strokeWidth="3" />
            <path d="M29 42 Q43 34 57 38" fill="none" stroke="#eef2ff" strokeWidth="2.8" strokeLinecap="round" opacity="0.58" />

            {/* Cozy nightcap */}
            <path d="M22 44 C26 22 50 18 68 38 C52 34 36 37 22 44 Z" fill="#1e1b4b" stroke="#0f172a" strokeWidth="2.4" strokeLinejoin="round" />
            <circle cx="20" cy="24" r="5" fill="#fde047" stroke="#351c00" strokeWidth="1.8" />
            <path d="M26 30 Q20 28 20 24" fill="none" stroke="#1e1b4b" strokeWidth="5" strokeLinecap="round" />

            <path d="M30 57 Q36 62 42 57" fill="none" stroke="#1e1b4b" strokeWidth="3.1" strokeLinecap="round" />
            <path d="M50 57 Q56 62 62 57" fill="none" stroke="#1e1b4b" strokeWidth="3.1" strokeLinecap="round" />
            <circle cx="46" cy="69" r="4.6" fill="#1e1b4b" />
          </g>

          <text className="stk-zzz" x="63" y="42" fontSize="15" fontWeight="900" fill="#eef2ff" stroke="#1e1b4b" strokeWidth="0.8">Z</text>
          <text className="stk-zzz" style={{ animationDelay: '0.6s' }} x="73" y="30" fontSize="13" fontWeight="900" fill="#c7d2fe">z</text>
          <text className="stk-zzz" style={{ animationDelay: '1.2s' }} x="82" y="19" fontSize="10.5" fontWeight="900" fill="#a5b4fc">z</text>
        </g>
      );

    case 'cat_bongo':
      return (
        <g>
          <defs>
            <linearGradient id={g('cat')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#e2e8f0" />
            </linearGradient>
            <linearGradient id={g('drumL')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#f0abfc" />
              <stop offset="100%" stopColor="#c026d3" />
            </linearGradient>
            <linearGradient id={g('drumR')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#7dd3fc" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
          </defs>

          <text className="stk-pop-float" x="15" y="23" fontSize="15" fontWeight="900" fill="#e879f9">♪</text>
          <text className="stk-pop-float" style={{ animationDelay: '0.4s' }} x="81" y="21" fontSize="15" fontWeight="900" fill="#9CFC33">♫</text>

          {/* Cute white bongo cat head */}
          <polygon points="27,45 23,16 46,31" fill={u('cat')} stroke="#1e1b4b" strokeWidth="3" strokeLinejoin="round" />
          <polygon points="30,40 27,23 41,32" fill="#fbcfe8" />
          <polygon points="73,45 77,16 54,31" fill={u('cat')} stroke="#1e1b4b" strokeWidth="3" strokeLinejoin="round" />
          <polygon points="70,40 73,23 59,32" fill="#fbcfe8" />

          <path d="M23 62 C23 28 77 28 77 62 Z" fill={u('cat')} stroke="#1e1b4b" strokeWidth="3" />
          <ellipse cx="32" cy="54" rx="4.2" ry="2.2" fill="#fda4af" opacity="0.7" />
          <ellipse cx="68" cy="54" rx="4.2" ry="2.2" fill="#fda4af" opacity="0.7" />
          <circle cx="40" cy="48" r="4" fill="#1e1b4b" />
          <circle cx="41.2" cy="46.8" r="1.3" fill="#ffffff" />
          <circle cx="60" cy="48" r="4" fill="#1e1b4b" />
          <circle cx="61.2" cy="46.8" r="1.3" fill="#ffffff" />
          <path d="M44 54.5 Q47 58.5 50 54.5 Q53 58.5 56 54.5" fill="none" stroke="#1e1b4b" strokeWidth="2.6" strokeLinecap="round" />

          {/* Desk surface */}
          <rect x="6" y="63" width="88" height="10" rx="5" fill="#1e293b" stroke="#0f172a" strokeWidth="2.2" />

          {/* Two vibrant drums */}
          <rect x="17" y="73" width="29" height="13" rx="4.5" fill={u('drumL')} stroke="#3b0764" strokeWidth="2.5" />
          <ellipse cx="31.5" cy="73" rx="14.5" ry="7.5" fill="#f5d0fe" stroke="#3b0764" strokeWidth="2.5" />
          <rect x="54" y="73" width="29" height="13" rx="4.5" fill={u('drumR')} stroke="#082f49" strokeWidth="2.5" />
          <ellipse cx="68.5" cy="73" rx="14.5" ry="7.5" fill="#bae6fd" stroke="#082f49" strokeWidth="2.5" />

          {/* Slapping paws */}
          <g className="stk-bongo-l">
            <ellipse cx="32" cy="58" rx="9.5" ry="7" fill="#ffffff" stroke="#1e1b4b" strokeWidth="2.8" />
            <ellipse cx="32" cy="60" rx="4" ry="2.2" fill="#fbcfe8" />
          </g>
          <g className="stk-bongo-r">
            <ellipse cx="68" cy="58" rx="9.5" ry="7" fill="#ffffff" stroke="#1e1b4b" strokeWidth="2.8" />
            <ellipse cx="68" cy="60" rx="4" ry="2.2" fill="#fbcfe8" />
          </g>
        </g>
      );

    case 'coffee_chill':
      return (
        <g>
          <defs>
            <linearGradient id={g('mug')} x1="10%" y1="0%" x2="90%" y2="100%">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="52%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>

          <path className="stk-steam" d="M35 35 Q30 25 37 14" fill="none" stroke="#fef3c7" strokeWidth="3.6" strokeLinecap="round" />
          <path className="stk-steam" style={{ animationDelay: '0.45s' }} d="M49 31 Q55 21 48 10" fill="none" stroke="#fde68a" strokeWidth="3.6" strokeLinecap="round" />
          <path className="stk-steam" style={{ animationDelay: '0.9s' }} d="M63 35 Q58 25 65 14" fill="none" stroke="#fef3c7" strokeWidth="3.6" strokeLinecap="round" />

          <ellipse cx="48" cy="87" rx="24" ry="5" fill="#451a03" opacity="0.32" />
          <g className="stk-body-bounce">
            <path d="M72 48 C89 48 89 73 70 73" fill="none" stroke="#451a03" strokeWidth="12" strokeLinecap="round" />
            <path d="M72 48 C89 48 89 73 70 73" fill="none" stroke="#f59e0b" strokeWidth="6.8" strokeLinecap="round" />

            <rect x="21" y="40" width="54" height="44" rx="14" fill={u('mug')} stroke="#451a03" strokeWidth="3" />
            <path d="M27 49 V74" stroke="#fffbeb" strokeWidth="3" strokeLinecap="round" opacity="0.52" />
            <ellipse cx="48" cy="43" rx="22" ry="6" fill="#78350f" stroke="#451a03" strokeWidth="2.4" />
            <path d="M40 43 Q48 39 56 43" fill="none" stroke="#d97706" strokeWidth="2" strokeLinecap="round" opacity="0.7" />

            <ellipse cx="32" cy="67" rx="4.2" ry="2.3" fill="#fb7185" opacity="0.68" />
            <ellipse cx="64" cy="67" rx="4.2" ry="2.3" fill="#fb7185" opacity="0.68" />
            <path d="M34 61 Q39.5 55 45 61" fill="none" stroke="#451a03" strokeWidth="3" strokeLinecap="round" />
            <path d="M51 61 Q56.5 55 62 61" fill="none" stroke="#451a03" strokeWidth="3" strokeLinecap="round" />
            <path d="M43 69 Q48 74 53 69" fill="none" stroke="#451a03" strokeWidth="2.7" strokeLinecap="round" />
          </g>
        </g>
      );

    case 'gaming_pro':
      return (
        <g>
          <defs>
            <linearGradient id={g('pad')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#c084fc" />
              <stop offset="55%" stopColor="#7c3aed" />
              <stop offset="100%" stopColor="#312e81" />
            </linearGradient>
          </defs>

          <path className="stk-pop-float" d="M22 18 L24 23 L29 25 L24 27 L22 32 L20 27 L15 25 L20 23 Z" fill="#9CFC33" />
          <path className="stk-pop-float" style={{ animationDelay: '0.45s' }} d="M78 14 L80 19 L85 21 L80 23 L78 28 L76 23 L71 21 L76 19 Z" fill="#38bdf8" />

          <g className="stk-controller">
            {/* Soft shadow */}
            <ellipse cx="50" cy="84" rx="28" ry="5" fill="#1e0a33" opacity="0.34" />
            {/* Gamepad silhouette */}
            <path
              d="M28 36 H72 C84 36 90 54 88 70 C86 80 76 82 70 72 L64 62 H36 L30 72 C24 82 14 80 12 70 C10 54 16 36 28 36 Z"
              fill={u('pad')}
              stroke="#1e0a33"
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <path d="M26 42 H72" stroke="#ede9fe" strokeWidth="2.8" strokeLinecap="round" opacity="0.5" />

            {/* D-pad */}
            <path d="M29 44 H35 V50 H41 V56 H35 V62 H29 V56 H23 V50 H29 Z" fill="#0f172a" stroke="#1e0a33" strokeWidth="1.8" strokeLinejoin="round" />

            {/* Glowing ABXY buttons */}
            <circle className="stk-btn-press" cx="69" cy="46" r="3.6" fill="#9CFC33" />
            <circle className="stk-btn-press" style={{ animationDelay: '0.25s' }} cx="75" cy="52" r="3.6" fill="#fb7185" />
            <circle className="stk-btn-press" style={{ animationDelay: '0.5s' }} cx="69" cy="58" r="3.6" fill="#fde047" />
            <circle className="stk-btn-press" style={{ animationDelay: '0.75s' }} cx="63" cy="52" r="3.6" fill="#38bdf8" />

            {/* Center glowing emblem */}
            <rect x="44" y="48" width="12" height="5" rx="2.5" fill="#9CFC33" />
          </g>

          <g className="stk-pop-float" style={{ animationDelay: '0.2s' }}>
            <rect x="31" y="6" width="38" height="17" rx="8.5" fill="#9CFC33" stroke="#0d2618" strokeWidth="2.1" />
            <text x="50" y="18" textAnchor="middle" fontSize="9.2" fontWeight="900" fill="#0d2618" fontFamily="system-ui, sans-serif">
              PLAY!
            </text>
          </g>
        </g>
      );

    case 'pizza_party':
      return (
        <g>
          <defs>
            <linearGradient id={g('cheese')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="60%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
            <linearGradient id={g('crust')} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#c2410c" />
            </linearGradient>
          </defs>

          <path className="stk-steam" d="M36 22 Q32 14 38 7" fill="none" stroke="#fef3c7" strokeWidth="3" strokeLinecap="round" />
          <path className="stk-steam" style={{ animationDelay: '0.5s' }} d="M62 20 Q66 12 60 5" fill="none" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" />

          <ellipse cx="50" cy="87" rx="18" ry="4.5" fill="#431407" opacity="0.28" />
          <g className="stk-body-bounce">
            {/* Melty triangular slice */}
            <path d="M18 30 Q50 18 82 30 L52 86 C50 89 48 89 46 86 Z" fill={u('cheese')} stroke="#431407" strokeWidth="3" strokeLinejoin="round" />
            {/* Stretchy crust rim */}
            <path d="M16 30 Q50 16 84 30 C86 35 82 40 78 39 Q50 28 22 39 C18 40 14 35 16 30 Z" fill={u('crust')} stroke="#431407" strokeWidth="2.8" strokeLinejoin="round" />
            {/* Cheese drip */}
            <path d="M72 48 C76 54 76 62 72 62 C68 62 68 56 69 52" fill="#facc15" stroke="#431407" strokeWidth="2.2" />

            {/* Glossy pepperoni discs */}
            <circle cx="38" cy="48" r="6" fill="#ef4444" stroke="#431407" strokeWidth="2" />
            <circle cx="63" cy="46" r="5.5" fill="#ef4444" stroke="#431407" strokeWidth="2" />
            <circle cx="50" cy="68" r="5" fill="#ef4444" stroke="#431407" strokeWidth="2" />

            {/* Adorable smiling face */}
            <circle cx="43" cy="56" r="3" fill="#431407" />
            <circle cx="57" cy="56" r="3" fill="#431407" />
            <path d="M46 61 Q50 65 54 61" fill="none" stroke="#431407" strokeWidth="2.4" strokeLinecap="round" />
          </g>
          <path className="stk-heart-rise" d="M80 28 C80 24 75 24 75 28.5 C75 32 80 35 80 35 C80 35 85 32 85 28.5 C85 24 80 24 80 28 Z" fill="#fb7185" />
        </g>
      );

    case 'ghost_boo':
      return (
        <g>
          <defs>
            <linearGradient id={g('ghost')} x1="20%" y1="0%" x2="80%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#ede9fe" />
              <stop offset="100%" stopColor="#c4b5fd" />
            </linearGradient>
          </defs>

          <path className="stk-pop-float" d="M18 22 L20 27 L25 29 L20 31 L18 36 L16 31 L11 29 L16 27 Z" fill="#fde047" />
          <path className="stk-pop-float" style={{ animationDelay: '0.55s' }} d="M84 18 L86 22 L90 24 L86 26 L84 30 L82 26 L78 24 L82 22 Z" fill="#9CFC33" />

          <ellipse cx="50" cy="88" rx="19" ry="4.2" fill="#1e0a33" opacity="0.26" />
          <g className="stk-ghost-float">
            {/* Cute waving ghost body with scalloped hem */}
            <path
              d="M24 52 C24 22 76 22 76 52 V76 C76 80 70 82 66 77 C63 73 59 73 56 78 C53 82 47 82 44 78 C41 73 37 73 34 77 C30 82 24 80 24 76 Z"
              fill={u('ghost')}
              stroke="#2e1065"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path d="M35 34 Q48 25 63 32" fill="none" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" opacity="0.85" />

            {/* Little outstretched arms */}
            <ellipse cx="18" cy="54" rx="7" ry="5" transform="rotate(-24 18 54)" fill={u('ghost')} stroke="#2e1065" strokeWidth="2.8" />
            <ellipse cx="82" cy="54" rx="7" ry="5" transform="rotate(24 82 54)" fill={u('ghost')} stroke="#2e1065" strokeWidth="2.8" />

            {/* Sweet blushing cheeks */}
            <ellipse cx="34" cy="56" rx="4.8" ry="2.6" fill="#fda4af" opacity="0.8" />
            <ellipse cx="66" cy="56" rx="4.8" ry="2.6" fill="#fda4af" opacity="0.8" />

            {/* Sparkling dark eyes */}
            <g className="stk-blink">
              <ellipse cx="40" cy="49" rx="4.5" ry="5.5" fill="#1e0a33" />
              <circle cx="41.4" cy="47.2" r="1.7" fill="#ffffff" />
              <ellipse cx="60" cy="49" rx="4.5" ry="5.5" fill="#1e0a33" />
              <circle cx="61.4" cy="47.2" r="1.7" fill="#ffffff" />
            </g>

            {/* Tiny cute "boo!" mouth */}
            <ellipse cx="50" cy="60" rx="5.2" ry="6" fill="#1e0a33" />
            <ellipse cx="50" cy="62.5" rx="3" ry="2" fill="#fb7185" />
          </g>

          <text className="stk-pop-float" style={{ animationDelay: '0.25s' }} x="50" y="15" textAnchor="middle" fontSize="11.5" fontWeight="900" fill="#e9d5ff" stroke="#2e1065" strokeWidth="2" paintOrder="stroke fill" fontFamily="system-ui, sans-serif">
            BOO!
          </text>
        </g>
      );

    default:
      return null;
  }
}
