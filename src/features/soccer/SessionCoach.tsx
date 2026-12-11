import { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Flag, PartyPopper, Pause, Play, SkipForward, Volume2, VolumeX, Megaphone, X } from 'lucide-react';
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
function buildBlocks(drill: Drill): Block[] {
  const blocks: Block[] = [
    {
      kind: 'warmup',
      seconds: 30,
      title: 'Warm-up',
      coach: 'Easy pace — loose touches, find your rhythm.',
    },
  ];
  drill.cues.forEach((cue, i) => {
    if (i > 0) {
      blocks.push({
        kind: 'rest',
        seconds: 20,
        title: 'Rest',
        coach: 'Shake it out. Breathe. Next round is coming.',
      });
    }
    blocks.push({
      kind: 'work',
      seconds: 60,
      title: `Round ${i + 1} of ${drill.cues.length}`,
      coach: cue,
      tip: i === 0 ? drill.rookie : i === drill.cues.length - 1 ? drill.pro : undefined,
    });
  });
  blocks.push({
    kind: 'final',
    seconds: 30,
    title: 'Final push',
    coach: 'Max quality reps — finish strong!',
  });
  return blocks;
}

const fmt = (s: number) => {
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
};

/**
 * Coach-led guided session (bottom sheet): a structured, timed workout —
 * warm-up → coached rounds → final push — that logs the habit when completed.
 * Deadline-based clock like DrillTimer: keeps counting in throttled tabs
 * and self-corrects with Date.now() every tick.
 */
