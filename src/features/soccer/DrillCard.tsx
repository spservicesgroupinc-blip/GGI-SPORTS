import { Check, Crown, ListChecks } from 'lucide-react';
import DrillDiagram from './Diagrams';
import DrillTimer from './DrillTimer';
import { habitById, type Drill, type HabitId } from './data';

interface DrillCardProps {
  drill: Drill;
  /** Which habit ids are already checked off today. */
  doneHabits: HabitId[];
  onMarkHabit: (habit: HabitId) => void;
  /** Delay mount of the timer until needed (sheet/tab switches keep timers cheap). */
  timerActive?: boolean;
}

export default function DrillCard({ drill, doneHabits, onMarkHabit, timerActive = true }: DrillCardProps) {
  const linked = drill.habitIds.map(id => habitById(id)).filter(Boolean);
  const allLinkedDone = drill.habitIds.every(id => doneHabits.includes(id));

  return (
    <article className="animate-rise-in">
      {/* Media slot — inline SVG diagram, or mediaUrl (GIF/MP4) when provided */}
      <div className="relative rounded-3xl overflow-hidden bg-sunken aspect-[5/3] flex items-center justify-center">
        {drill.mediaUrl ? (
          <img src={drill.mediaUrl} alt={`Demo animation for ${drill.title}`} className="w-full h-full object-cover" loading="lazy" />
        ) : (
          <div className="w-3/4 max-w-[260px] h-full py-3 text-body-text">
            <DrillDiagram kind={drill.diagram} />
          </div>
        )}
        <span className="absolute top-3 left-3 px-3 min-h-[28px] flex items-center rounded-full bg-surface/90 backdrop-blur-sm text-xs font-bold text-ink">
          {drill.category}
        </span>
      </div>

      <h3 className="text-lg font-extrabold text-ink tracking-tight mt-4">{drill.title}</h3>
      <p className="text-sm text-body-text mt-0.5">{drill.setup}</p>

      {/* Coaching cues */}
      <ul className="mt-3 space-y-1.5">
        {drill.cues.map(cue => (
          <li key={cue} className="flex items-start gap-2 text-sm font-semibold text-ink">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-500 mt-[7px] shrink-0" aria-hidden="true" />
            {cue}
          </li>
        ))}
      </ul>

      {/* Rookie / Pro toggle */}
      <div className="grid grid-cols-2 gap-2 mt-4" role="group" aria-label="Difficulty">
        <div className="rounded-2xl bg-sunken px-3.5 py-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
            <span aria-hidden="true">🌱</span> Rookie
          </div>
          <p className="text-sm text-body-text mt-0.5">{drill.rookie}</p>
        </div>
        <div className="rounded-2xl bg-brand-100 px-3.5 py-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-text">
            <Crown className="w-3.5 h-3.5" aria-hidden="true" /> Pro
          </div>
          <p className="text-sm text-ink mt-0.5">{drill.pro}</p>
        </div>
      </div>

      {/* Built-in timer */}
      {timerActive && (
        <div className="mt-4 pt-4 border-t border-stroke/60">
          <DrillTimer drillId={drill.id} />
        </div>
      )}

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
            : 'bg-brand-700 hover:bg-brand-600 text-white shadow-brand'
        }`}
      >
        {allLinkedDone ? (
          <><Check className="w-5 h-5" /> Logged today — nice!</>
        ) : (
          <><ListChecks className="w-5 h-5" /> Mark Habit Done</>
        )}
      </button>
      {!allLinkedDone && linked.length > 0 && (
        <p className="text-xs text-muted text-center mt-1.5">
          Counts for: {linked.map(h => h!.title).join(' + ')}
        </p>
      )}
    </article>
  );
}
