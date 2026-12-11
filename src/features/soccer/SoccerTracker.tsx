import { useEffect, useState } from 'react';
import { BookOpen, CalendarCheck2, HelpCircle } from 'lucide-react';
import TodayTab from './TodayTab';
import GuideTab from './GuideTab';
import TrainingWalkthrough, { WALKTHROUGH_KEY } from './TrainingWalkthrough';
import { type HabitId } from './data';
import {
  loadLocal, saveLocal, scheduleSync, syncFromBackend,
  todayKey, emptyData, type SoccerData,
} from './store';

type Tab = 'guide' | 'today';

/**
 * Soccer Habit Tracker & Drill Guide — self-contained feature module.
 * Guide is the landing tab (learn the drill first); Today is where sessions
 * run and habits log. First visit opens a three-step walkthrough.
 */
export default function SoccerTracker() {
  const [tab, setTab] = useState<Tab>('guide');
  const [data, setData] = useState<SoccerData>(emptyData);
  const [walkthroughOpen, setWalkthroughOpen] = useState(
    () => localStorage.getItem(WALKTHROUGH_KEY) !== '1'
  );

  const closeWalkthrough = () => {
    localStorage.setItem(WALKTHROUGH_KEY, '1');
    setWalkthroughOpen(false);
  };

  // hydrate from localStorage, then merge anything newer from the backend
  useEffect(() => {
    const local = loadLocal();
    setData(local);
    void syncFromBackend(local).then(merged => {
      if (merged) setData(merged);
    });
  }, []);

  // persist every data change (pure updaters above; side effects live here)
  useEffect(() => {
    saveLocal(data);
    scheduleSync(data);
  }, [data]);

  const toggleHabit = (habitId: HabitId) => {
    setData(d => {
      const day = todayKey();
      const current = d.logs[day] || [];
      const nextList = current.includes(habitId)
        ? current.filter(h => h !== habitId)
        : [...current, habitId];
      return { ...d, logs: { ...d.logs, [day]: nextList } };
    });
  };

  /** Used by the drill cards' "Mark Habit Done" — always turns the habit ON. */
  const markHabit = (habitId: HabitId) => {
    setData(d => {
      const day = todayKey();
      const current = d.logs[day] || [];
      if (current.includes(habitId)) return d;
      return { ...d, logs: { ...d.logs, [day]: [...current, habitId] } };
    });
  };

  const setRecord = (which: 'jugglePb' | 'wallPb', value: number) => {
    setData(d => ({
      ...d,
      records: {
        ...d.records,
        [which]: which === 'wallPb' ? (value > 0 ? value : null) : value,
      },
    }));
  };

  const doneToday = data.logs[todayKey()] || [];

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden">
      <header className="pt-safe pb-3 px-4 md:px-8 bg-canvas/80 backdrop-blur-md sticky top-0 z-10 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <h1 className="text-xl font-extrabold text-ink tracking-tight">Soccer Training</h1>
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Replay the walkthrough any time */}
            <button
              type="button"
              onClick={() => setWalkthroughOpen(true)}
              aria-label="How training works"
              title="How training works"
              className="press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-muted hover:text-ink hover:bg-sunken/60"
            >
              <HelpCircle className="w-5 h-5" />
            </button>
            {/* Sub-tabs — Guide first: learn the drill, then run the day */}
            <div className="grid grid-cols-2 p-1 bg-sunken rounded-full gap-1" role="tablist" aria-label="Soccer section">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'guide'}
                onClick={() => setTab('guide')}
                className={`press min-h-[44px] px-3.5 rounded-full text-sm font-semibold flex items-center gap-1.5 transition-colors ${
                  tab === 'guide' ? 'bg-surface text-ink shadow-soft' : 'text-body-text hover:text-ink'
                }`}
              >
                <BookOpen className="w-4 h-4" /> Guide
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'today'}
                onClick={() => setTab('today')}
                className={`press min-h-[44px] px-3.5 rounded-full text-sm font-semibold flex items-center gap-1.5 transition-colors ${
                  tab === 'today' ? 'bg-surface text-ink shadow-soft' : 'text-body-text hover:text-ink'
                }`}
              >
                <CalendarCheck2 className="w-4 h-4" /> Today
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 md:px-8 pb-28 md:pb-10">
        <div className="max-w-2xl mx-auto pt-2">
          {/* key={tab} re-runs the entrance on every switch — no hard cut */}
          <div key={tab} className="animate-fade-in">
            {tab === 'guide' ? (
              <GuideTab doneHabits={doneToday} onMarkHabit={markHabit} />
            ) : (
              <TodayTab
                data={data}
                onToggleHabit={toggleHabit}
                onSetRecord={setRecord}
              />
            )}
          </div>
        </div>
      </div>

      {/* First-run walkthrough — three steps, skippable, replayable */}
      <TrainingWalkthrough open={walkthroughOpen} onClose={closeWalkthrough} />
    </div>
  );
}
