import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import DrillCard from './DrillCard';
import type { Drill, HabitId } from './data';

interface DrillSheetProps {
  /** Linked drills for the opened habit — first one is shown by default. */
  drills: Drill[];
  activeDrillId: string | null;
  onSelectDrill: (id: string) => void;
  doneHabits: HabitId[];
  onMarkHabit: (habit: HabitId) => void;
  onClose: () => void;
}

/**
 * Contextual bottom sheet (ERG-03): opens the linked drill over the current
 * screen without losing scroll position. Backdrop/Escape to dismiss.
 */
export default function DrillSheet({
  drills, activeDrillId, onSelectDrill, doneHabits, onMarkHabit, onClose,
}: DrillSheetProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (drills.length === 0) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drills.length, onClose]);

  if (drills.length === 0) return null;
  const drill = drills.find(d => d.id === activeDrillId) || drills[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center md:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={`How to: ${drill.title}`}
    >
      {/* Scrim */}
      <button
        type="button"
        aria-label="Close drill"
        onClick={onClose}
        className="absolute inset-0 bg-ink/30 backdrop-blur-[2px] animate-fade-in"
      />
      {/* Sheet panel */}
      <div className="relative w-full md:max-w-lg max-h-[92dvh] overflow-y-auto overscroll-contain bg-canvas rounded-t-[28px] md:rounded-3xl px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+24px)] animate-sheet-up shadow-float">
        <div className="sticky top-0 bg-canvas/95 backdrop-blur-sm -mx-5 px-5 pt-1 pb-2 z-10 flex items-center justify-between">
          {/* drag handle affordance */}
          <span className="absolute left-1/2 -translate-x-1/2 top-1.5 w-10 h-1.5 rounded-full bg-stroke" aria-hidden="true" />
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-brand-text pt-2">How-To</span>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close drill"
            className="press mt-2 min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-muted hover:text-ink"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Linked-drill chips when the habit teaches more than one drill */}
        {drills.length > 1 && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-3 -mx-1 px-1" role="tablist" aria-label="Linked drills">
            {drills.map(d => (
              <button
                key={d.id}
                type="button"
                role="tab"
                aria-selected={d.id === drill.id}
                onClick={() => onSelectDrill(d.id)}
                className={`press shrink-0 min-h-[40px] px-3.5 rounded-full text-sm font-semibold transition-colors ${
                  d.id === drill.id ? 'bg-brand-700 text-white shadow-brand' : 'bg-sunken text-body-text hover:text-ink'
                }`}
              >
                {d.title}
              </button>
            ))}
          </div>
        )}

        <DrillCard
          key={drill.id}
          drill={drill}
          doneHabits={doneHabits}
          onMarkHabit={onMarkHabit}
        />
      </div>
    </div>
  );
}
