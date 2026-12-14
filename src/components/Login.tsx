import { useState, useEffect, type FormEvent } from 'react';
import { gasAuth } from '../services/gasService';
import { ArrowRight, Loader2, AlertCircle, Clock, Check } from 'lucide-react';
import SetupFlow from './SetupFlow';
import { AccountPoster, NameField, PasswordField } from './AccountUI';

interface LoginProps {
  onLogin: (role?: string, opts?: { initialView?: 'profile' | 'dashboard' }) => void;
  /** True when the backend forced a logout mid-session — explain why they're here. */
  sessionExpired?: boolean;
}

export default function Login({ onLogin, sessionExpired = false }: LoginProps) {
  const [isRegistering, setIsRegistering] = useState(false);
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [accountDeleted, setAccountDeleted] = useState(
    () => localStorage.getItem('ggi_account_deleted') === '1'
  );

  useEffect(() => {
    if (accountDeleted) localStorage.removeItem('ggi_account_deleted');
  }, [accountDeleted]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    if (!fullName.trim()) {
      setError('Enter the full name you used to sign up.');
      return;
    }
    setError(null);
    setAccountDeleted(false);
    setIsLoading(true);

    try {
      const res = await gasAuth.login(fullName.trim(), password);
      onLogin(res.role);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      setError(message.startsWith('Invalid username or password')
        ? 'Check your full name and password, then try again.'
        : message || 'Couldn’t sign in. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="club-login">
      {isRegistering ? (
        <SetupFlow onDone={onLogin} onExitToSignIn={() => setIsRegistering(false)} />
      ) : (
        <>
          <AccountPoster image="sprint" />
          <section className="login-form animate-rise-in">
            <h2 className="club-display">Welcome back<em>.</em></h2>
            {sessionExpired && !accountDeleted && !error && (
              <p role="status" className="login-notice bg-warning/10 text-warning-text">
                <Clock size={18} /> Your session expired. Please sign in again.
              </p>
            )}
            {accountDeleted && (
              <p role="status" className="login-notice bg-success/10 text-success-text">
                <Check size={18} /> Your account has been deleted. You can create a new one anytime.
              </p>
            )}
            <form onSubmit={handleSubmit} aria-busy={isLoading}>
              <NameField id="fullName" label="Full name" autoComplete="username" enterKeyHint="next"
                value={fullName} onChange={e => { setFullName(e.target.value); setError(null); }}
                placeholder="Your full name" readOnly={isLoading} />
              <PasswordField id="password" label="Password" autoComplete="current-password" enterKeyHint="go"
                value={password} onChange={e => { setPassword(e.target.value); setError(null); }}
                placeholder="Your password" readOnly={isLoading} />
              {error && (
                <p role="alert" className="login-notice bg-danger/10 text-danger-text">
                  <AlertCircle size={18} /> {error}
                </p>
              )}
              <button type="submit" disabled={isLoading} className="club-action press">
                {isLoading ? <><Loader2 size={20} className="animate-spin" /> Signing in…</> : <>Sign In <ArrowRight /></>}
              </button>
            </form>
            <p className="login-switch">
              New to GGI?
              <button type="button" disabled={isLoading} onClick={() => {
                setIsRegistering(true);
                setAccountDeleted(false);
                setError(null);
                setPassword('');
              }}>Create Account</button>
            </p>
          </section>
        </>
      )}

      <footer>
        <nav aria-label="Club information">
          <a href="/privacy.html">Privacy</a>
          <a href="/terms.html">Terms</a>
          <a href="/support.html">Support</a>
        </nav>
        <p>Club owners · Grant, Grace, and Isaiah Russell</p>
      </footer>
    </main>
  );
}
