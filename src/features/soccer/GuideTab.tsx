import { useMemo, useState } from 'react';
import DrillCard from './DrillCard';
import { CATEGORIES, DRILLS, type DrillCategory, type HabitId } from './data';

interface GuideTabProps {
  doneHabits: HabitId[];
  onMarkHabit: (habit: HabitId) => void;
}

export default function GuideTab({ doneHabits, onMarkHabit }: GuideTabProps) {
  const [category, setCategory] = useState<'All' | DrillCategory>('All');

  const drills = useMemo(
    () => (category === 'All' ? DRILLS : DRILLS.filter(d => d.category === category)),
    [category]
  );

  return (
    <div>
      {/* Category filter pills */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1" role="tablist" aria-label="Drill categories">
        {CATEGORIES.map(cat => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={category === cat}
            onClick={() => setCategory(cat)}
            className={`press shrink-0 min-h-[44px] px-4 rounded-full text-sm font-bold transition-colors ${
              category === cat ? 'bg-brand-700 text-white shadow-brand' : 'bg-surface shadow-soft text-body-text hover:text-ink'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Drill cards — single column, generous rhythm. key={category} replays
          the entrance stagger on every filter change. */}
      <div className="mt-4 space-y-8 max-w-xl mx-auto" key={category}>
        {drills.map((drill, i) => (
          <div
            key={drill.id}
            className="animate-rise-in"
            style={i > 0 ? { animationDelay: `${Math.min(i, 6) * 90}ms` } : undefined}
          >
            <DrillCard drill={drill} doneHabits={doneHabits} onMarkHabit={onMarkHabit} />
          </div>
        ))}
      </div>
    </div>
  );
}
