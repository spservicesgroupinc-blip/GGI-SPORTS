import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Check, MapPin, PartyPopper, Loader2, AlertCircle, Sparkles } from 'lucide-react';
import { gasAuth } from '../services/gasService';
import { TOWNS } from '../lib/towns';

interface SetupFlowProps {
  /** Called once registration succeeds: role + where to land in the app. */
  onDone: (role: string, opts?: { initialView?: 'profile' | 'dashboard' }) => void;
  onExitToSignIn: () => void;
}

const CONFETTI_COLORS = ['#F97316', '#FDBA74', '#1D4ED8', '#4ADE80', '#FBBF24'];
const CONFETTI_LEFTS = [8, 20, 34, 47, 58, 70, 82, 92];

export default function SetupFlow({ onDone, onExitToSignIn }: SetupFlowProps) {
  const [step, setStep] = useState(0); // 0 name · 1 town · 2 password · 3 celebrate
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const [fullName, setFullName] = useState('');
  const [town, setTown] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);
  const [role, setRole] = useState('user');

  const nameRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step === 0) nameRef.current?.focus();
    if (step === 2) passRef.current?.focus();
  }, [step]);

  const go = (next: number) => {
    setDirection(next > step ? 'forward' : 'back');
    setError(null);
    setStep(next);
  };

  const canContinue =
    (step === 0 && fullName.trim().length >= 2) ||
    (step === 1 && !!town) ||
    (step === 2 && password.length >= 6) ||
    step === 3;

  const submit = async () => {
    // Remember the town for next time when leaving the town step (the
    // sign-in screen prefills from it).
    if (step === 1 && town) localStorage.setItem('ggi_last_town', town);
    if (step !== 2) {
      go(step + 1);
      return;
    }
    if (password.length < 6) {
      setError('Your secret code needs at least 6 characters.');
      return;
    }
    setIsRegistering(true);
    setError(null);
    try {
      const res = await gasAuth.register(fullName.trim(), password, town);
      setRole(res.role || 'user');
      setIsRegistering(false);
      go(3); // celebration — session is already live
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Registration failed.';
      setIsRegistering(false);
      if (raw === 'Username already taken.') {
        // The problem is the name, not the password — walk the user back to
        // the name step (keeping town + password) instead of dead-ending here.
        go(0);
        setError('That name is already on a team roster — try adding a last initial.');
        return;
      }
      setError(
        raw === 'unauthorized'
          ? 'Session problem — please start again.'
          : raw
      );
    }
  };

  const finish = () => onDone(role, { initialView: 'profile' });

  const stepTitles = ['Your name', 'Your town', 'Secret code'];

  return (
    <div className="relative">
      {/* Confetti layer (celebration only) */}
      {step === 3 && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-6 h-40 overflow-hidden">
          {CONFETTI_LEFTS.map((left, i) => (
            <span
              key={i}
              className="confetti-piece"
              style={{
                left: `${left}%`,
                backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                animationDelay: `${i * 140}ms`,
              }}
            />
          ))}
        </div>
      )}

      {/* Progress rail — steps 1..3 */}
      {step < 3 && (
        <div className="flex items-center gap-2 mb-6" aria-label={`Step ${step + 1} of 3: ${stepTitles[step]}`}>
          {stepTitles.map((title, i) => (
            <div key={title} className="flex-1">
              <div
                className={`h-1.5 rounded-full origin-left transition-colors duration-300 ${
                  i < step ? 'bg-brand-300' : i === step ? 'bg-brand-500' : 'bg-stroke'
                }`}
                style={i === step ? { animation: 'progress-fill 400ms cubic-bezier(0.22,1,0.36,1) both' } : undefined}
              />
            </div>
          ))}
          <span className="text-xs font-bold text-muted tabular ml-1 whitespace-nowrap">
            {step + 1}/3
          </span>
        </div>
      )}

      {error && step < 3 && (
        <div role="alert" className="mb-4 px-4 py-3 bg-danger/10 rounded-2xl text-sm text-danger-text flex items-start gap-2 animate-shake">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      {/* ---------- Steps ---------- */}
      {step === 0 && (
        <div key="s0" className={direction === 'forward' ? 'animate-slide-in-right' : 'animate-slide-in-left'}>
          <StepHeader kicker="First up" title="What's your name?" />
          <p className="text-sm text-body-text mb-5">This is how teammates, coaches, and event rosters will see you.</p>
          <input
            ref={nameRef}
            type="text"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && fullName.trim().length >= 2) submit(); }}
            placeholder="Your full name"
            className="w-full min-h-[52px] bg-surface border border-stroke focus:border-brand-500 rounded-full px-5 text-lg text-ink outline-none shadow-soft transition-colors placeholder:text-muted"
          />
        </div>
      )}

      {step === 1 && (
        <div key="s1" className={direction === 'forward' ? 'animate-slide-in-right' : 'animate-slide-in-left'}>
          <StepHeader kicker="Next" title="Where do you play?" />
          <p className="text-sm text-body-text mb-5">Pick your town — you can join more towns later.</p>
          <div className="grid grid-cols-2 gap-2.5">
            {TOWNS.map((t, i) => (
              <button
                key={t}
                onClick={() => setTown(t)}
                aria-pressed={town === t}
                className={`press min-h-[64px] rounded-2xl px-3 flex items-center gap-2.5 ${
                  town === t
                    ? 'bg-brand-700 text-white shadow-brand'
                    : 'bg-surface text-body-text hover:text-ink shadow-soft'
                }`}
              >
                <span className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${town === t ? 'bg-white/20' : 'bg-brand-100'}`}>
                  <MapPin className={`w-4 h-4 ${town === t ? 'text-white' : 'text-brand-600'}`} />
                </span>
                <span className="text-sm font-bold text-left leading-tight">{t}</span>
                {town === t && <Check className="w-4 h-4 ml-auto shrink-0" />}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 2 && (
        <div key="s2" className={direction === 'forward' ? 'animate-slide-in-right' : 'animate-slide-in-left'}>
          <StepHeader kicker="Last one" title="Create your secret code" />
          <p className="text-sm text-body-text mb-5">At least 6 characters — something you'll remember at practice.</p>
          <div className="relative">
            <input
              ref={passRef}
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && password.length >= 6) submit(); }}
              placeholder="Your secret code"
              className="w-full min-h-[52px] bg-surface border border-stroke focus:border-brand-500 rounded-full px-5 pr-12 text-lg text-ink outline-none shadow-soft transition-colors placeholder:text-muted"
            />
            <button
              type="button"
              onClick={() => setShowPassword(v => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-3 min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink rounded-full"
            >
              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div key="s3" className="text-center py-4 animate-pop-in">
          <div className="w-20 h-20 mx-auto rounded-full bg-brand-100 flex items-center justify-center animate-float">
            <PartyPopper className="w-9 h-9 text-brand-600" />
          </div>
          <h3 className="text-2xl font-extrabold text-ink tracking-tight mt-6">
            You're in, {fullName.trim().split(' ')[0]}!
          </h3>
          <p className="text-body-text text-base mt-2 max-w-xs mx-auto">
            Welcome to the {town} club. Ready to make your avatar?
          </p>
        </div>
      )}

      {/* ---------- Nav buttons ---------- */}
      {step < 3 ? (
        <div className="flex items-center justify-between gap-3 mt-7">
          {step === 0 ? (
            <button
              type="button"
              onClick={onExitToSignIn}
              className="press min-h-[44px] px-4 text-sm font-semibold text-muted hover:text-ink"
            >
              <ArrowLeft className="w-4 h-4 inline mr-1 -mt-0.5" /> Sign in instead
            </button>
          ) : (
            <button
              type="button"
              onClick={() => go(step - 1)}
              className="press min-h-[44px] px-4 text-sm font-semibold text-muted hover:text-ink"
            >
              <ArrowLeft className="w-4 h-4 inline mr-1 -mt-0.5" /> Back
            </button>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={!canContinue || isRegistering}
            className="press min-h-[48px] px-7 bg-brand-700 hover:bg-brand-600 text-white rounded-full text-base font-bold shadow-brand disabled:opacity-40 flex items-center gap-2"
          >
            {isRegistering ? (
              <><Loader2 className="w-5 h-5 animate-spin" /> Creating…</>
            ) : step === 2 ? (
              <>Create my account <ArrowRight className="w-5 h-5" /></>
            ) : (
              <>Continue <ArrowRight className="w-5 h-5" /></>
            )}
          </button>
        </div>
      ) : (
        <div className="mt-7 space-y-2.5 animate-rise-in animate-delay-300">
          <button
            type="button"
            onClick={finish}
            className="press w-full min-h-[50px] bg-brand-700 hover:bg-brand-600 text-white rounded-full text-base font-bold shadow-brand flex items-center justify-center gap-2"
          >
            <Sparkles className="w-5 h-5" /> Build my avatar
          </button>
          <button
            type="button"
            onClick={() => onDone(role, { initialView: 'dashboard' })}
            className="press w-full min-h-[44px] text-sm font-semibold text-muted hover:text-ink"
          >
            Skip for now
          </button>
        </div>
      )}
    </div>
  );
}

function StepHeader({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="mb-1.5">
      <div className="flex items-center gap-1.5 text-brand-text text-xs font-bold uppercase tracking-[0.18em]">
        <Sparkles className="w-3.5 h-3.5" /> {kicker}
      </div>
      <h3 className="text-2xl font-extrabold text-ink tracking-tight mt-1">{title}</h3>
    </div>
  );
}
