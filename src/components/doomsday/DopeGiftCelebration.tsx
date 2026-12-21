import { Coins, Crown, Sparkles, X } from 'lucide-react';

export interface DopeGiftCelebrationPayload {
  id: string;
  senderName: string;
  senderIsOwner: boolean;
  amount: number;
}

interface DopeGiftCelebrationProps {
  gift: DopeGiftCelebrationPayload | null;
  onDismiss: () => void;
}

const COIN_PARTICLES = [
  { left: '8%', delay: '0s', duration: '2.1s', spin: '180deg' },
  { left: '16%', delay: '0.18s', duration: '2.4s', spin: '240deg' },
  { left: '25%', delay: '0.07s', duration: '2.0s', spin: '200deg' },
  { left: '34%', delay: '0.28s', duration: '2.3s', spin: '270deg' },
  { left: '43%', delay: '0.12s', duration: '1.9s', spin: '160deg' },
  { left: '52%', delay: '0.32s', duration: '2.2s', spin: '220deg' },
  { left: '61%', delay: '0.05s', duration: '2.5s', spin: '260deg' },
  { left: '70%', delay: '0.22s', duration: '2.1s', spin: '190deg' },
  { left: '79%', delay: '0.1s', duration: '2.3s', spin: '230deg' },
  { left: '88%', delay: '0.25s', duration: '2.0s', spin: '210deg' },
  { left: '93%', delay: '0.15s', duration: '2.2s', spin: '250deg' },
];

export function DopeGiftCelebration({ gift, onDismiss }: DopeGiftCelebrationProps) {
  if (!gift) return null;

  return (
    <div
      data-testid="dope-gift-celebration"
      onClick={onDismiss}
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[220] pointer-events-auto flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
    >
      {/* Falling golden Dopes coin rain */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        {COIN_PARTICLES.map((p, idx) => (
          <div
            key={idx}
            className="animate-dope-coin-fall absolute -top-12 w-9 h-9 rounded-full bg-gradient-to-br from-[#fef08a] via-[#facc15] to-[#ca8a04] border-2 border-[#fef9c3]/80 shadow-[0_0_18px_rgba(250,204,21,0.85)] flex items-center justify-center text-[#713f12]"
            style={{
              left: p.left,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          >
            <Coins className="w-4 h-4" strokeWidth={2.5} />
          </div>
        ))}
      </div>

      {/* Central celebration card */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-gift-burst relative max-w-sm w-full rounded-3xl p-6 text-center border border-[#fde047]/60 shadow-[0_0_60px_rgba(250,204,21,0.42),0_0_90px_rgba(168,85,247,0.35)] overflow-hidden"
        style={{
          background:
            'linear-gradient(155deg, rgba(44, 18, 72, 0.94) 0%, rgba(16, 48, 28, 0.94) 55%, rgba(68, 42, 8, 0.92) 100%)',
        }}
      >
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close Dopes gift celebration"
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-[#fde047] via-[#f59e0b] to-[#a855f7] flex items-center justify-center shadow-[0_0_28px_rgba(250,204,21,0.75)] mb-4">
          {gift.senderIsOwner ? (
            <Crown className="w-8 h-8 text-[#1f1209]" strokeWidth={2.4} />
          ) : (
            <Coins className="w-8 h-8 text-[#1f1209]" strokeWidth={2.4} />
          )}
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/25 border border-purple-300/40 text-[11px] font-bold uppercase tracking-wider text-purple-100 mb-2">
          <Sparkles className="w-3.5 h-3.5 text-[#fde047]" />
          <span>{gift.senderIsOwner ? 'Owner Drop!' : 'Dopes Gift!'}</span>
        </div>

        <h3 className="text-3xl font-black text-[#fde047] tracking-tight drop-shadow-[0_2px_12px_rgba(250,204,21,0.5)] tabular-nums">
          +{gift.amount} Dopes!
        </h3>

        <p className="text-sm font-semibold text-[#eef5ec] mt-1.5">
          Gifted to you by{' '}
          <span className="text-[#c084fc] font-extrabold">{gift.senderName}</span>
        </p>

        <button
          type="button"
          onClick={onDismiss}
          className="mt-5 w-full iphone-glass-btn iphone-glass-btn-primary py-2.5 rounded-xl text-xs font-bold text-white"
        >
          Awesome!
        </button>
      </div>
    </div>
  );
}
