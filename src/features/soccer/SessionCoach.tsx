import { storage } from '../../lib/storage';
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Flag, PartyPopper, Pause, Play, SkipForward, Volume2, VolumeX, Megaphone } from 'lucide-react';
import TrainingSheet from './TrainingSheet';
import DrillDiagram from './Diagrams';
import type { Drill, HabitId, Habit } from './data';

interface SessionCoachProps {
  habit: Habit;
  drill: Drill;
  alreadyDone: boolean;
  onClose: () => void;
  onMarkHabit: (habit: HabitId) => void;
}

interface Block {
  kind: 'warmup' | 'work' | 'rest' | 'final';
  seconds: number;
  title: string;
  coach: string;
  tip?: string;
}

const MUTE_KEY = 'ggi_soccer_muted';

// Same celebration palette as the signup flow — one confetti language app-wide.
const CONFETTI_COLORS = ['#F97316', '#FDBA74', '#1D4ED8', '#4ADE80', '#FBBF24'];
const CONFETTI_LEFTS = [8, 20, 34, 47, 58, 70, 82, 92];

/** Derives a coach-led session plan from the drill's own cues. */
function buildBlocks(drill: Drill, habit: Habit): Block[] {
  const recovery = habit.id === 'stretch';
  const weak = habit.id === 'weakfoot';
  const cues = weak ? ['Use your weaker foot only', 'Tap the ball with your sole', 'Keep the ball within reach'] : drill.cues;
  const restSeconds = weak ? 15 : 30;
  const blocks: Block[] = [
    {
      kind: 'warmup',
      seconds: 30,
      title: 'Warm-up',
      coach: recovery ? 'Start with gentle ankle circles.' : weak ? 'Find your balance on your stronger foot.' : 'Easy pace — loose touches, find your rhythm.',
    },
  ];
  cues.forEach((cue, i) => {
    if (i > 0) {
      blocks.push({
        kind: 'rest',
        seconds: restSeconds,
        title: 'Rest',
        coach: recovery ? 'Relax and switch positions.' : 'Shake it out. Breathe. Next round is coming.',
      });
    }
    blocks.push({
      kind: 'work',
      seconds: weak ? 30 : 60,
      title: `Round ${i + 1} of ${drill.cues.length}`,
      coach: cue,
      tip: i === 0 ? drill.rookie : i === drill.cues.length - 1 ? drill.pro : undefined,
    });
  });
  blocks.push({
    kind: 'final',
    seconds: 30,
    title: recovery ? 'Cool down' : 'Final push',
    coach: recovery ? 'Relax your shoulders and breathe slowly.' : 'Max quality reps — finish strong!',
  });
  return blocks;
}

const fmt = (s: number) => {
  const whole = Math.floor(s);
  const m = Math.floor(whole / 60);
  const r = whole % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
};

/**
 * Coach-led guided session (bottom sheet): a structured, timed workout —
 * warm-up → coached rounds → final push — that logs the habit when completed.
 * Deadline-based clock like DrillTimer: keeps counting in throttled tabs
 * and self-corrects with Date.now() every tick.
 */
