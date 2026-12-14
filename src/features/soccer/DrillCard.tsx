import { Check, Crown, ListChecks, Sprout } from 'lucide-react';
import TrainingSheet from './TrainingSheet';
import DrillDiagram from './Diagrams';
import DrillTimer from './DrillTimer';
import { habitById, type Drill, type HabitId } from './data';

interface DrillCardProps {
  drill: Drill;
  /** Which habit ids are already checked off today. */
  doneHabits: HabitId[];
  onMarkHabit: (habit: HabitId) => void;
  onClose: () => void;
}

export default function DrillCard({ drill, doneHabits, onMarkHabit, onClose }: DrillCardProps) {
  const linked = drill.habitIds.map(id => habitById(id)).filter(Boolean);
  const allLinkedDone = drill.habitIds.every(id => doneHabits.includes(id));

  return (
    <TrainingSheet label={drill.title} kicker={drill.category} onClose={onClose}>
      <h2 className="training-type text-3xl">{drill.title}</h2>
      <p className="text-base text-body-text mt-2">{drill.setup}</p>
      <div className="tactics-board">
        {drill.mediaUrl ? (
          <img src={drill.mediaUrl} alt={drill.title} className="w-full h-full object-cover" />
        ) : <DrillDiagram kind={drill.diagram} />}
      </div>
      <DrillTimer drillId={drill.id} />

      {/* Coaching cues */}
      <ul className="mt-4 pt-4 border-t border-stroke/60 space-y-2">
        {drill.cues.map(cue => (
          <li key={cue} className="flex items-start gap-2 text-base font-semibold text-ink">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-500 mt-[9px] shrink-0" aria-hidden="true" />
            {cue}
          </li>
        ))}
      </ul>

      {/* Rookie / Pro levels — stacked rows, never two columns of sentences */}
      <div className="mt-4 space-y-2" role="group" aria-label="Difficulty">
        <div className="rounded-2xl bg-sunken px-3.5 py-2.5 flex items-start gap-2.5">
          <span className="w-[72px] shrink-0 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted mt-0.5">
            <Sprout className="w-3.5 h-3.5" aria-hidden="true" /> Rookie
          </span>
          <p className="text-sm text-body-text min-w-0">{drill.rookie}</p>
        </div>
        <div className="rounded-2xl bg-brand-100 px-3.5 py-2.5 flex items-start gap-2.5">
          <span className="w-[72px] shrink-0 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-text mt-0.5">
            <Crown className="w-3.5 h-3.5" aria-hidden="true" /> Pro
          </span>
          <p className="text-sm text-ink min-w-0">{drill.pro}</p>
        </div>
      </div>

      {/* Completion CTA */}
      <button
        type="button"
        onClick={() => {
          if (allLinkedDone) return;
          drill.habitIds.forEach(h => { if (!doneHabits.includes(h)) onMarkHabit(h); });
        }}
        disabled={allLinkedDone}
        aria-label={
          allLinkedDone
            ? `${drill.title} already logged today`
            : `Mark habit done for ${linked.map(h => h!.title).join(' and ')}`
        }
        className={`press mt-4 w-full min-h-[48px] rounded-full flex items-center justify-center gap-2 text-base font-bold transition-colors ${
          allLinkedDone
            ? 'bg-success/15 text-success-text'
            : 'bg-brand-700 hover:bg-brand-800 text-white shadow-brand'
        }`}
      >
        {allLinkedDone ? (
          <><Check className="w-5 h-5" /> Logged today — nice!</>
        ) : (
          <><ListChecks className="w-5 h-5" /> Log this drill</>
        )}
      </button>
      {!allLinkedDone && linked.length > 0 && (
        <p className="text-xs text-muted text-center mt-1.5">
          Counts for: {linked.map(h => h!.title).join(' + ')}
        </p>
      )}
    </TrainingSheet>
  );
}
