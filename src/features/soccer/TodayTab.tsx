import { useEffect, useMemo, useState } from 'react';
import { Award, Check, Flame, HelpCircle, Lock, Minus, PartyPopper, Plus, Trophy, X } from 'lucide-react';
import {
  DAY_LABELS, todayKey, weekKeys, parseKey,
  currentWeeklyStreak, completedWeeksTotal, longestWeeklyStreak,
  totalHabitLogs, countHabit, type SoccerData,
} from './store';
import { BADGES, HABITS, type HabitId } from './data';

interface TodayTabProps {
  data: SoccerData;
  onToggleHabit: (habitId: HabitId) => void;
  onSetRecord: (which: 'jugglePb' | 'wallPb', value: number) => void;
  onOpenDrills: (drillIds: string[]) => void;
}

type Which = 'jugglePb' | 'wallPb';

const CONFETTI_COLORS = ['#F97316', '#FDBA74', '#1D4ED8', '#4ADE80', '#FBBF24'];
const CONFETTI_LEFTS = [10, 24, 38, 52, 66, 80, 92];

export default function TodayTab({ data, onToggleHabit, onSetRecord, onOpenDrills }: TodayTabProps) {
  const [editWhich, setEditWhich] = useState<Which | null>(null);
  const [editValue, setEditValue] = useState(0);
  const [celebrate, setCelebrate] = useState<string | null>(null);

  const today = todayKey();
  const week = useMemo(() => weekKeys(new Date()), []);
  const stamped = week.map(k => (data.logs[k]?.length || 0) > 0);
  const stampCount = stamped.filter(Boolean).length;
  const GOAL = 4;
  const weekComplete = stampCount >= GOAL;
  const streak = useMemo(() => currentWeeklyStreak(data.logs), [data.logs]);
  const longest = useMemo(() => longestWeeklyStreak(data.logs), [data.logs]);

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

  const PB_STEPS: Record<Which, number> = { jugglePb: 1, wallPb: 1 };

  return (
    <div className="space-y-5">
      {/* Celebration toast */}
      {celebrate && (
        <div className="relative overflow-hidden rounded-3xl bg-brand-100 px-5 py-4 animate-pop-in" role="status">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-16">
            {CONFETTI_LEFTS.map((left, i) => (
              <span
                key={i}
                className="confetti-piece"
                style={{
                  left: `${left}%`,
                  backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                  animationDelay: `${i * 90}ms`,
                }}
              />
            ))}
          </div>
          <div className="flex items-center gap-3">
            <PartyPopper className="w-6 h-6 text-brand-700 shrink-0" />
            <p className="font-extrabold text-ink">{celebrate}</p>
          </div>
        </div>
      )}

      {/* Personal Best strip */}
      <section aria-label="Personal bests" className="animate-rise-in">
        <div className="flex items-baseline justify-between px-1 mb-2">
          <h2 className="text-sm font-extrabold text-ink uppercase tracking-wider">Personal Bests</h2>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <PBStat
            label="Juggling PB"
            value={`${data.records.jugglePb}`}
            unit="touches"
            onClick={() => openEdit('jugglePb')}
          />
          <PBStat
            label="50 Wall Passes"
            value={data.records.wallPb === null ? '—' : `${data.records.wallPb}`}
            unit="seconds"
            onClick={() => openEdit('wallPb')}
          />
          <PBStat label="Weekly Streak" value={`${Math.max(longest, streak)}`} unit="weeks best" readOnly />
        </div>

        {/* Quick-edit popover (stepper) */}
        {editWhich && (
          <div className="relative z-20 -mt-1 animate-pop-in">
            <div className="mt-2 mx-auto max-w-xs bg-surface rounded-3xl shadow-float border border-stroke/60 p-4">
              <div className="flex items-center justify-between">
                <p className="font-bold text-ink text-sm">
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
              <div className="flex items-center justify-center gap-4 mt-2">
                <button
                  type="button"
                  onClick={() => setEditValue(v => Math.max(editWhich === 'jugglePb' ? 0 : 1, v - PB_STEPS[editWhich]))}
                  aria-label="Decrease value"
                  className="press min-h-[44px] min-w-[44px] rounded-full bg-sunken flex items-center justify-center text-ink"
                >
                  <Minus className="w-5 h-5" />
                </button>
                <span className="text-3xl font-extrabold text-ink tabular min-w-[64px] text-center">
                  {editValue}
                  <span className="text-sm text-muted font-bold ml-1">{editWhich === 'jugglePb' ? 'touches' : 'sec'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setEditValue(v => v + PB_STEPS[editWhich])}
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
                Save PB
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Weekly stamp card */}
      <section
        aria-label="Weekly stamp card"
        className={`animate-rise-in animate-delay-100 rounded-3xl px-5 py-5 transition-colors ${
          weekComplete ? 'bg-brand-100' : 'bg-surface shadow-soft'
        }`}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-ink">This week's stamps</h2>
            <p className="text-xs text-muted mt-0.5">
              {weekComplete
                ? 'Weekly goal complete — weekend rep is a bonus!'
                : `${GOAL - stampCount} more day${GOAL - stampCount === 1 ? '' : 's'} to hit the goal`}
            </p>
          </div>
          <div
            className={`flex items-center gap-1.5 px-3 min-h-[36px] rounded-full text-sm font-extrabold tabular ${
              weekComplete ? 'bg-brand-700 text-white shadow-brand' : 'bg-sunken text-ink'
            }`}
            aria-label={`Weekly streak: ${streak} complete weeks`}
          >
            <Flame className={`w-4 h-4 ${streak > 0 ? 'text-white' : 'text-brand-600'}`} />
            {streak}
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1.5 mt-4" role="list" aria-label="Days of this week">
          {week.map((key, i) => {
            const isToday = key === today;
            const isFuture = key > today;
            return (
              <div
                key={key}
                role="listitem"
                aria-label={`${DAY_LABELS[i]}: ${stamped[i] ? 'stamped' : isFuture ? 'upcoming' : 'not stamped yet'}`}
                className={`aspect-square rounded-2xl flex flex-col items-center justify-center gap-0.5 ${
                  stamped[i]
                    ? 'bg-brand-700 text-white shadow-brand'
                    : isFuture
                      ? 'border-2 border-dashed border-stroke text-muted'
                      : 'bg-sunken text-muted'
                } ${isToday && !stamped[i] ? 'ring-2 ring-brand-400' : ''}`}
              >
                <span className="text-[10px] font-bold uppercase">{DAY_LABELS[i]}</span>
                {stamped[i] ? <Check className="w-4 h-4" strokeWidth={3.5} /> : <span className="text-xs tabular">{parseKey(key).getDate()}</span>}
              </div>
            );
          })}
        </div>
        <p className="text-xs text-muted mt-3 flex items-center gap-1.5">
          <Trophy className="w-3.5 h-3.5 text-brand-600" />
          Any 1 habit stamps the day — hit 4 days to bank the week.
        </p>
      </section>

      {/* Daily habit checklist */}
      <section aria-label="Today's habits" className="animate-rise-in animate-delay-200">
        <h2 className="text-sm font-extrabold text-ink uppercase tracking-wider px-1 mb-2">Today's Habits</h2>
        <div className="space-y-2">
          {HABITS.map(habit => {
            const done = (data.logs[today] || []).includes(habit.id);
            const drill = habit.drillIds.length > 0 ? habit.drillIds[0] : null;
            return (
              <div key={habit.id} className="flex items-stretch gap-2">
                <button
                  type="button"
                  onClick={() => onToggleHabit(habit.id)}
                  aria-pressed={done}
                  aria-label={`${habit.title} — ${done ? 'completed today, tap to undo' : 'tap to check off'}`}
                  className={`press flex-1 min-h-[60px] rounded-full px-4 flex items-center gap-3 transition-colors ${
                    done ? 'bg-brand-700 text-white shadow-brand' : 'bg-surface shadow-soft text-ink hover:text-ink'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      done ? 'bg-white/25' : 'bg-brand-100'
                    }`}
                    aria-hidden="true"
                  >
                    {done ? <Check className="w-5 h-5" strokeWidth={3} /> : <span className="w-2.5 h-2.5 rounded-full bg-brand-500" />}
                  </span>
                  <span className="flex-1 min-w-0 text-left">
                    <span className="block text-[15px] font-bold leading-tight">{habit.title}</span>
                    <span className={`block text-xs leading-tight mt-0.5 truncate ${done ? 'text-white/80' : 'text-muted'}`}>
                      {habit.detail}
                    </span>
                  </span>
                </button>
                {drill && (
                  <button
                    type="button"
                    onClick={() => onOpenDrills(habit.drillIds)}
                    aria-label={`How to do ${habit.title}`}
                    title="How-To"
                    className="press min-h-[44px] min-w-[44px] my-auto rounded-full bg-surface border border-stroke flex items-center justify-center text-muted hover:text-brand-text shrink-0"
                  >
                    <HelpCircle className="w-5 h-5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Milestone badges */}
      <section aria-label="Milestone badges" className="animate-rise-in animate-delay-300">
        <h2 className="text-sm font-extrabold text-ink uppercase tracking-wider px-1 mb-2">Milestones</h2>
        <div className="grid grid-cols-4 gap-2">
          {BADGES.map(badge => {
            const isUnlocked = unlocked[badge.id];
            return (
              <div
                key={badge.id}
                title={`${badge.title} — ${badge.hint}`}
                className={`rounded-2xl px-1 py-3 flex flex-col items-center gap-1.5 text-center ${
                  isUnlocked ? 'bg-brand-100' : 'bg-sunken/60'
                }`}
              >
                <span
                  className={`w-9 h-9 rounded-full flex items-center justify-center ${
                    isUnlocked ? 'bg-brand-700 text-white shadow-brand' : 'bg-stroke/40 text-muted'
                  }`}
                  aria-hidden="true"
                >
                  {isUnlocked ? <Award className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
                </span>
                <span className={`text-[10px] font-bold leading-tight ${isUnlocked ? 'text-brand-text' : 'text-muted'}`}>
                  {badge.title}
                </span>
              </div>
            );
          })}
        </div>
        <p className="text-[11px] text-muted mt-2 px-1">{BADGES.map(b => `${b.title}: ${b.hint}`).join(' · ')}</p>
      </section>
    </div>
  );
}

function PBStat({
  label, value, unit, onClick, readOnly = false,
}: {
  label: string;
  value: string;
  unit: string;
  onClick?: () => void;
  readOnly?: boolean;
}) {
  const Wrapper = readOnly ? 'div' : 'button';
  return (
    <Wrapper
      {...(readOnly ? {} : {
        type: 'button' as const,
        onClick,
        'aria-label': `${label}: ${value} ${unit}. Tap to update.`,
      })}
      className={`press min-h-[64px] rounded-2xl px-2 py-2.5 flex flex-col items-center justify-center gap-0.5 bg-surface shadow-soft text-center ${
        readOnly ? '' : 'hover:shadow-float'
      }`}
    >
      <span className="text-2xl font-extrabold text-ink tabular leading-none">{value}</span>
      <span className="text-[10px] font-bold uppercase tracking-wide text-muted leading-tight">{label}</span>
      <span className="text-[9px] text-muted/80 leading-none">{unit}</span>
    </Wrapper>
  );
}

// (end of file)