export default function SessionCoach({ habit, drill, alreadyDone, onClose, onMarkHabit }: SessionCoachProps) {
  const [blocks] = useState(() => buildBlocks(drill, habit));
  const total = blocks.reduce((a, b) => a + b.seconds, 0);

  const [phase, setPhase] = useState<'brief' | 'run' | 'done'>('brief');
  const [idx, setIdx] = useState(0);
  const [remaining, setRemaining] = useState(blocks[0].seconds);
  const [running, setRunning] = useState(false);
  const [trained, setTrained] = useState(0);
  const [muted, setMuted] = useState(() => storage.getItem(MUTE_KEY) === '1');
  const [logged, setLogged] = useState(false);
  const [ringFlash, setRingFlash] = useState(false);

  const deadlineRef = useRef(0);
  const lastBeepRef = useRef(Number.POSITIVE_INFINITY);
  const flashRef = useRef(false);
  const audioRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(muted);
  const loggedRef = useRef(false);

  mutedRef.current = muted;

  const ensureAudio = (): AudioContext | null => {
    if (mutedRef.current) return null;
    try {
      if (!audioRef.current) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioRef.current = new Ctx();
      }
      if (audioRef.current.state === 'suspended') void audioRef.current.resume().catch(() => {});
      return audioRef.current;
    } catch {
      return null;
    }
  };

  const beep = (freq: number, seconds: number) => {
    const ctx = ensureAudio();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + seconds + 0.05);
  };

  /** Advance to the next block (or finish the session). */
  const advance = (skipping = false) => {
    const next = idx + 1;
    setTrained(t => t + blocks[idx].seconds - (skipping ? remaining : 0));
    if (next >= blocks.length) {
      setRunning(false);
      setPhase('done');
      if (!skipping) {
        setLogged(true);
        if (!alreadyDone && !loggedRef.current) {
          loggedRef.current = true;
          onMarkHabit(habit.id);
        }
        beep(1175, 0.5);
      }
      return;
    }
    beep(1175, 0.25);
    setIdx(next);
    setRemaining(blocks[next].seconds);
    lastBeepRef.current = Number.POSITIVE_INFINITY;
  };

  const endSession = () => {
    setTrained(t => t + blocks[idx].seconds - remaining);
    setRunning(false);
    setPhase('done');
  };

  // The session clock
  useEffect(() => {
    if (phase !== 'run' || !running) return;
    deadlineRef.current = Date.now() + remaining * 1000;
    lastBeepRef.current = Number.POSITIVE_INFINITY;

    const tick = () => {
      const left = Math.max(0, (deadlineRef.current - Date.now()) / 1000);
      setRemaining(left);
      const sec = Math.ceil(left);
      if (sec <= 3 && sec >= 1 && sec < lastBeepRef.current) {
        lastBeepRef.current = sec;
        beep(880, 0.12);
        // Flash the brand ring on every milestone beep — a visible tick
        // that lands exactly with the audible one.
        if (!flashRef.current) {
          flashRef.current = true;
          setRingFlash(true);
          setTimeout(() => { setRingFlash(false); flashRef.current = false; }, 600);
        }
      }
      if (left <= 0) {
        clearInterval(interval);
        advance();
      }
    };
    const interval = setInterval(tick, 200);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, running, idx]);

  useEffect(() => () => {
    // Ending the session (close, unmount) releases the audio context.
    audioRef.current?.close().catch(() => {});
  }, []);

  const block = blocks[idx];
  const progress = block.seconds > 0 ? 1 - remaining / block.seconds : 1;
  const R = 52;
  const CIRC = 2 * Math.PI * R;
  const display = Math.ceil(remaining);
  const nextBlock = blocks[idx + 1];

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    storage.setItem(MUTE_KEY, next ? '1' : '0');
  };

  /* ---------- Brief ---------- */
  if (phase === 'brief') {
    return (
      <TrainingSheet onClose={onClose} label={`Guided session: ${habit.title}`} kicker="Coach session">
        <h2 className="training-type">{habit.title}</h2>
        <div className="tactics-board">
          <DrillDiagram kind={drill.diagram} />
        </div>
        <p className="text-sm text-body-text mt-1">{drill.setup}</p>

        <ul role="list" className="mt-4 space-y-2">
          {blocks.map((b, i) => (
            <li key={i} className="flex items-center gap-2.5 text-sm">
              <span className={`w-14 shrink-0 text-xs font-extrabold tabular text-right ${b.kind === 'rest' ? 'text-muted' : 'text-ink'}`}>
                {b.seconds}s
              </span>
              <span className={`flex-1 min-w-0 font-semibold ${b.kind === 'rest' ? 'text-muted' : 'text-body-text'}`}>
                {b.kind === 'work' ? b.coach : b.title}
              </span>
            </li>
          ))}
        </ul>

        {alreadyDone && (
          <p className="mt-4 px-4 py-3 rounded-2xl bg-success/10 text-sm text-success-text font-semibold">
            Already logged today — extra training is bonus reps.
          </p>
        )}

        <button
          type="button"
          onClick={() => { setPhase('run'); setRunning(true); }}
          className="press mt-5 w-full min-h-[54px] rounded-full bg-brand-700 hover:bg-brand-800 text-white text-base font-extrabold shadow-brand flex items-center justify-center gap-2"
        >
          <Play className="w-5 h-5" /> Start session · {fmt(total)}
        </button>
      </TrainingSheet>
    );
  }

  /* ---------- Done ---------- */
  if (phase === 'done') {
    return (
      <TrainingSheet onClose={onClose} label={`Session complete: ${habit.title}`} kicker="Coach session">
        <div className="relative flex flex-col items-center text-center py-6">
          {logged && <img src="/training/matchday.webp" alt="" className="rounded-2xl w-full aspect-[2/1] object-cover object-top -mt-6 -mb-8" />}
          {/* Confetti burst whenever training gets logged — the peak moment */}
          {logged && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-4 h-44 overflow-hidden">
              {CONFETTI_LEFTS.map((left, i) => (
                <span
                  key={i}
                  className="confetti-piece"
                  style={{
                    left: `${left}%`,
                    backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                    animationDelay: `${i * 120}ms`,
                  }}
                />
              ))}
            </div>
          )}
          <span className="relative w-16 h-16 rounded-full bg-brand-700 text-white flex items-center justify-center shadow-brand animate-pop-in">
            {logged || alreadyDone ? <PartyPopper className="w-8 h-8" /> : <Flag className="w-8 h-8" />}
          </span>
          <h2 className="training-type mt-4">
            {logged ? 'Session complete!' : 'Ended early'}
          </h2>
          <p className="text-sm text-body-text mt-1.5 max-w-[280px]">
            {logged
              ? `${fmt(trained)} trained — ${habit.title} is logged for today.`
              : `You trained ${fmt(Math.floor(trained))} of ${fmt(total)}.${alreadyDone ? " Already logged today." : ""}`}
          </p>

          {!logged && !alreadyDone && (
            <button
              type="button"
              onClick={() => {
                setLogged(true);
                onMarkHabit(habit.id);
              }}
              className="press mt-5 w-full min-h-[50px] rounded-full bg-brand-700 hover:bg-brand-800 text-white font-extrabold shadow-brand flex items-center justify-center gap-2"
            >
              <Check className="w-5 h-5" /> Log my training
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="press mt-2.5 w-full min-h-[50px] rounded-full bg-sunken text-body-text hover:text-ink font-semibold"
          >
            {logged || alreadyDone ? 'Back to training' : "Don't log it"}
          </button>
        </div>
      </TrainingSheet>
    );
  }

  /* ---------- Run ---------- */
  return (
    <TrainingSheet onClose={endSession} label={`Session in progress: ${habit.title}`} kicker={habit.title}>
      <div className="dg-session-start space-y-5">
        {/* Block progress dots */}
        <div className="flex items-center justify-center gap-1.5" role="list" aria-label="Session blocks">
          {blocks.map((b, i) => (
            <span
              key={i}
              role="listitem"
              aria-label={`${b.title}${i === idx ? ' — current' : i < idx ? ' — done' : ''}`}
              className={`h-1.5 rounded-full transition-all ${
                i === idx ? 'w-7 bg-brand-600' : i < idx ? 'w-3 bg-brand-300' : 'w-3 bg-stroke'
              }`}
            />
          ))}
        </div>

        {/* Timer ring */}
        <div className="coach-clock">
          <div className="relative w-[min(54vw,31dvh,235px)] aspect-square" role="timer" aria-label={`${block.title}: ${display} seconds remaining`}>
            <svg viewBox="0 0 132 132" className="w-full h-full -rotate-90">
              <circle cx="66" cy="66" r={R} fill="none" stroke="var(--color-stroke)" strokeWidth="9" />
              <circle
                cx="66"
                cy="66"
                r={R}
                fill="none"
                stroke={block.kind === 'rest' ? 'var(--color-info)' : 'var(--color-brand-500)'}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={CIRC}
                strokeDashoffset={CIRC * (1 - progress)}
                // 200ms linear matches the 200ms tick — the samples chain into a
                // continuous sweep instead of a stepped one.
                className={`dg-tb ${ringFlash ? 'dg-ring-flash' : ''}`}
                style={{ transition: 'stroke-dashoffset 200ms linear' }}
              />
            </svg>
            <span className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="clock-readout">{display}</span>
              <span className="text-xs font-bold uppercase tracking-wider text-white">seconds</span>
            </span>
          </div>
          <p key={`title-${idx}`} className="text-base font-extrabold uppercase tracking-wider animate-fade-in">
            {block.title}
          </p>
        </div>

        {/* Coach callout — message slides in fresh for every block */}
        <div className="mt-4 rounded-2xl bg-brand-100 px-4 py-3.5 flex items-start gap-3">
          <span className="w-9 h-9 rounded-full bg-brand-700 text-white flex items-center justify-center shrink-0" aria-hidden="true">
            <Megaphone className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-wider text-brand-text">Coach says</p>
            <div key={`coach-${idx}`} className="animate-slide-in-right">
              <p className="text-base font-bold text-ink leading-snug mt-0.5">{block.coach}</p>
              {block.tip && <p className="text-xs text-body-text mt-1 leading-snug">{block.tip}</p>}
            </div>
          </div>
        </div>

        {/* Next up */}
        <p className="text-xs text-muted mt-3 flex items-center gap-1 justify-center">
          Next: <span className="font-semibold text-body-text">{nextBlock ? `${nextBlock.title} · ${nextBlock.seconds}s` : 'Done!'}</span>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </p>

        {/* Controls — thumb zone */}
        <div className="flex items-center gap-2.5 mt-5">
          <button
            type="button"
            onClick={() => setRunning(r => !r)}
            aria-label={running ? 'Pause session' : 'Resume session'}
            className={`press flex-1 min-h-[52px] rounded-full flex items-center justify-center gap-2 text-base font-extrabold text-white shadow-brand transition-colors ${
              running ? 'bg-ink !text-canvas' : 'bg-brand-700 hover:bg-brand-800'
            }`}
          >
            {running ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            {running ? 'Pause' : 'Resume'}
          </button>
          <button
            type="button"
            onClick={() => advance(true)}
            aria-label="Skip this block"
            className="press min-h-[52px] min-w-[52px] rounded-full bg-sunken border border-stroke flex items-center justify-center text-body-text hover:text-ink"
          >
            <SkipForward className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute coach sounds' : 'Mute coach sounds'}
            aria-pressed={!muted}
            className="press min-h-[52px] min-w-[52px] rounded-full bg-sunken border border-stroke flex items-center justify-center text-body-text hover:text-ink"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>
      </div>
    </TrainingSheet>
  );
}