export default function SessionCoach({ habit, drill, alreadyDone, onClose, onMarkHabit }: SessionCoachProps) {
  const blocks = useRef<Block[]>(buildBlocks(drill)).current;
  const total = blocks.reduce((a, b) => a + b.seconds, 0);

  const [phase, setPhase] = useState<'brief' | 'run' | 'done'>('brief');
  const [idx, setIdx] = useState(0);
  const [remaining, setRemaining] = useState(blocks[0].seconds);
  const [running, setRunning] = useState(false);
  const [trained, setTrained] = useState(0);
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTE_KEY) === '1');
  const [logged, setLogged] = useState(false);
  const [ringFlash, setRingFlash] = useState(false);

  const deadlineRef = useRef(0);
  const lastBeepRef = useRef(Number.POSITIVE_INFINITY);
  const flashRef = useRef(false);
  const audioRef = useRef<AudioContext | null>(null);
  const idxRef = useRef(0);
  const loggedRef = useRef(false);

  idxRef.current = idx;

  const ensureAudio = (): AudioContext | null => {
    if (muted) return null;
    try {
      if (!audioRef.current) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioRef.current = new Ctx();
      }
      if (audioRef.current.state === 'suspended') void audioRef.current.resume();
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
  const advance = () => {
    const next = idxRef.current + 1;
    setTrained(t => t + blocks[idxRef.current].seconds);
    if (next >= blocks.length) {
      setRunning(false);
      setPhase('done');
      setLogged(true);
      if (!alreadyDone && !loggedRef.current) {
        loggedRef.current = true;
        onMarkHabit(habit.id);
      }
      beep(1175, 0.5);
      return;
    }
    beep(1175, 0.25);
    setIdx(next);
    setRemaining(blocks[next].seconds);
    lastBeepRef.current = Number.POSITIVE_INFINITY;
  };

  const skipBlock = () => {
    setRunning(false);
    advance();
    setRunning(true);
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
      if (left <= 0) advance();
    };
    const interval = setInterval(tick, 200);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, running]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && phase !== 'run') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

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
  const elapsedTotal = trained + (phase === 'run' ? block.seconds - remaining : 0);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    localStorage.setItem(MUTE_KEY, next ? '1' : '0');
  };

  /* ---------- Brief ---------- */
  if (phase === 'brief') {
    return (
      <Sheet onClose={onClose} label={`Guided session: ${habit.title}`}>
        <span className="text-xs font-bold uppercase tracking-[0.18em] text-brand-text pt-2">Coach session</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close session"
          className="press mt-2 min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="relative rounded-3xl overflow-hidden bg-sunken aspect-[5/3] flex items-center justify-center mt-2">
          <div className="w-3/4 max-w-[240px] h-full py-3 text-body-text">
            <DrillDiagram kind={drill.diagram} />
          </div>
        </div>

        <h2 className="text-2xl font-extrabold text-ink tracking-tight mt-4">{habit.title}</h2>
        <p className="text-sm text-body-text mt-1">{drill.setup}</p>

        <ul role="list" className="mt-4 space-y-2">
          {blocks.map((b, i) => (
            <li key={i} className="flex items-center gap-2.5 text-sm">
              <span className={`w-14 shrink-0 text-xs font-extrabold tabular text-right ${b.kind === 'rest' ? 'text-muted' : 'text-ink'}`}>
                {b.seconds}s
              </span>
              <span className={`flex-1 min-w-0 truncate font-semibold ${b.kind === 'rest' ? 'text-muted' : 'text-body-text'}`}>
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
          className="press mt-5 w-full min-h-[54px] rounded-full bg-brand-700 hover:bg-brand-600 text-white text-base font-extrabold shadow-brand flex items-center justify-center gap-2"
        >
          <Play className="w-5 h-5" /> Start session · {fmt(total)}
        </button>
      </Sheet>
    );
  }

  /* ---------- Done ---------- */
  if (phase === 'done') {
    return (
      <Sheet onClose={onClose} label={`Session complete: ${habit.title}`}>
        <span className="text-xs font-bold uppercase tracking-[0.18em] text-brand-text pt-2">Coach session</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close session"
          className="press mt-2 min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="relative flex flex-col items-center text-center py-6">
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
          <span className="w-16 h-16 rounded-full bg-brand-700 text-white flex items-center justify-center shadow-brand animate-pop-in">
            {logged || alreadyDone ? <PartyPopper className="w-8 h-8" /> : <Flag className="w-8 h-8" />}
          </span>
          <h2 className="text-2xl font-extrabold text-ink tracking-tight mt-4">
            {logged ? 'Session complete!' : 'Ended early'}
          </h2>
          <p className="text-sm text-body-text mt-1.5 max-w-[280px]">
            {logged
              ? `${fmt(trained || total)} trained — ${habit.title} is logged for today.`
              : `You trained ${fmt(elapsedTotal)} of ${fmt(total)}. Want credit for the work?`}
          </p>

          {!logged && !alreadyDone && (
            <button
              type="button"
              onClick={() => {
                setLogged(true);
                onMarkHabit(habit.id);
              }}
              className="press mt-5 w-full min-h-[50px] rounded-full bg-brand-700 hover:bg-brand-600 text-white font-extrabold shadow-brand flex items-center justify-center gap-2"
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
      </Sheet>
    );
  }

  /* ---------- Run ---------- */
  return (
    <Sheet onClose={() => { setRunning(false); setPhase('done'); }} label={`Session in progress: ${habit.title}`}>
      <div className="dg-session-start space-y-6">
        <div className="sticky top-0 bg-canvas/95 backdrop-blur-sm -mx-5 px-5 pt-1 pb-2 z-10 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-[0.18em] text-brand-text pt-2">
          {habit.title}
        </span>
        <button
          type="button"
          onClick={() => { setRunning(false); setPhase('done'); }}
          aria-label="End session"
          className="press mt-2 min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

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
      <div className="flex flex-col items-center mt-6">
        <div className="relative w-[132px] h-[132px]" role="timer" aria-label={`${block.title}: ${display} seconds remaining`}>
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
            <span className="text-4xl font-extrabold text-ink tabular leading-none">{display}</span>
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted mt-1">seconds</span>
          </span>
        </div>
        <p key={`title-${idx}`} className={`text-sm font-extrabold uppercase tracking-wider mt-4 animate-fade-in ${block.kind === 'rest' ? 'text-info' : 'text-brand-text'}`}>
          {block.title}
        </p>
      </div>

      {/* Coach callout — message slides in fresh for every block */}
      <div className="mt-4 rounded-2xl bg-brand-100 px-4 py-3.5 flex items-start gap-3">
        <span className="w-9 h-9 rounded-full bg-brand-700 text-white flex items-center justify-center shrink-0" aria-hidden="true">
          <Megaphone className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-brand-text">Coach says</p>
          <div key={`coach-${idx}`} className="animate-slide-in-right">
            <p className="text-[15px] font-bold text-ink leading-snug mt-0.5">{block.coach}</p>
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
            running ? 'bg-ink' : 'bg-brand-700 hover:bg-brand-600'
          }`}
        >
          {running ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
          {running ? 'Pause' : 'Resume'}
        </button>
        <button
          type="button"
          onClick={skipBlock}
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
    </Sheet>
  );
}

/** Shared sheet chrome: scrim + rounded panel + sticky header slot. */
function Sheet({ onClose, label, children }: { onClose: () => void; label: string; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={label}>
      <button
        type="button"
        aria-label="Close session"
        onClick={onClose}
        className="absolute inset-0 bg-ink/30 backdrop-blur-[2px] animate-fade-in"
      />
      <div className="relative w-full md:max-w-lg max-h-[92dvh] overflow-y-auto overscroll-contain bg-canvas rounded-t-[28px] md:rounded-3xl px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+24px)] animate-sheet-up shadow-float">
        {children}
      </div>
    </div>
  );
}
