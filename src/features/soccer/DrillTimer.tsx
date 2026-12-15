import { storage } from '../../lib/storage';
import { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';

interface DrillTimerProps {
  /** Stable id — the mute preference is remembered per app, not per drill. */
  drillId: string;
}

const MUTE_KEY = 'ggi_soccer_muted';
const PRESETS = [30, 60] as const;

/**
 * Built-in countdown timer for drill cards.
 * - 30s / 60s presets, Start/Pause/Reset, SVG progress ring.
 * - Web Audio beeps count down 3-2-1 and a completion whistle (mutable).
 * - tabular-nums keeps the readout from jittering.
 */
export default function DrillTimer({ drillId }: DrillTimerProps) {
  const [duration, setDuration] = useState<number>(30);
  const [remaining, setRemaining] = useState<number>(30);
  const [running, setRunning] = useState(false);
  const [muted, setMuted] = useState(() => storage.getItem(MUTE_KEY) === '1');
  const deadlineRef = useRef<number>(0);
  const audioRef = useRef<AudioContext | null>(null);
  const lastBeepRef = useRef<number>(Number.POSITIVE_INFINITY);
  const remainingRef = useRef(30);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  remainingRef.current = remaining;

  useEffect(() => () => { void audioRef.current?.close().catch(() => {}); }, []);

  useEffect(() => {
    if (!running) return;
    deadlineRef.current = Date.now() + remainingRef.current * 1000;
    lastBeepRef.current = Number.POSITIVE_INFINITY;

    // setInterval + deadline math (not rAF): keeps counting in background tabs
    // (throttled but alive) and self-corrects with Date.now() on every tick.
    const tick = () => {
      const left = Math.max(0, (deadlineRef.current - Date.now()) / 1000);
      setRemaining(left);
      // countdown beeps at 3, 2, 1 (whole seconds)
      const sec = Math.ceil(left);
      if (sec <= 3 && sec >= 1 && sec < lastBeepRef.current) {
        lastBeepRef.current = sec;
        beep(880, 0.12);
      }
      if (left <= 0) {
        setRunning(false);
        setRemaining(0);
        beep(1175, 0.5); // completion whistle
        clearInterval(interval);
      }
    };
    const interval = setInterval(tick, 200);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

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

  const pick = (secs: number) => {
    setRunning(false);
    setDuration(secs);
    setRemaining(secs);
  };

  const reset = () => {
    setRunning(false);
    setRemaining(duration);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    storage.setItem(MUTE_KEY, next ? '1' : '0');
  };

  const progress = duration > 0 ? remaining / duration : 0;
  const R = 34;
  const CIRC = 2 * Math.PI * R;
  const display = Math.ceil(remaining);

  return (
    <div className="flex items-center gap-2.5">
      {/* Progress ring + readout */}
      <div className="relative w-[76px] h-[76px] shrink-0" role="timer" aria-label={`Drill timer: ${display} seconds remaining`}>
        <svg viewBox="0 0 84 84" className="w-full h-full -rotate-90">
          <circle cx="42" cy="42" r={R} fill="none" stroke="var(--color-stroke)" strokeWidth="7" />
          <circle
            cx="42"
            cy="42"
            r={R}
            fill="none"
            stroke={remaining === 0 ? 'var(--color-success)' : 'var(--color-brand-500)'}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={CIRC}
            strokeDashoffset={CIRC * (1 - progress)}
            // 200ms linear matches the 200ms tick — continuous sweep, no stepping.
            style={{ transition: 'stroke-dashoffset 200ms linear' }}
          />
        </svg>
        <span
          className="absolute inset-0 flex items-center justify-center text-xl font-extrabold text-ink tabular"
          aria-hidden="true"
        >
          {display}s
        </span>
      </div>

      <div className="flex-1 min-w-0">
        {/* Presets */}
        <div className="flex items-center gap-1.5" role="group" aria-label="Timer length">
          {PRESETS.map(p => (
            <button
              key={p}
              type="button"
              onClick={() => pick(p)}
              aria-pressed={duration === p}
              className={`press min-h-[44px] px-3.5 rounded-full text-sm font-bold tabular transition-colors ${
                duration === p ? 'bg-brand-700 text-white shadow-brand' : 'bg-sunken text-body-text hover:text-ink'
              }`}
            >
              {p}s
            </button>
          ))}
        </div>
        {/* Controls */}
        <div className="flex items-center gap-2 mt-2">
          <button
            type="button"
            onClick={() => {
              if (remaining <= 0) setRemaining(duration);
              setRunning(r => !r);
            }}
            aria-label={running ? 'Pause timer' : 'Start timer'}
            className={`press min-h-[44px] min-w-[44px] px-3 rounded-full flex items-center justify-center gap-1.5 flex-1 text-sm font-bold text-white shadow-brand ${
              running ? 'bg-ink !text-canvas' : 'bg-brand-700 hover:bg-brand-800'
            }`}
          >
            {running ? <Pause className="w-4.5 h-4.5" /> : <Play className="w-4.5 h-4.5" />}
            <span className="hidden min-[360px]:inline">{running ? 'Pause' : remaining < duration && remaining > 0 ? 'Resume' : 'Start'}</span>
          </button>
          <button
            type="button"
            onClick={reset}
            aria-label="Reset timer"
            className="press min-h-[44px] min-w-[44px] px-3 rounded-full bg-surface border border-stroke flex items-center justify-center text-body-text hover:text-ink"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute timer sounds' : 'Mute timer sounds'}
            aria-pressed={!muted}
            className="press min-h-[44px] min-w-[44px] px-2.5 ml-auto rounded-full flex items-center justify-center text-muted hover:text-ink"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
