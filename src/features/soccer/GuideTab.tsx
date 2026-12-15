import { useState } from 'react';
import { ArrowUpRight, ChevronDown, LayoutGrid, List, Check } from 'lucide-react';
import DrillCard from './DrillCard';
import { CATEGORIES, DRILLS, type Drill, type DrillCategory, type HabitId } from './data';

interface GuideTabProps {
  doneHabits: HabitId[];
  onMarkHabit: (habit: HabitId) => void;
}

export default function GuideTab({ doneHabits, onMarkHabit }: GuideTabProps) {
  const [category, setCategory] = useState<'All' | DrillCategory>('All');
  const [compact, setCompact] = useState(false);
  const [selected, setSelected] = useState<Drill | null>(null);
  const drills = DRILLS.filter(d => category === 'All' || d.category === category);

  return (
    <section aria-labelledby="library-heading">
      <div className="library-tools">
        <h2 id="library-heading" className="sr-only">Drill library</h2>
        <label className="library-filter">
          <span className="sr-only">Drill category</span>
          <select value={category} onChange={event => setCategory(event.target.value as typeof category)}>
            {CATEGORIES.map(cat => (
              <option key={cat} value={cat}>{cat === 'All' ? 'All drills' : cat}</option>
            ))}
          </select>
          <ChevronDown size={18} aria-hidden="true" />
        </label>
        <div className="library-switch" role="group" aria-label="Library layout">
          <button aria-label="Grid view" aria-pressed={!compact} onClick={() => setCompact(false)}><LayoutGrid size={19} /></button>
          <button aria-label="List view" aria-pressed={compact} onClick={() => setCompact(true)}><List size={21} /></button>
        </div>
      </div>
      <div className={compact ? 'drill-list' : 'drill-grid'} key={category}>
        {drills.map((drill, i) => {
          const logged = drill.habitIds.every(id => doneHabits.includes(id));
          const number = String(DRILLS.indexOf(drill) + 1).padStart(2, '0');
          return (
            <button key={drill.id} className="drill-tile animate-rise-in" style={{ animationDelay: i * 40 + 'ms' }}
              onClick={() => setSelected(drill)} aria-label={drill.title + (logged ? ' · Habits logged today' : '')}>
              <span className="drill-image">
                <img src={'/training/' + drill.id + '.webp'} alt="" loading={i < 3 ? 'eager' : 'lazy'} />
                <span className="drill-index training-type" aria-hidden="true">{number}</span>
              </span>
              <span className="drill-caption">
                <span className="training-kicker">{drill.category}</span>
                <span className="drill-title">{drill.title}</span>
              </span>
              <span className="drill-action" data-logged={logged}>
                {logged ? <Check size={18} strokeWidth={3} /> : <ArrowUpRight size={20} strokeWidth={2.4} />}
              </span>
            </button>
          );
        })}
      </div>
      {selected && <DrillCard drill={selected} doneHabits={doneHabits} onMarkHabit={onMarkHabit} onClose={() => setSelected(null)} />}
    </section>
  );
}
