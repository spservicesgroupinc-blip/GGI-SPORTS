import { storage } from '../lib/storage';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, MapPin, Loader2, AlertCircle, Sparkles } from 'lucide-react';
import { gasAuth } from '../services/gasService';
import { TOWNS } from '../lib/towns';
import { AccountPoster, NameField, PasswordField } from './AccountUI';

interface SetupFlowProps {
  initialTown: string;
  onDone: (role: string, opts?: { initialView?: 'profile' | 'dashboard' }) => void;
  onExitToSignIn: () => void;
}

const STEPS = ['Name', 'Town', 'Password'];
const POSTERS = ['team', 'stadium', 'jersey', 'celebrate'] as const;

export default function SetupFlow({ initialTown, onDone, onExitToSignIn }: SetupFlowProps) {
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const [fullName, setFullName] = useState('');
  const [town, setTown] = useState(initialTown);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);
  const [role, setRole] = useState('user');

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [step]);

  const go = (next: number) => {
    setError(null);
    setStep(next);
  };

  const canContinue =
    (step === 0 && fullName.trim().length >= 2) ||
    (step === 1 && !!town) ||
    (step === 2 && password.length >= 6);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (isRegistering || !canContinue) return;
    if (step === 1) storage.setItem('ggi_last_town', town);
    if (step !== 2) {
      go(step + 1);
      return;
    }
    setIsRegistering(true);
    setError(null);
    try {
      const res = await gasAuth.register(fullName.trim(), password, town);
      setRole(res.role || 'user');
      setPassword('');
      go(3);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Registration failed.';
      if (raw === 'Username already taken.') {
        go(0);
        setError('That name is already on a roster. Try adding a middle initial.');
      } else {
        setError(raw === 'unauthorized' ? 'Session problem. Please start again.' : raw);
      }
    } finally {
      setIsRegistering(false);
    }
  };

  return (
    <>
      <AccountPoster image={POSTERS[step]} />
      <section className="login-form">
        {step < 3 ? (
          <>
            <ol className="setup-progress" aria-label="Create account">
              {STEPS.map((title, i) => (
                <li key={title} aria-current={i === step ? 'step' : undefined} className={i < step ? 'complete' : ''}>
                  <span>{i < step ? <Check size={15} strokeWidth={3} aria-label="Complete" /> : i + 1}</span>
                  {title}
                </li>
              ))}
            </ol>
            <form key={step} onSubmit={submit} aria-busy={isRegistering} className="animate-rise-in">
              {step === 0 && (
                <>
                  <div>
                    <h2 className="club-display" ref={heading} tabIndex={-1}>Join the club<em>.</em></h2>
                    <p className="setup-description">Teammates and coaches will see this name on the roster.</p>
                  </div>
                  <NameField id="setup-name" label="Full name" autoComplete="name" enterKeyHint="next"
                    aria-label="Your full name" placeholder="Your full name" minLength={2} value={fullName}
                    onChange={e => { setFullName(e.target.value); setError(null); }} />
                </>
              )}

              {step === 1 && (
                <>
                  <div>
                    <h2 className="club-display" id="town-heading" ref={heading} tabIndex={-1}>Where do you play<em>?</em></h2>
                    <p className="setup-description">Pick a town. You can join others later.</p>
                  </div>
                  <div className="setup-towns" role="group" aria-labelledby="town-heading">
                    {TOWNS.map(t => (
                      <button key={t} type="button" onClick={() => setTown(t)} aria-pressed={town === t} className="press">
                        {town === t ? <Check size={20} /> : <MapPin size={20} />}
                        {t}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  <div>
                    <h2 className="club-display" ref={heading} tabIndex={-1}>Set a password<em>.</em></h2>
                    <p className="setup-description" id="password-minimum">Use at least 6 characters.</p>
                  </div>
                  <PasswordField id="setup-password" label="Password" autoComplete="new-password"
                    enterKeyHint="done" aria-describedby="password-minimum" placeholder="Create a password"
                    minLength={6} value={password} readOnly={isRegistering}
                    onChange={e => { setPassword(e.target.value); setError(null); }} />
                </>
              )}

              {error && (
                <p role="alert" className="login-notice bg-danger/10 text-danger-text">
                  <AlertCircle size={18} /> {error}
                </p>
              )}
              <div className="setup-actions">
                {step > 0 && (
                  <button type="button" className="setup-back press" aria-label="Back"
                    onClick={() => go(step - 1)} disabled={isRegistering}>
                    <ArrowLeft />
                  </button>
                )}
                <button type="submit" disabled={!canContinue || isRegistering} className="club-action press">
                  {isRegistering ? <><Loader2 size={20} className="animate-spin" /> Creating…</> :
                    <>{step === 2 ? 'Create my account' : 'Continue'} <ArrowRight /></>}
                </button>
              </div>
            </form>
            <p className="login-switch">
              Already a member?
              <button type="button" disabled={isRegistering} onClick={onExitToSignIn}>Sign In</button>
            </p>
          </>
        ) : (
          <div className="setup-welcome animate-rise-in">
            <div className="club-label">{town} club</div>
            <h2 className="club-display" ref={heading} tabIndex={-1}>You're in, {fullName.trim().split(' ')[0]}<em>!</em></h2>
            <p className="setup-description">Pick a free team mascot for your profile. No photo needed.</p>
            <button type="button" onClick={() => onDone(role, { initialView: 'profile' })} className="club-action press">
              <Sparkles size={20} /> Choose my avatar
            </button>
            <button type="button" onClick={() => onDone(role, { initialView: 'dashboard' })} className="club-link press">
              Skip for now
            </button>
          </div>
        )}
      </section>
    </>
  );
}
