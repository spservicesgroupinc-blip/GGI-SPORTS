import { useEffect, useState } from 'react';
import { BookOpen, CalendarCheck2 } from 'lucide-react';
import TodayTab from './TodayTab';
import GuideTab from './GuideTab';
import DrillSheet from './DrillSheet';
import { drillById, type HabitId } from './data';
import {
  loadLocal, saveLocal, scheduleSync, syncFromBackend,
  todayKey, emptyData, type SoccerData,
} from './store';

type Tab = 'today' | 'guide';

/**
 * Soccer Habit Tracker & Drill Guide — self-contained feature module.
 * Two internal sub-tabs (Today / Guide) sharing one habit-logging store.
 */
export default function SoccerTracker() {
  const [tab, setTab] = useState<Tab>('today');
  const [data, setData] = useState<SoccerData>(emptyData);
  const [sheetDrills, setSheetDrills] = useState<string[]>([]);
  const [sheetActive, setSheetActive] = useState<string | null>(null);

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

  const openHabitDrills = (drillIds: string[]) => {
    setSheetDrills(drillIds);
    setSheetActive(drillIds[0]);
  };

  const doneToday = data.logs[todayKey()] || [];

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden">
      <header className="pt-safe pb-3 px-4 md:px-8 bg-canvas/80 backdrop-blur-md sticky top-0 z-10 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <h1 className="text-xl font-extrabold text-ink tracking-tight">Soccer Training</h1>
          {/* Sub-tabs */}
          <div className="grid grid-cols-2 p-1 bg-sunken rounded-full gap-1 shrink-0" role="tablist" aria-label="Soccer section">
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
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 md:px-8 pb-28 md:pb-10">
        <div className="max-w-2xl mx-auto pt-2">
          {tab === 'today' ? (
            <TodayTab
              data={data}
              onToggleHabit={toggleHabit}
              onSetRecord={setRecord}
              onOpenDrills={openHabitDrills}
            />
          ) : (
            <GuideTab doneHabits={doneToday} onMarkHabit={markHabit} />
          )}
        </div>
      </div>

      {/* How-To slide-up sheet */}
      <DrillSheet
        drills={sheetDrills.map(id => drillById(id)).filter(Boolean) as NonNullable<ReturnType<typeof drillById>>[]}
        activeDrillId={sheetActive}
        onSelectDrill={setSheetActive}
        doneHabits={doneToday}
        onMarkHabit={markHabit}
        onClose={() => { setSheetDrills([]); setSheetActive(null); }}
      />
    </div>
  );
}
