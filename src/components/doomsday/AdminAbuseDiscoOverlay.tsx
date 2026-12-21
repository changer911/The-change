import { useEffect, useState } from 'react';
import { Crown, Sparkles, Square, Volume2, VolumeX, X } from 'lucide-react';
import { formatAbuseCountdown, type AdminAbuseStatus } from '@/lib/adminAbuse';
import type { AdminAbuseBroadcast } from '@/lib/types';
import { partyAudio } from '@/lib/partyAudio';

interface AdminAbuseDiscoOverlayProps {
  status: AdminAbuseStatus;
  currentBroadcast?: AdminAbuseBroadcast | null;
  isOwner: boolean;
  onStopAbuse?: (eventId?: string) => void;
}

interface BurstEffect {
  id: number;
  particles: Array<{
    dx: number;
    dy: number;
    rot: number;
    color: string;
    size: number;
    symbol: '★' | '✦' | '🪩' | '✨';
  }>;
}

const LIGHT_DOTS = [
  { left: '8%', top: '12%', color: '#ec4899', delay: '0s', size: 14 },
  { left: '19%', top: '24%', color: '#a855f7', delay: '0.4s', size: 10 },
  { left: '31%', top: '9%', color: '#22d3ee', delay: '0.8s', size: 12 },
  { left: '41%', top: '20%', color: '#fde047', delay: '0.2s', size: 9 },
  { left: '59%', top: '18%', color: '#9CFC33', delay: '0.6s', size: 11 },
  { left: '69%', top: '10%', color: '#c084fc', delay: '1.1s', size: 13 },
  { left: '81%', top: '22%', color: '#38bdf8', delay: '0.3s', size: 10 },
  { left: '91%', top: '13%', color: '#f43f8e', delay: '0.9s', size: 14 },
];

const BURST_COLORS = ['#ec4899', '#a855f7', '#22d3ee', '#fde047', '#9CFC33', '#f97316'];
const BURST_SYMBOLS: Array<'★' | '✦' | '🪩' | '✨'> = ['★', '✦', '✨', '🪩'];

