import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Megaphone, Trophy, X } from 'lucide-react';

/** Shown once per device; replayable from the header help button. */
export const WALKTHROUGH_KEY = 'ggi_soccer_walkthrough_v1';

interface TrainingWalkthroughProps {
  open: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    icon: BookOpen,
    kicker: 'The Guide',
    title: 'Pick your drill',
    body: 'Every drill with its diagram, coaching cues, and Rookie/Pro levels. Set the built-in timer and train.',
  },
  {
    icon: Megaphone,
    kicker: 'Coached sessions',
    title: 'Tap a habit, train with your coach',
    body: 'On Today, tapping a habit starts a guided session — warm-up, coached rounds, final push. It logs itself when you finish. In a hurry? The circle logs it without a session.',
  },
  {
    icon: Trophy,
    kicker: 'Bank the week',
    title: 'Stamp 4 days to win the week',
    body: 'Any training stamps the day. Bank 4 stamps to beat the week goal, set personal bests, and unlock badges.',
  },
] as const;

/**
 * First-run walkthrough for the training section: three one-glance steps,
 * swipeable with Back/Next, always skippable. Replays from the header
 * help button.
 */
export default function TrainingWalkthrough({ open, onClose }: TrainingWalkthroughProps) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setDir(1);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const s = STEPS[step];
  const Icon = s.icon;
  const last = step === STEPS.length - 1;

  const go = (next: number) => {
    setDir(next > step ? 1 : -1);
    setStep(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center md:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="How soccer training works"
    >
      <button
        type="button"
        aria-label="Skip walkthrough"
        onClick={onClose}
        className="absolute inset-0 bg-ink/30 backdrop-blur-[2px] animate-fade-in"
      />
      <div className="relative w-full md:max-w-md bg-canvas rounded-t-[28px] md:rounded-3xl px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+24px)] animate-sheet-up shadow-float">
        {/* Progress + skip */}
        <div className="flex items-center justify-between pt-1 pb-4">
          <div className="flex items-center gap-1.5" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
            {STEPS.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all duration-300 ${i === step ? 'w-6 bg-brand-600' : 'w-1.5 bg-stroke'}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Skip walkthrough"
            className="press min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-muted hover:text-ink"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step content — slides with direction */}
        <div key={step} className={dir === 1 ? 'animate-slide-in-right' : 'animate-slide-in-left'}>
          <div className="relative rounded-3xl bg-brand-100 aspect-[5/2] flex items-center justify-center overflow-hidden">
            <span aria-hidden="true" className="absolute left-6 top-1/2 -translate-y-1/2 flex flex-col gap-1.5">
              <span className="w-2 h-2 rounded-full bg-brand-300" />
              <span className="w-2 h-2 rounded-full bg-brand-300/60" />
              <span className="w-2 h-2 rounded-full bg-brand-300/30" />
            </span>
            <span className="w-20 h-20 rounded-full bg-surface shadow-soft flex items-center justify-center">
              <Icon className="w-10 h-10 text-brand-600" aria-hidden="true" />
            </span>
            <span aria-hidden="true" className="absolute right-6 top-1/2 -translate-y-1/2 flex flex-col gap-1.5">
              <span className="w-2 h-2 rounded-full bg-brand-300/30" />
              <span className="w-2 h-2 rounded-full bg-brand-300/60" />
              <span className="w-2 h-2 rounded-full bg-brand-300" />
            </span>
          </div>

          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand-text mt-4">{s.kicker}</p>
          <h2 className="text-2xl font-extrabold text-ink tracking-tight mt-1">{s.title}</h2>
          <p className="text-[15px] text-body-text leading-relaxed mt-2">{s.body}</p>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2.5 mt-5">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => go(step - 1)}
              className="press min-h-[50px] px-5 rounded-full bg-sunken border border-stroke text-body-text hover:text-ink font-bold flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4.5 h-4.5" /> Back
            </button>
          ) : (
            <span className="flex-1" />
          )}
          <button
            type="button"
            onClick={last ? onClose : () => go(step + 1)}
            className="press flex-1 min-h-[50px] rounded-full bg-brand-700 hover:bg-brand-600 text-white font-extrabold shadow-brand flex items-center justify-center gap-2"
          >
            {last ? "Let's train!" : 'Next'}
            <ArrowRight className="w-4.5 h-4.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
