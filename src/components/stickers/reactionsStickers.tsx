import type { ReactNode } from 'react';
import type { StickerRenderCtx } from './stickerTypes';

export function renderReactionsSticker(id: string, { g, u }: StickerRenderCtx): ReactNode | null {
  switch (id) {
    case 'laugh_cry':
      return (
        <g>
          <defs>
            <radialGradient id={g('face')} cx="32%" cy="26%" r="72%">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="56%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#ea580c" />
            </radialGradient>
            <linearGradient id={g('tear')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#bae6fd" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
          </defs>

          <ellipse cx="50" cy="87" rx="23" ry="5" fill="#1f1200" opacity="0.28" />
          <g className="stk-rofl">
            <circle cx="50" cy="54" r="30.5" fill={u('face')} stroke="#2d1700" strokeWidth="3.1" />
            <path d="M29 37 Q43 26 60 30" fill="none" stroke="#fffbeb" strokeWidth="3" strokeLinecap="round" opacity="0.62" />
            <ellipse cx="30" cy="56" rx="4.5" ry="2.6" fill="#fb7185" opacity="0.45" />
            <ellipse cx="70" cy="56" rx="4.5" ry="2.6" fill="#fb7185" opacity="0.45" />

            {/* Squeezed laughing eyes */}
            <path d="M29 45 Q36 37 44 45" fill="none" stroke="#2d1700" strokeWidth="3.6" strokeLinecap="round" />
            <path d="M56 45 Q64 37 71 45" fill="none" stroke="#2d1700" strokeWidth="3.6" strokeLinecap="round" />

            {/* Wide laughing mouth with crisp teeth & tongue */}
            <path d="M30 53 Q50 82 70 53 Z" fill="#2d1700" stroke="#2d1700" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M34 54.5 H66 Q61 62 50 62 Q39 62 34 54.5 Z" fill="#ffffff" />
            <path d="M40 69 Q50 61 60 69 Q50 76 40 69 Z" fill="#fb7185" />

            {/* Glossy flying tears */}
            <path className="stk-tear-l" d="M26 48 C14 45 11 56 19 60 C25 63 31 54 26 48 Z" fill={u('tear')} stroke="#082f49" strokeWidth="2" />
            <path className="stk-tear-r" d="M74 48 C86 45 89 56 81 60 C75 63 69 54 74 48 Z" fill={u('tear')} stroke="#082f49" strokeWidth="2" />
          </g>

          <g className="stk-pop-float">
            <rect x="27" y="4" width="46" height="17" rx="8.5" fill="#fef08a" stroke="#2d1700" strokeWidth="2.1" />
            <text x="50" y="16" textAnchor="middle" fontSize="10" fontWeight="900" fill="#2d1700" fontFamily="system-ui, sans-serif">
              HAHA!
            </text>
          </g>
        </g>
      );

    case 'mind_blown':
      return (
        <g>
          <defs>
            <linearGradient id={g('cloud')} x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="#fbcfe8" />
              <stop offset="55%" stopColor="#f472b6" />
              <stop offset="100%" stopColor="#a855f7" />
            </linearGradient>
            <linearGradient id={g('head')} x1="20%" y1="0%" x2="80%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>

          <ellipse cx="50" cy="87" rx="22" ry="5" fill="#201100" opacity="0.28" />

          {/* Explosive rainbow mushroom cloud */}
          <g className="stk-pop-float">
            <path
              d="M50 6 C33 6 20 18 25 32 C15 35 18 47 29 47 H71 C82 47 85 35 75 32 C80 18 67 6 50 6 Z"
              fill={u('cloud')}
              stroke="#3b0764"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <path d="M34 17 Q46 10 60 14" fill="none" stroke="#fdf2f8" strokeWidth="2.6" strokeLinecap="round" opacity="0.65" />
            <circle cx="36" cy="24" r="4.5" fill="#fde047" />
            <circle cx="63" cy="20" r="3.8" fill="#38bdf8" />
            <circle cx="51" cy="31" r="4.8" fill="#9CFC33" />
          </g>

          {/* Bursting head cap */}
          <g className="stk-body-bounce">
            <path d="M21 49 H79 A29 29 0 0 1 50 85 A29 29 0 0 1 21 49 Z" fill={u('head')} stroke="#2f1900" strokeWidth="3" strokeLinejoin="round" />
            <path d="M21 49 Q50 56 79 49" fill="none" stroke="#b45309" strokeWidth="2.4" />
            <circle cx="38" cy="60" r="5" fill="#ffffff" stroke="#2f1900" strokeWidth="2.2" />
            <circle cx="38" cy="60" r="2.2" fill="#2f1900" />
            <circle cx="62" cy="60" r="5" fill="#ffffff" stroke="#2f1900" strokeWidth="2.2" />
            <circle cx="62" cy="60" r="2.2" fill="#2f1900" />
            <ellipse cx="50" cy="73" rx="6.5" ry="7.8" fill="#2f1900" />
            <ellipse cx="50" cy="76" rx="4" ry="3" fill="#fb7185" />
          </g>
          <path className="stk-pop-float" style={{ animationDelay: '0.35s' }} d="M12 20 L14 25 L19 27 L14 29 L12 34 L10 29 L5 27 L10 25 Z" fill="#fde047" />
          <path className="stk-pop-float" style={{ animationDelay: '0.65s' }} d="M88 18 L90 22 L94 24 L90 26 L88 30 L86 26 L82 24 L86 22 Z" fill="#38bdf8" />
        </g>
      );

    case 'sus_peek':
      return (
        <g>
          <defs>
            <linearGradient id={g('eye')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#e2e8f0" />
            </linearGradient>
            <linearGradient id={g('q')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#e879f9" />
              <stop offset="100%" stopColor="#7c3aed" />
            </linearGradient>
          </defs>

          <g className="stk-pop-float">
            <text x="82" y="24" textAnchor="middle" fontSize="24" fontWeight="900" fill={u('q')} stroke="#1e0a33" strokeWidth="1.5" fontFamily="system-ui, sans-serif">
              ?
            </text>
          </g>

          <g className="stk-body-bounce">
            {/* Soft sclera shading */}
            <rect x="12" y="34" width="33" height="38" rx="16.5" fill={u('eye')} stroke="#1e1b4b" strokeWidth="3.2" />
            <rect x="53" y="34" width="33" height="38" rx="16.5" fill={u('eye')} stroke="#1e1b4b" strokeWidth="3.2" />

            <g className="stk-eye-dart">
              <circle cx="28.5" cy="53" r="9.2" fill="#0f172a" />
              <circle cx="31.5" cy="49.5" r="3.1" fill="#ffffff" />
              <circle cx="26" cy="56.5" r="1.4" fill="#a5b4fc" />
              <circle cx="69.5" cy="53" r="9.2" fill="#0f172a" />
              <circle cx="72.5" cy="49.5" r="3.1" fill="#ffffff" />
              <circle cx="67" cy="56.5" r="1.4" fill="#a5b4fc" />
            </g>

            {/* Expressive raised + skeptical eyebrows */}
            <path d="M13 27 Q28 19 44 28" fill="none" stroke="#1e1b4b" strokeWidth="4.6" strokeLinecap="round" />
            <path d="M54 32 H85" fill="none" stroke="#1e1b4b" strokeWidth="4.6" strokeLinecap="round" />
          </g>
          <g className="stk-pop-float" style={{ animationDelay: '0.4s' }}>
            <rect x="28" y="75" width="44" height="16" rx="8" fill="#a855f7" stroke="#1e0a33" strokeWidth="2.1" />
            <text x="50" y="86.5" textAnchor="middle" fontSize="9.8" fontWeight="900" fill="#fef08a" fontFamily="system-ui, sans-serif">
              SUS...
            </text>
          </g>
        </g>
      );

    case 'sad_cat':
      return (
        <g>
          <defs>
            <linearGradient id={g('fur')} x1="20%" y1="10%" x2="80%" y2="95%">
              <stop offset="0%" stopColor="#dbeafe" />
              <stop offset="55%" stopColor="#93c5fd" />
              <stop offset="100%" stopColor="#3b82f6" />
            </linearGradient>
            <linearGradient id={g('ear')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fbcfe8" />
              <stop offset="100%" stopColor="#f472b6" />
            </linearGradient>
          </defs>

          <ellipse cx="50" cy="87" rx="22" ry="5" fill="#172554" opacity="0.28" />
          <g className="stk-body-bounce">
            <polygon points="24,44 17,15 43,29" fill={u('fur')} stroke="#172554" strokeWidth="3" strokeLinejoin="round" />
            <polygon points="27,38 23,23 37,31" fill={u('ear')} />
            <polygon points="76,44 83,15 57,29" fill={u('fur')} stroke="#172554" strokeWidth="3" strokeLinejoin="round" />
            <polygon points="73,38 77,23 63,31" fill={u('ear')} />

            <circle cx="50" cy="54" r="30.5" fill={u('fur')} stroke="#172554" strokeWidth="3" />
            <path d="M32 36 Q46 27 62 32" fill="none" stroke="#eff6ff" strokeWidth="3" strokeLinecap="round" opacity="0.65" />

            {/* Giant sparkling sad anime eyes */}
            <ellipse cx="37" cy="51" rx="8.6" ry="9.4" fill="#172554" />
            <circle cx="34.5" cy="47.2" r="3.6" fill="#e0f2fe" />
            <circle cx="40.2" cy="54.2" r="1.9" fill="#7dd3fc" />
            <ellipse cx="63" cy="51" rx="8.6" ry="9.4" fill="#172554" />
            <circle cx="60.5" cy="47.2" r="3.6" fill="#e0f2fe" />
            <circle cx="66.2" cy="54.2" r="1.9" fill="#7dd3fc" />

            {/* Tiny cute nose & wobbly pout */}
            <ellipse cx="50" cy="61" rx="2.6" ry="1.8" fill="#fb7185" />
            <path d="M41 68 Q50 61 59 68" fill="none" stroke="#172554" strokeWidth="3" strokeLinecap="round" />

            {/* Whiskers */}
            <path d="M22 57 L12 55 M22 62 L13 64 M78 57 L88 55 M78 62 L87 64" stroke="#1e3a8a" strokeWidth="2.1" strokeLinecap="round" opacity="0.65" />

            {/* Shimmering falling tear */}
            <path className="stk-tear-r" d="M68 57 C64 63 64 71 69 71 C74 71 74 63 68 57 Z" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.6" />
          </g>
        </g>
      );

    case 'facepalm_bruh':
      return (
        <g>
          <defs>
            <radialGradient id={g('face')} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#fed7aa" />
              <stop offset="56%" stopColor="#fb923c" />
              <stop offset="100%" stopColor="#c2410c" />
            </radialGradient>
            <linearGradient id={g('palm')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>

          <g className="stk-pop-float">
            <rect x="23" y="4" width="54" height="17" rx="8.5" fill="#fb923c" stroke="#3b1102" strokeWidth="2.1" />
            <text x="50" y="16" textAnchor="middle" fontSize="9.8" fontWeight="900" fill="#2c0d00" fontFamily="system-ui, sans-serif">
              BRUH...
            </text>
          </g>

          <ellipse cx="50" cy="87" rx="22" ry="5" fill="#2c0d00" opacity="0.3" />
          <g className="stk-body-bounce">
            <circle cx="50" cy="56" r="29" fill={u('face')} stroke="#3b1102" strokeWidth="3" />
            <path d="M32 39 Q46 31 61 36" fill="none" stroke="#ffedd5" strokeWidth="2.8" strokeLinecap="round" opacity="0.55" />
            {/* One peeking exasperated eye */}
            <path d="M57 50 H71" stroke="#3b1102" strokeWidth="3.6" strokeLinecap="round" />
            <circle cx="64" cy="56.5" r="3" fill="#3b1102" />
            <line x1="42" y1="71.5" x2="61" y2="70" stroke="#3b1102" strokeWidth="3.2" strokeLinecap="round" />

            {/* Slapping palm over forehead */}
            <g className="stk-facepalm">
              <path
                d="M21 82 L26 48 C28 39 36 39 37 47 L43 37 C46 31 54 33 52 42 L57 44 C60 38 67 42 63 50 L49 77 Z"
                fill={u('palm')}
                stroke="#381d00"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <path d="M35 55 L42 46 M44 58 L51 48" stroke="#d97706" strokeWidth="1.9" strokeLinecap="round" opacity="0.65" />
            </g>
          </g>

          <path className="stk-tear-r" d="M81 33 C76 39 76 47 81 47 C86 47 86 39 81 33 Z" fill="#38bdf8" stroke="#082f49" strokeWidth="1.8" />
        </g>
      );

    case 'shook_spark':
      return (
        <g>
          <defs>
            <radialGradient id={g('face')} cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#cffafe" />
              <stop offset="56%" stopColor="#22d3ee" />
              <stop offset="100%" stopColor="#0284c7" />
            </radialGradient>
          </defs>

          {/* Electric zaps */}
          <polygon className="stk-pop-float" points="19,10 8,29 18,29 12,44 28,23 18,23" fill="#fde047" stroke="#351c00" strokeWidth="2.1" strokeLinejoin="round" />
          <polygon className="stk-pop-float" style={{ animationDelay: '0.3s' }} points="82,8 72,25 81,25 75,40 92,19 82,19" fill="#f472b6" stroke="#3b0764" strokeWidth="2.1" strokeLinejoin="round" />

          <g className="stk-shook">
            <circle cx="50" cy="56" r="28.5" fill={u('face')} stroke="#083344" strokeWidth="3" />
            <path d="M31 41 Q45 31 61 36" fill="none" stroke="#ecfeff" strokeWidth="3" strokeLinecap="round" opacity="0.65" />

            {/* Giant shocked eyes */}
            <circle cx="37.5" cy="48" r="9.2" fill="#ffffff" stroke="#083344" strokeWidth="2.7" />
            <circle cx="37.5" cy="48" r="3.2" fill="#083344" />
            <circle cx="39" cy="46.2" r="1.2" fill="#ffffff" />
            <circle cx="62.5" cy="48" r="9.2" fill="#ffffff" stroke="#083344" strokeWidth="2.7" />
            <circle cx="62.5" cy="48" r="3.2" fill="#083344" />
            <circle cx="64" cy="46.2" r="1.2" fill="#ffffff" />

            {/* Tall shocked gasp mouth */}
            <ellipse cx="50" cy="69" rx="8.5" ry="10.5" fill="#083344" />
            <ellipse cx="50" cy="73.5" rx="5.2" ry="4" fill="#fb7185" />
          </g>
        </g>
      );

    case 'sip_tea':
      return (
        <g>
          <defs>
            <linearGradient id={g('cup')} x1="10%" y1="0%" x2="90%" y2="100%">
              <stop offset="0%" stopColor="#6ee7b7" />
              <stop offset="56%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#047857" />
            </linearGradient>
            <linearGradient id={g('face')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>

          <path className="stk-steam" d="M38 30 Q33 21 40 12" fill="none" stroke="#d1fae5" strokeWidth="3.4" strokeLinecap="round" />
          <path className="stk-steam" style={{ animationDelay: '0.5s' }} d="M52 26 Q58 17 50 8" fill="none" stroke="#9CFC33" strokeWidth="3.4" strokeLinecap="round" />

          <ellipse cx="48" cy="87" rx="22" ry="5" fill="#062e1c" opacity="0.34" />
          <g className="stk-body-bounce">
            {/* Smug peeking eyes behind teacup */}
            <rect x="25" y="33" width="46" height="23" rx="11.5" fill={u('face')} stroke="#351c00" strokeWidth="2.8" />
            <path d="M32 43 H45" stroke="#351c00" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M54 43 H67" stroke="#351c00" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="38.5" cy="46.5" r="2.8" fill="#351c00" />
            <circle cx="60.5" cy="46.5" r="2.8" fill="#351c00" />

            {/* Handle with crisp outer contour */}
            <path d="M70 54 C85 52 85 73 68 73" fill="none" stroke="#062e1c" strokeWidth="11" strokeLinecap="round" />
            <path d="M70 54 C85 52 85 73 68 73" fill="none" stroke="#10b981" strokeWidth="6" strokeLinecap="round" />

            {/* Ceramic emerald teacup */}
            <path d="M23 50 H72 V68 C72 80 61 85 47.5 85 C34 85 23 80 23 68 Z" fill={u('cup')} stroke="#062e1c" strokeWidth="3" strokeLinejoin="round" />
            <path d="M29 56 V70" stroke="#ecfdf5" strokeWidth="2.6" strokeLinecap="round" opacity="0.5" />
            <text x="47.5" y="72.5" textAnchor="middle" fontSize="13.5" fontWeight="900" fill="#052115" fontFamily="system-ui, sans-serif">
              TEA
            </text>
          </g>
        </g>
      );

    case 'chef_kiss':
      return (
        <g>
          <defs>
            <linearGradient id={g('hand')} x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
            <linearGradient id={g('lips')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="100%" stopColor="#e11d48" />
            </linearGradient>
          </defs>

          {/* Sparkling kiss burst puff */}
          <g className="stk-kiss-puff">
            <path d="M68 24 C68 18 60 18 60 25 C60 31 68 36 68 36 C68 36 76 31 76 25 C76 18 68 18 68 24 Z" fill={u('lips')} stroke="#3b0918" strokeWidth="1.9" />
          </g>
          <path className="stk-pop-float" d="M84 14 L86 20 L92 22 L86 24 L84 30 L82 24 L76 22 L82 20 Z" fill="#fef08a" />
          <path className="stk-pop-float" style={{ animationDelay: '0.45s' }} d="M22 20 L24 25 L29 27 L24 29 L22 34 L20 29 L15 27 L20 25 Z" fill="#f472b6" />

          {/* Stylized chef-kiss pinching hand */}
          <g className="stk-chef-kiss">
            {/* Aligned wrist & crisp white cuff */}
            <g transform="rotate(-14 36 72)">
              <rect x="23" y="62" width="26" height="18" rx="6" fill="#ffffff" stroke="#1e293b" strokeWidth="2.8" />
              <rect x="25" y="71" width="22" height="5" rx="2" fill="#e11d48" />
            </g>
            {/* Palm + gracefully pinched fingers pointing up-right */}
            <path
              d="M27 62 C21 48 27 33 41 29 C46 27 50 31 48 36 L55 24 C58 18 65 21 62 28 L57 38 L66 31 C71 27 76 32 71 38 L58 50 L64 47 C69 45 71 51 66 55 L46 66 Z"
              fill={u('hand')}
              stroke="#3b2000"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            {/* Pinched thumb + index tip highlight */}
            <path d="M48 36 C51 40 55 41 58 38" fill="none" stroke="#3b2000" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M31 48 Q33 38 41 34" stroke="#ffffff" strokeWidth="2.2" fill="none" opacity="0.62" strokeLinecap="round" />
          </g>

          <g className="stk-pop-float" style={{ animationDelay: '0.2s' }}>
            <rect x="52" y="71" width="42" height="17" rx="8.5" fill={u('lips')} stroke="#3b0918" strokeWidth="2.1" />
            <text x="73" y="83" textAnchor="middle" fontSize="9.3" fontWeight="900" fill="#fff1f2" fontFamily="system-ui, sans-serif">
              MWAH!
            </text>
          </g>
        </g>
      );

    case 'crying_river':
      return (
        <g>
          <defs>
            <linearGradient id={g('head')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#dbeafe" />
              <stop offset="100%" stopColor="#60a5fa" />
            </linearGradient>
            <linearGradient id={g('water')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#e0f2fe" />
              <stop offset="45%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
          </defs>

          <g className="stk-body-bounce">
            <circle cx="50" cy="48" r="28" fill={u('head')} stroke="#172554" strokeWidth="3" />
            <path d="M31 32 Q45 23 61 27" fill="none" stroke="#eff6ff" strokeWidth="2.8" strokeLinecap="round" opacity="0.65" />

            {/* Twin waterfall tear streams */}
            <g className="stk-stream">
              <path d="M30 47 H42 V84 C42 88 30 88 30 84 Z" fill={u('water')} stroke="#0c4a6e" strokeWidth="2.2" />
              <line x1="34" y1="52" x2="34" y2="79" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
            </g>
            <g className="stk-stream" style={{ animationDelay: '0.22s' }}>
              <path d="M58 47 H70 V84 C70 88 58 88 58 84 Z" fill={u('water')} stroke="#0c4a6e" strokeWidth="2.2" />
              <line x1="62" y1="52" x2="62" y2="79" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
            </g>

            {/* Tightly shut wailing eyes */}
            <path d="M29 45 Q36 40 43 45" fill="none" stroke="#172554" strokeWidth="3.6" strokeLinecap="round" />
            <path d="M57 45 Q64 40 71 45" fill="none" stroke="#172554" strokeWidth="3.6" strokeLinecap="round" />

            {/* Dramatic open cry mouth */}
            <path d="M41 64 Q50 52 59 64 Q50 70 41 64 Z" fill="#172554" stroke="#172554" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M45 64.5 Q50 61 55 64.5" fill="none" stroke="#fb7185" strokeWidth="3" strokeLinecap="round" />
          </g>

          {/* Splash puddle & leaping tear droplets at bottom */}
          <ellipse cx="50" cy="86" rx="34" ry="5.5" fill={u('water')} stroke="#0c4a6e" strokeWidth="2" />
          <circle className="stk-tear-l" cx="24" cy="80" r="2.8" fill="#bae6fd" stroke="#0c4a6e" strokeWidth="1.2" />
          <circle className="stk-tear-r" cx="76" cy="80" r="2.8" fill="#bae6fd" stroke="#0c4a6e" strokeWidth="1.2" />
          <g className="stk-pop-float">
            <rect x="26" y="4" width="48" height="17" rx="8.5" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="2.1" />
            <text x="50" y="16" textAnchor="middle" fontSize="9.8" fontWeight="900" fill="#082f49" fontFamily="system-ui, sans-serif">
              NOOO!
            </text>
          </g>
        </g>
      );

    case 'bonk_ham':
      return (
        <g>
          <defs>
            <linearGradient id={g('mallet')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <linearGradient id={g('handle')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fef3c7" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>

          {/* Comic BONK starburst behind impact */}
          <g className="stk-bonk-burst">
            <polygon points="62,24 68,38 84,32 74,47 90,54 73,58 76,75 61,63 50,78 46,61 30,68 41,53 26,44 43,41 42,24 55,36" fill="#fb7185" stroke="#3b0918" strokeWidth="2.4" strokeLinejoin="round" />
            <polygon points="60,34 65,43 75,40 68,49 78,54 66,57 60,66 54,57 42,54 52,49 45,40 55,43" fill="#fef08a" />
          </g>

          {/* Swinging wooden squeaky mallet (handle locked to head axis) */}
          <g className="stk-bonk-swing">
            <g transform="rotate(-38 50 48)">
              <rect x="45" y="42" width="10" height="40" rx="5" fill={u('handle')} stroke="#431407" strokeWidth="2.7" />
              <rect x="30" y="14" width="40" height="33" rx="9" fill={u('mallet')} stroke="#431407" strokeWidth="3" />
              <rect x="30" y="14" width="9" height="33" rx="4" fill="#ef4444" stroke="#431407" strokeWidth="2.4" />
              <rect x="61" y="14" width="9" height="33" rx="4" fill="#ef4444" stroke="#431407" strokeWidth="2.4" />
              <line x1="42" y1="20" x2="58" y2="20" stroke="#fffbeb" strokeWidth="2.6" strokeLinecap="round" opacity="0.72" />
            </g>
          </g>

          {/* Bold comic text */}
          <g className="stk-pop-float">
            <text x="58" y="84" textAnchor="middle" fontSize="18" fontWeight="900" fill="#fef08a" stroke="#3b0918" strokeWidth="3.5" paintOrder="stroke fill" fontFamily="system-ui, sans-serif">
              BONK!
            </text>
          </g>
        </g>
      );

    default:
      return null;
  }
}
