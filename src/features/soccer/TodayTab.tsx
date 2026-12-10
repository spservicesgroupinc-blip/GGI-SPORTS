import { useEffect, useMemo, useState } from 'react';
import { Award, Check, HelpCircle, Lock, Minus, PartyPopper, Pencil, Plus, Trophy, X } from 'lucide-react';
import {
  DAY_LABELS, todayKey, weekKeys, parseKey,
  currentWeeklyStreak, completedWeeksTotal, longestWeeklyStreak,
  totalHabitLogs, countHabit, type SoccerData,
} from './store';
import { BADGES, HABITS, drillById, type HabitId } from './data';
import SessionCoach from './SessionCoach';

interface TodayTabProps {
  data: SoccerData;
  onToggleHabit: (habitId: HabitId) => void;
  onSetRecord: (which: 'jugglePb' | 'wallPb', value: number) => void;
  onOpenDrills: (drillIds: string[]) => void;
}

type Which = 'jugglePb' | 'wallPb';

/**
 * Daily training screen.
 * Hierarchy: today's checklist first, week progress second, records and
 * milestones third — the action a kid opens the tab to take is never buried.
 */
export default function TodayTab({ data, onToggleHabit, onSetRecord, onOpenDrills }: TodayTabProps) {
  const [editWhich, setEditWhich] = useState<Which | null>(null);
  const [editValue, setEditValue] = useState(0);
  const [celebrate, setCelebrate] = useState<string | null>(null);
  const [sessionHabit, setSessionHabit] = useState<HabitId | null>(null);

  const today = todayKey();
  const week = useMemo(() => weekKeys(new Date()), []);
  const stamped = week.map(k => (data.logs[k]?.length || 0) > 0);
  const stampCount = stamped.filter(Boolean).length;
  const GOAL = 4;
  const weekComplete = stampCount >= GOAL;
  const streak = useMemo(() => currentWeeklyStreak(data.logs), [data.logs]);
  const longest = useMemo(() => longestWeeklyStreak(data.logs), [data.logs]);

  const doneToday = data.logs[today] || [];
  const doneCount = HABITS.filter(h => doneToday.includes(h.id)).length;
  const allDone = doneCount === HABITS.length;

  // celebrate the moment the week goal is reached
  const [celebratedWeek, setCelebratedWeek] = useState<string | null>(null);
  useEffect(() => {
    if (weekComplete && celebratedWeek !== week[0]) {
      setCelebratedWeek(week[0]);
      setCelebrate('4 days this week — goal smashed!');
      const t = setTimeout(() => setCelebrate(null), 2600);
      return () => clearTimeout(t);
    }
    if (!weekComplete) setCelebratedWeek(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekComplete]);

  const openEdit = (which: Which) => {
    const current = which === 'jugglePb' ? data.records.jugglePb : data.records.wallPb ?? 0;
    setEditValue(current);
    setEditWhich(which);
  };

  const saveRecord = () => {
    if (!editWhich) return;
    const prev = editWhich === 'jugglePb' ? data.records.jugglePb : data.records.wallPb ?? Infinity;
    const better = editWhich === 'jugglePb' ? editValue > prev : editValue < prev;
    const changed = editWhich === 'jugglePb' ? editValue !== data.records.jugglePb : editValue !== data.records.wallPb;
    if (changed) {
      onSetRecord(editWhich, editValue);
      if (better) {
        setCelebrate(editWhich === 'jugglePb' ? `New juggling PB: ${editValue} touches!` : `New record: 50 wall passes in ${editValue}s!`);
        setTimeout(() => setCelebrate(null), 2600);
      }
    }
    setEditWhich(null);
  };

  const unlocked = useMemo(() => {
    const total = totalHabitLogs(data.logs);
    return {
      'first-session': total >= 1,
      'two-footed': countHabit(data.logs, 'weakfoot') >= 5,
      'juggle-club': data.records.jugglePb >= 10,
      'four-weeks': completedWeeksTotal(data.logs) >= 4,
    } as Record<string, boolean>;
  }, [data]);

  const unlockedCount = BADGES.filter(b => unlocked[b.id]).length;
  const nextLocked = BADGES.find(b => !unlocked[b.id]);
  const daysToGoal = Math.max(0, GOAL - stampCount);

  return (
    <div className="space-y-6">
      {celebrate && (
        <div
          role="status"
          className="animate-pop-in flex items-center gap-3 rounded-2xl bg-brand-100 px-4 py-3"
        >
          <span
            className="w-9 h-9 rounded-full bg-brand-700 text-white flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <PartyPopper className="w-5 h-5" />
          </span>
          <p className="text-sm font-extrabold text-ink">{celebrate}</p>
        </div>
      )}

      {/* 1 — the daily action */}
      <section aria-labelledby="today-habits-heading" className="animate-rise-in">
        <div className="flex items-end justify-between gap-3 px-1 mb-2.5">
          <div>
            <h2 id="today-habits-heading" className="text-xl font-extrabold text-ink tracking-tight">
              Today's habits
            </h2>
            <p className="text-xs text-muted mt-0.5">Tap a habit for a coached session — or the circle to check it off.</p>
          </div>
          <span
            className={`shrink-0 inline-flex items-center gap-1 min-h-[32px] px-3 rounded-full text-xs font-extrabold tabular ${
              allDone ? 'bg-brand-700 text-white shadow-brand' : 'bg-sunken text-ink'
            }`}
            aria-label={`${doneCount} of ${HABITS.length} habits complete`}
          >
            {allDone && <Check className="w-3.5 h-3.5" strokeWidth={3} aria-hidden="true" />}
            {allDone ? 'All done' : `${doneCount} of ${HABITS.length}`}
          </span>
        </div>

        <div className="rounded-3xl bg-surface shadow-soft overflow-hidden">
          {HABITS.map(habit => {
            const done = doneToday.includes(habit.id);
            const drill = habit.drillIds.length > 0 ? habit.drillIds[0] : null;
            return (
              <div key={habit.id} className="flex items-stretch border-t border-stroke/60 first:border-t-0">
                {/* Quick toggle — for checking off without a full session */}
                <button
                  type="button"
                  onClick={() => onToggleHabit(habit.id)}
                  aria-pressed={done}
                  aria-label={`${habit.title} — ${done ? 'completed today, tap to undo' : 'tap to check off without a session'}`}
                  className="press w-14 shrink-0 flex items-center justify-start pl-4 hover:bg-sunken/40"
                >
                  <span
                    className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                      done ? 'bg-brand-700 border-brand-700 text-white' : 'border-stroke bg-surface'
                    }`}
                    aria-hidden="true"
                  >
                    {done && <Check className="w-4 h-4" strokeWidth={3} />}
                  </span>
                </button>
                {/* Main tap — launches the coach-led guided session */}
                <button
                  type="button"
                  onClick={() => setSessionHabit(habit.id)}
                  aria-label={`Start coached session: ${habit.title}`}
                  className="press flex-1 min-w-0 min-h-[60px] py-2.5 pr-1 flex items-center gap-3 text-left hover:bg-sunken/40 active:bg-sunken/60"
                >
                  <span className="flex-1 min-w-0">
                    <span className={`block text-[15px] font-bold leading-snug ${done ? 'text-muted' : 'text-ink'}`}>
                      {habit.title}
                    </span>
                    <span className={`block text-[13px] leading-snug mt-0.5 truncate ${done ? 'text-brand-text font-semibold' : 'text-muted'}`}>
                      {done ? 'Done today' : habit.detail}
                    </span>
                  </span>
                </button>
                {drill && (
                  <button
                    type="button"
                    onClick={() => onOpenDrills(habit.drillIds)}
                    aria-label={`How to do ${habit.title}`}
                    title="How-To"
                    className="press w-12 shrink-0 flex items-center justify-center text-muted hover:text-brand-text hover:bg-sunken/40"
                  >
                    <HelpCircle className="w-5 h-5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2 — week goal, kept to one compact card */}
      <section aria-labelledby="week-heading" className="animate-rise-in animate-delay-100">
        <div className="rounded-3xl bg-surface shadow-soft px-4 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="week-heading" className="text-base font-extrabold text-ink">This week</h2>
              <p className="text-xs text-muted mt-0.5">
                {weekComplete
                  ? 'Goal complete — extra days are bonus stamps.'
                  : `${daysToGoal} more day${daysToGoal === 1 ? '' : 's'} to bank the week`}
              </p>
            </div>
            <span
              className={`shrink-0 inline-flex items-center gap-1 min-h-[32px] px-3 rounded-full text-xs font-extrabold tabular ${
                weekComplete ? 'bg-brand-700 text-white shadow-brand' : 'bg-sunken text-ink'
              }`}
              aria-label={`${stampCount} of ${GOAL} goal days stamped`}
            >
              {weekComplete ? (
                <>
                  <Check className="w-3.5 h-3.5" strokeWidth={3} aria-hidden="true" /> Goal met
                </>
              ) : (
                <>{Math.min(stampCount, GOAL)} / {GOAL} days</>
              )}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 mt-3" role="list" aria-label="Days of this week">
            {week.map((key, i) => {
              const isToday = key === today;
              const isFuture = key > today;
              const dayName = parseKey(key).toLocaleDateString(undefined, { weekday: 'long' });
              return (
                <div
                  key={key}
                  role="listitem"
                  aria-label={`${dayName}: ${stamped[i] ? 'stamped' : isFuture ? 'upcoming' : 'not stamped yet'}`}
                  className={`h-[52px] rounded-xl flex flex-col items-center justify-center gap-0.5 ${
                    stamped[i]
                      ? 'bg-brand-700 text-white'
                      : isFuture
                        ? 'bg-sunken/60 text-muted'
                        : isToday
                          ? 'bg-brand-50 text-ink ring-1 ring-inset ring-brand-400'
                          : 'bg-sunken text-muted'
                  }`}
                >
                  <span className={`text-[9px] font-extrabold uppercase tracking-wide ${stamped[i] ? 'text-white/80' : ''}`}>
                    {DAY_LABELS[i]}
                  </span>
                  {stamped[i] ? (
                    <Check className="w-4 h-4" strokeWidth={3} />
                  ) : (
                    <span className="text-xs font-bold tabular">{parseKey(key).getDate()}</span>
                  )}
                </div>
              );
            })}
          </div>

          <p className="text-[11px] leading-snug text-muted mt-2.5 flex items-start gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-brand-600 shrink-0 mt-px" aria-hidden="true" />
            Any habit stamps the day. Four stamped days banks the week.
          </p>
        </div>
      </section>

      {/* 3 — records and badges in one compact card */}
      <section aria-labelledby="progress-heading" className="animate-rise-in animate-delay-200">
        <div className="flex items-baseline justify-between px-1 mb-2">
          <h2 id="progress-heading" className="text-xs font-extrabold text-muted uppercase tracking-[0.14em]">
            Your progress
          </h2>
          <span className="text-[11px] text-muted tabular">
            {unlockedCount} of {BADGES.length} milestones
          </span>
        </div>

        <div className="rounded-3xl bg-surface shadow-soft overflow-hidden">
          <div>
            <div className="px-4 pt-3.5 pb-2">
              <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-muted">Personal bests</h3>
            </div>
            <div role="list" aria-label="Personal bests">
              <PBRow
                label="Juggling PB"
                value={`${data.records.jugglePb}`}
                unit="touches"
                onClick={() => openEdit('jugglePb')}
              />
              <PBRow
                label="50 wall passes"
                value={data.records.wallPb === null ? '—' : `${data.records.wallPb}`}
                unit="seconds"
                onClick={() => openEdit('wallPb')}
              />
              <PBRow
                label="Weekly streak"
                value={`${Math.max(longest, streak)}`}
                unit="weeks best"
                readOnly
              />
            </div>
          </div>

          <div className="border-t border-stroke/60 px-4 py-3.5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-muted mb-2.5">Milestones</h3>
            <ul role="list" className="grid grid-cols-4 gap-2">
              {BADGES.map(badge => {
                const isUnlocked = unlocked[badge.id];
                return (
                  <li
                    key={badge.id}
                    title={`${badge.title} — ${badge.hint}`}
                    className="flex flex-col items-center gap-1.5 text-center"
                  >
                    <span
                      className={`w-10 h-10 rounded-full flex items-center justify-center ${
                        isUnlocked ? 'bg-brand-700 text-white shadow-brand' : 'bg-sunken text-muted'
                      }`}
                      aria-hidden="true"
                    >
                      {isUnlocked ? <Award className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
                    </span>
                    <span className={`text-[11px] font-bold leading-tight ${isUnlocked ? 'text-ink' : 'text-muted'}`}>
                      {badge.title}
                    </span>
                    <span className="sr-only">{isUnlocked ? 'Unlocked.' : `Locked. ${badge.hint}.`}</span>
                  </li>
                );
              })}
            </ul>
            <p className="text-[11px] leading-snug text-muted mt-3">
              {nextLocked ? (
                <>Next up: <span className="font-semibold text-body-text">{nextLocked.hint}</span></>
              ) : (
                'All milestones unlocked — legend.'
              )}
            </p>
          </div>
        </div>

        {/* Inline record editor */}
        {editWhich && (
          <div
            role="group"
            aria-label={editWhich === 'jugglePb' ? 'Edit juggling personal best' : 'Edit wall pass record'}
            className="mt-2 rounded-2xl bg-surface border border-stroke/60 shadow-float p-4 animate-pop-in"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-extrabold text-ink">
                {editWhich === 'jugglePb' ? 'Juggling PB' : 'Fastest 50 wall passes'}
              </p>
              <button
                type="button"
                onClick={() => setEditWhich(null)}
                aria-label="Cancel editing record"
                className="press min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-muted hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 mt-1">
              <button
                type="button"
                onClick={() => setEditValue(v => Math.max(editWhich === 'jugglePb' ? 0 : 1, v - 1))}
                aria-label="Decrease value"
                className="press min-h-[44px] min-w-[44px] rounded-full bg-sunken flex items-center justify-center text-ink"
              >
                <Minus className="w-5 h-5" />
              </button>
              <span className="text-2xl font-extrabold text-ink tabular">
                {editValue}
                <span className="text-xs text-muted font-bold ml-1">{editWhich === 'jugglePb' ? 'touches' : 'sec'}</span>
              </span>
              <button
                type="button"
                onClick={() => setEditValue(v => v + 1)}
                aria-label="Increase value"
                className="press min-h-[44px] min-w-[44px] rounded-full bg-sunken flex items-center justify-center text-ink"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
            <button
              type="button"
              onClick={saveRecord}
              className="press mt-3 w-full min-h-[44px] rounded-full bg-brand-700 hover:bg-brand-600 text-white font-bold shadow-brand"
            >
              Save best
            </button>
          </div>
        )}
      </section>

      {/* Coach-led guided session — opened by tapping a habit row */}
      {sessionHabit && (() => {
        const habit = HABITS.find(h => h.id === sessionHabit);
        const drill = habit ? drillById(habit.drillIds[0]) : undefined;
        if (!habit || !drill) return null;
        return (
          <SessionCoach
            habit={habit}
            drill={drill}
            alreadyDone={doneToday.includes(habit.id)}
            onClose={() => setSessionHabit(null)}
            onMarkHabit={onToggleHabit}
          />
        );
      })()}
    </div>
  );
}

function PBRow({
  label, value, unit, onClick, readOnly = false,
}: {
  label: string;
  value: string;
  unit: string;
  onClick?: () => void;
  readOnly?: boolean;
}) {
  const content = (
    <>
      <span className="flex items-center gap-1.5 min-w-0">
        <span className="text-[15px] font-semibold text-ink truncate">{label}</span>
        {!readOnly && <Pencil className="w-3.5 h-3.5 text-muted shrink-0" aria-hidden="true" />}
      </span>
      <span className="shrink-0 text-base font-extrabold text-ink tabular leading-none">
        {value}
        <span className="ml-1 text-xs font-bold text-muted">{unit}</span>
      </span>
    </>
  );

  const classes =
    'w-full min-h-[52px] px-4 py-2.5 flex items-center justify-between gap-3 border-t border-stroke/60 first:border-t-0';

  if (readOnly) {
    return <div className={classes} role="listitem">{content}</div>;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      role="listitem"
      aria-label={`${label}: ${value} ${unit}. Tap to update.`}
      className={`press text-left ${classes} hover:bg-sunken/40 active:bg-sunken/60`}
    >
      {content}
    </button>
  );
}
