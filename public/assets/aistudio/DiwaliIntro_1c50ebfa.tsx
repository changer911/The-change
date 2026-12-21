import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { AnimatedDiya } from '@/components/AnimatedDiya';
import { playChime } from '@/lib/sound';

const AUTO_CLOSE_MS = 6000;
const FADE_MS = 500;

const SPARKS = [
  { left: '12%', top: '18%', delay: '0s' },
  { left: '82%', top: '14%', delay: '0.6s' },
  { left: '24%', top: '70%', delay: '1.1s' },
  { left: '74%', top: '66%', delay: '0.3s' },
  { left: '50%', top: '10%', delay: '1.5s' },
  { left: '8%', top: '48%', delay: '0.9s' },
  { left: '92%', top: '44%', delay: '0.4s' },
];

export function DiwaliIntro() {
  const [phase, setPhase] = useState<'show' | 'leaving' | 'done'>('show');

  useEffect(() => {
    const leaveTimer = window.setTimeout(() => setPhase('leaving'), AUTO_CLOSE_MS);
    return () => window.clearTimeout(leaveTimer);
  }, []);

  useEffect(() => {
    if (phase !== 'leaving') return;
    const doneTimer = window.setTimeout(() => setPhase('done'), FADE_MS);
    return () => window.clearTimeout(doneTimer);
  }, [phase]);

  if (phase === 'done') return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Diwali update introduction"
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-gradient-to-b from-amber-50 via-orange-50 to-rose-100 px-6 transition-opacity duration-500 ${phase === 'leaving' ? 'opacity-0' : 'opacity-100'}`}
    >
      {SPARKS.map((spark, i) => (
        <Sparkles
          key={i}
          aria-hidden="true"
          className="absolute w-5 h-5 text-amber-400 animate-diwali-twinkle pointer-events-none"
          style={{ left: spark.left, top: spark.top, animationDelay: spark.delay }}
        />
      ))}

      <div className="relative flex flex-col items-center text-center max-w-md animate-diwali-rise">
        <AnimatedDiya />
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.25em] text-amber-700">Diwali Update</p>
        <h1 className="mt-2 text-3xl font-bold text-stone-900 leading-[1.2]">Happy Diwali</h1>
        <p className="mt-3 text-base text-stone-700 leading-[1.5]">
          This is the Diwali update. You can do many fun things in this update, explore and enjoy.
        </p>
        <button
          type="button"
          onClick={() => { playChime(); setPhase('leaving'); }}
          className="mt-8 px-6 py-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-white font-semibold shadow-lg shadow-amber-500/30 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.97]"
        >
          Explore the update
        </button>
      </div>
    </div>
  );
}
