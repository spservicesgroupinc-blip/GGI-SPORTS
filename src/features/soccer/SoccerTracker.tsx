import { useEffect, useState } from 'react';
import { BookOpen, CalendarCheck2, CircleHelp, Play } from 'lucide-react';
import TodayTab from './TodayTab';
import GuideTab from './GuideTab';
import TrainingWalkthrough from './TrainingWalkthrough';
import './training.css';
import SessionCoach from './SessionCoach';
import { ClubLogo } from '../../components/ClubUI';
import { HABITS, drillById, type HabitId } from './data';
import {
  loadLocal, saveLocal, scheduleSync, syncFromBackend,
  todayKey, mergeData, type SoccerData,
} from './store';

type Tab = 'guide' | 'today';

export default function SoccerTracker() {
  const [tab, setTab] = useState<Tab>('guide');
  const [data, setData] = useState<SoccerData>(loadLocal);
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const [sessionHabit, setSessionHabit] = useState<HabitId | null>(null);

  useEffect(() => {
    let active = true;
    void syncFromBackend(loadLocal()).then(merged => {
      if (active && merged) setData(current => mergeData(current, merged));
    });
    return () => { active = false; };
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

  const next = HABITS.find(h => !doneToday.includes(h.id));
  const habit = HABITS.find(h => h.id === sessionHabit);
  const drill = habit && drillById(habit.drillIds[0]);

  return (
    <main className="training flex-1 flex flex-col min-h-0 overflow-hidden bg-canvas">
      <header className="training-width training-nav">
        <div className="training-tabs" role="group" aria-label="Soccer training">
          <button aria-pressed={tab === 'guide'} onClick={() => setTab('guide')}>
            <BookOpen size={18} /> Guide
          </button>
          <button aria-pressed={tab === 'today'} onClick={() => setTab('today')}>
            <CalendarCheck2 size={18} /> Today
            <span className="training-count">{doneToday.length}/{HABITS.length}</span>
          </button>
        </div>
        <button className="training-help press" title="How training works" onClick={() => setWalkthroughOpen(true)} aria-label="How training works">
          <CircleHelp size={21} />
        </button>
      </header>
      <div key={tab} data-tab-scroll="start" className="flex-1 overflow-y-auto pb-4">
        <div className="training-width animate-fade-in">
          {tab === 'guide' ? (
            <>
              <section className="training-poster">
                <img src="/training/pitch.webp" alt="" fetchPriority="high" />
                <div className="poster-copy">
                  <p className="training-kicker"><ClubLogo /><span className="sr-only">GGI </span>Youth Sports</p>
                  <h1 className="training-type">Soccer <span>Training</span></h1>
                  <button className="training-start press" onClick={() => next ? setSessionHabit(next.id) : setTab('today')}>
                    {next ? <><Play fill="currentColor" size={16} /> Start session</> : <><CalendarCheck2 size={18} /> View progress</>}
                  </button>
                </div>
              </section>
              <GuideTab doneHabits={doneToday} onMarkHabit={markHabit} />
            </>
          ) : (
            <TodayTab data={data} onToggleHabit={toggleHabit} onSetRecord={setRecord} onSession={setSessionHabit} />
          )}
        </div>
      </div>
      {walkthroughOpen && <TrainingWalkthrough onClose={() => setWalkthroughOpen(false)} />}
      {habit && drill && (
        <SessionCoach habit={habit} drill={drill} alreadyDone={doneToday.includes(habit.id)}
          onClose={() => setSessionHabit(null)} onMarkHabit={markHabit} />
      )}
    </main>
  );
}