export function AdminAbuseDiscoOverlay({
  status,
  currentBroadcast = null,
  isOwner,
  onStopAbuse,
}: AdminAbuseDiscoOverlayProps) {
  const [bursts, setBursts] = useState<BurstEffect[]>([]);
  const [muted, setMuted] = useState(false);
  const [dismissedBroadcastId, setDismissedBroadcastId] = useState<string | null>(null);

  useEffect(() => {
    if (status.phase === 'active') {
      partyAudio.startPartyLoop();
      return () => {
        partyAudio.stopPartyLoop();
      };
    }
    partyAudio.stopPartyLoop();
  }, [status.phase]);

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    partyAudio.setMuted(next);
    if (!next) {
      partyAudio.unlock();
    }
  };

  const triggerDiscoBurst = () => {
    partyAudio.unlock();
    partyAudio.playDiscoBurst();
    const id = Date.now() + Math.floor(Math.random() * 1000);
    const particles = Array.from({ length: 16 }, (_, idx) => {
      const angle = (Math.PI * 2 * idx) / 16 + (Math.random() * 0.25 - 0.12);
      const radius = 88 + Math.random() * 115;
      return {
        dx: Math.round(Math.cos(angle) * radius),
        dy: Math.round(Math.sin(angle) * radius + 42),
        rot: Math.round((Math.random() - 0.5) * 420),
        color: BURST_COLORS[idx % BURST_COLORS.length],
        size: idx % 3 === 0 ? 18 : 13,
        symbol: BURST_SYMBOLS[idx % BURST_SYMBOLS.length],
      };
    });
    setBursts((prev) => [...prev.slice(-3), { id, particles }]);
    window.setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, 1150);
  };

  const visibleBroadcast =
    currentBroadcast && currentBroadcast.id !== dismissedBroadcastId ? currentBroadcast : null;

  return (
    <>
      {status.phase === 'scheduled' && status.nextScheduledEvent && (
        <div
          data-testid="admin-abuse-scheduled-banner"
          className="fixed top-2.5 right-3 z-[65] pointer-events-auto ios-liquid-panel rounded-full px-3.5 py-1.5 flex items-center gap-2 border border-purple-400/40 shadow-lg"
          style={{
            background:
              'linear-gradient(135deg, rgba(44, 18, 72, 0.86) 0%, rgba(12, 42, 24, 0.88) 100%)',
          }}
        >
          <span className="text-sm leading-none" aria-hidden="true">
            🪩
          </span>
          <div className="text-[11px] font-semibold text-[#f3e8ff] whitespace-nowrap">
            <span>{status.nextScheduledEvent.title}</span>
            <span className="mx-1.5 text-purple-300/60">·</span>
            <span className="text-[#fde047] font-bold tabular-nums">
              in {formatAbuseCountdown(status.startsInMs)}
            </span>
          </div>
          {isOwner && onStopAbuse && (
            <button
              type="button"
              onClick={() => onStopAbuse(status.nextScheduledEvent!.id)}
              className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/30 hover:bg-rose-500/50 text-rose-100 border border-rose-400/40 transition-colors"
            >
              Cancel
            </button>
          )}
        </div>
      )}

      {status.phase === 'active' && status.activeEvent && (
        <>
          {/* Full-app colorful lively ambient glow (non-blocking) */}
          <div
            aria-hidden="true"
            data-testid="admin-abuse-ambient-backdrop"
            className="admin-abuse-party-ambient fixed inset-0 z-[1] pointer-events-none"
          />

          {/* Sunfox rotating colorful stage light rays (non-blocking) */}
          <div
            aria-hidden="true"
            data-testid="admin-abuse-sunfox-lights"
            className="fixed inset-0 z-[2] pointer-events-none overflow-hidden"
          >
            <div className="sunfox-lights-wheel" />
          </div>

          {/* Top-center interactive Disco Ball & sweeping colorful light beams (drops cleanly below Dynamic Island) */}
          <div
            data-testid="admin-abuse-disco-ball"
            className="fixed inset-x-0 top-[64px] h-[440px] z-[60] pointer-events-none overflow-hidden flex justify-center"
          >
            {/* Colorful sweeping spotlight cones with soft vertical fade */}
            <div
              aria-hidden="true"
              className="disco-beam-a absolute top-7 w-[680px] h-[420px] opacity-70 blur-[3px]"
              style={{
                transformOrigin: '50% 0%',
                background:
                  'conic-gradient(from 156deg at 50% 0%, transparent 0deg, rgba(236, 72, 153, 0.36) 12deg, rgba(168, 85, 247, 0.38) 24deg, rgba(34, 211, 238, 0.34) 36deg, transparent 50deg)',
                maskImage:
                  'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.65) 45%, rgba(0,0,0,0) 100%)',
                WebkitMaskImage:
                  'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.65) 45%, rgba(0,0,0,0) 100%)',
              }}
            />
            <div
              aria-hidden="true"
              className="disco-beam-b absolute top-7 w-[720px] h-[430px] opacity-70 blur-[3px]"
              style={{
                transformOrigin: '50% 0%',
                background:
                  'conic-gradient(from 150deg at 50% 0%, transparent 0deg, rgba(250, 204, 21, 0.34) 14deg, rgba(156, 252, 51, 0.32) 28deg, rgba(192, 132, 252, 0.38) 42deg, transparent 58deg)',
                maskImage:
                  'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.65) 45%, rgba(0,0,0,0) 100%)',
                WebkitMaskImage:
                  'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.65) 45%, rgba(0,0,0,0) 100%)',
              }}
            />

            {/* Twinkling mirrored light spots thrown out from the disco ball */}
            {LIGHT_DOTS.map((dot, i) => (
              <span
                key={i}
                aria-hidden="true"
                className="absolute rounded-full animate-pulse"
                style={{
                  left: dot.left,
                  top: dot.top,
                  width: dot.size,
                  height: dot.size,
                  backgroundColor: dot.color,
                  boxShadow: `0 0 18px 6px ${dot.color}`,
                  opacity: 0.62,
                  animationDelay: dot.delay,
                  animationDuration: `${1.3 + (i % 3) * 0.4}s`,
                }}
              />
            ))}

            {/* Clickable burst rings + confetti emitted from disco ball */}
            {bursts.map((burst) => (
              <div
                key={burst.id}
                data-testid="disco-ball-burst-fx"
                aria-hidden="true"
                className="absolute left-1/2 top-12 pointer-events-none"
              >
                <span
                  className="animate-disco-burst-ring absolute left-0 top-0 w-24 h-24 rounded-full border-4 border-[#fde047]"
                  style={{ boxShadow: '0 0 28px rgba(236, 72, 153, 0.9)' }}
                />
                <span
                  className="animate-disco-burst-ring absolute left-0 top-0 w-16 h-16 rounded-full border-4 border-[#22d3ee]"
                  style={{ animationDelay: '0.08s' }}
                />
                {burst.particles.map((p, idx) => (
                  <span
                    key={idx}
                    className="animate-disco-confetti absolute left-0 top-0 font-black select-none"
                    style={
                      {
                        color: p.color,
                        fontSize: `${p.size}px`,
                        textShadow: `0 0 10px ${p.color}`,
                        '--dx': `${p.dx}px`,
                        '--dy': `${p.dy}px`,
                        '--rot': `${p.rot}deg`,
                      } as React.CSSProperties
                    }
                  >
                    {p.symbol}
                  </span>
                ))}
              </div>
            ))}

            {/* Hanging Interactive Disco Ball Rig */}
            <div className="disco-ball-rig flex flex-col items-center">
              <div className="w-4 h-1.5 rounded-b-full bg-gradient-to-b from-slate-200 to-slate-500 shadow-md" />
              <div className="w-0.5 h-3.5 bg-gradient-to-b from-slate-200 via-purple-200 to-slate-400" />

              <button
                type="button"
                data-testid="disco-ball-click-btn"
                onClick={triggerDiscoBurst}
                aria-label="Tap disco ball for party burst animations"
                title="Click Disco Ball!"
                className="pointer-events-auto relative w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden border border-white/75 hover:scale-110 active:scale-95 transition-transform cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#fde047]"
                style={{
                  background:
                    'radial-gradient(circle at 32% 28%, #ffffff 0%, #e9d5ff 18%, #a78bfa 45%, #312e81 78%, #0f172a 100%)',
                  boxShadow:
                    '0 0 32px rgba(192, 132, 252, 0.85), 0 0 58px rgba(236, 72, 153, 0.52), inset 0 2px 6px rgba(255,255,255,0.9)',
                }}
              >
                <div
                  className="disco-facet-belt absolute inset-0"
                  style={{
                    backgroundImage: `
                      repeating-linear-gradient(90deg, rgba(255,255,255,0.44) 0px, rgba(255,255,255,0.44) 1px, transparent 1px, transparent 8px),
                      repeating-linear-gradient(0deg, rgba(255,255,255,0.36) 0px, rgba(255,255,255,0.36) 1px, transparent 1px, transparent 8px),
                      linear-gradient(125deg, rgba(244, 63, 142, 0.38), rgba(34, 211, 238, 0.38), rgba(250, 204, 21, 0.38), rgba(168, 85, 247, 0.38))
                    `,
                  }}
                />
                <span
                  className="absolute inset-0 flex items-center justify-center text-xl sm:text-2xl drop-shadow-[0_0_8px_rgba(255,255,255,0.9)] opacity-90"
                  aria-hidden="true"
                >
                  🪩
                </span>
              </button>
            </div>
          </div>

          {/* Live Admin Abuse pill in top-right (with upbeat audio mute toggle + stop button) */}
          <div
            data-testid="admin-abuse-active-banner"
            className="fixed top-2.5 right-3 z-[65] pointer-events-auto ios-liquid-panel rounded-full px-3.5 py-1.5 flex items-center gap-2 border border-fuchsia-400/50 shadow-xl"
            style={{
              background:
                'linear-gradient(135deg, rgba(88, 28, 135, 0.90) 0%, rgba(157, 23, 77, 0.84) 52%, rgba(20, 83, 45, 0.88) 100%)',
            }}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#fde047] animate-pulse shrink-0" />
            <div className="text-[11px] font-bold text-white whitespace-nowrap">
              <span>{status.activeEvent.title}</span>
              <span className="mx-1.5 text-fuchsia-200/70">·</span>
              <span className="text-[#fde047] tabular-nums">
                {formatAbuseCountdown(status.remainingMs)}
              </span>
            </div>
            <button
              type="button"
              data-testid="admin-abuse-sound-toggle"
              onClick={toggleSound}
              aria-label={muted ? 'Unmute party music' : 'Mute party music'}
              title={muted ? 'Unmute party beat' : 'Mute party beat'}
              className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-200" /> : <Volume2 className="w-3.5 h-3.5 text-[#9CFC33]" />}
            </button>
            {isOwner && onStopAbuse && (
              <button
                type="button"
                data-testid="admin-abuse-stop-btn"
                onClick={() => onStopAbuse(status.activeEvent!.id)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/35 hover:bg-rose-500/70 text-white border border-white/25 transition-colors"
                aria-label="Stop Admin Abuse"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                <span>Stop</span>
              </button>
            )}
          </div>
        </>
      )}

      {/* Owner Bold Screen-Center Live Broadcast Message */}
      {visibleBroadcast && (
        <div
          data-testid="admin-abuse-owner-broadcast"
          role="alert"
          aria-live="assertive"
          className="fixed inset-0 z-[190] pointer-events-none flex items-center justify-center px-6"
        >
          <div
            className="animate-broadcast-pop pointer-events-auto relative max-w-2xl w-full rounded-3xl px-7 py-6 text-center border-2 border-[#fde047]/70 shadow-[0_0_64px_rgba(236,72,153,0.48),0_0_96px_rgba(56,189,248,0.34)]"
            style={{
              background:
                'linear-gradient(145deg, rgba(24, 10, 44, 0.90) 0%, rgba(74, 14, 78, 0.88) 55%, rgba(12, 42, 28, 0.92) 100%)',
              backdropFilter: 'blur(18px)',
              WebkitBackdropFilter: 'blur(18px)',
            }}
          >
            <button
              type="button"
              onClick={() => setDismissedBroadcastId(visibleBroadcast.id)}
              aria-label="Dismiss owner announcement"
              className="absolute top-3 right-3 w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fde047]/15 border border-[#fde047]/45 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#fde047] mb-3">
              <Crown className="w-3.5 h-3.5" />
              <span>Owner Broadcast · {visibleBroadcast.sender_name}</span>
            </div>

            <p className="text-2xl sm:text-4xl font-black tracking-tight text-white leading-tight break-words drop-shadow-[0_4px_20px_rgba(236,72,153,0.65)]">
              {visibleBroadcast.message}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
