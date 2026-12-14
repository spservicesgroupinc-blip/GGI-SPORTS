import React, { useState, useEffect } from 'react';
import { gasAuth } from '../services/gasService';
import { Eye, EyeOff, ArrowRight, Loader2, AlertCircle, Clock, Check } from 'lucide-react';
import SetupFlow from './SetupFlow';

interface LoginProps {
  onLogin: (role?: string, opts?: { initialView?: 'profile' | 'dashboard' }) => void;
  /** True when the backend forced a logout mid-session — explain why they're here. */
  sessionExpired?: boolean;
}

export default function Login({ onLogin, sessionExpired = false }: LoginProps) {
  const [isRegistering, setIsRegistering] = useState(false);
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [accountDeleted, setAccountDeleted] = useState(
    () => localStorage.getItem('ggi_account_deleted') === '1'
  );

  useEffect(() => {
    if (accountDeleted) {
      localStorage.removeItem('ggi_account_deleted');
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await gasAuth.login(fullName, password);
      onLogin(res.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  const triggerShake = () => {
    setShake(false);
    requestAnimationFrame(() => setShake(true));
  };

  const inputClasses = (hasError: boolean) =>
    `w-full min-h-[48px] px-5 py-2.5 text-base rounded-full outline-none transition-colors bg-surface text-ink border shadow-soft ${
      hasError
        ? 'border-danger focus:border-danger'
        : 'border-stroke focus:border-brand-500'
    }`;

  return (
    <div className="club-login">
      <div className="w-full max-w-md mx-auto">
        <header className="club-art login-cover animate-fade-in">
          <img src="/club/sprint.webp" alt="" fetchPriority="high" />
          <h1 className="club-display">GGI<br /><em>Youth</em><br />Sports</h1>
        </header>
        <div className="login-form">
          <div className="club-tabs mb-5" role="group" aria-label="Account options">
            <button type="button" aria-pressed={!isRegistering} disabled={isLoading}
              onClick={() => { setIsRegistering(false); setError(null); }}>Sign In</button>
            <button type="button" aria-pressed={isRegistering} disabled={isLoading}
              onClick={() => { setIsRegistering(true); setError(null); setShowPassword(false); }}>Create Account</button>
          </div>
          {sessionExpired && !accountDeleted && !isRegistering && (
            <div role="status" className="bg-warning/10 text-warning-text p-3 rounded-2xl text-sm mb-6 flex items-start gap-2">
              <Clock className="w-4 h-4 mt-0.5 shrink-0" />
              Your session expired — please sign in again.
            </div>
          )}

          {accountDeleted && (
          <div role="status" className="bg-success/10 text-success-text p-3 rounded-2xl text-sm mb-6 flex items-start gap-2">
            <Check className="w-4 h-4 mt-0.5 shrink-0" />
            Your account has been deleted. You can create a new one anytime.
          </div>
        )}

        {error && (
            <div
              role="alert"
              className="bg-danger/10 text-danger-text p-3 rounded-2xl text-sm mb-6 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          {isRegistering ? (
            <SetupFlow
              onDone={onLogin}
              onExitToSignIn={() => { setIsRegistering(false); setError(null); }}
            />
          ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className={shake ? 'animate-shake' : ''}>
              <label htmlFor="fullName" className="block text-sm font-medium text-ink mb-1.5">
                Full Name
              </label>
              <input
                id="fullName"
                type="text"
                autoComplete="username"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={inputClasses(false)}
                placeholder="Your name"
                required
              />
            </div>

            <div className={shake ? 'animate-shake' : ''}>
              <label htmlFor="password" className="block text-sm font-medium text-ink mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputClasses(false) + ' pr-14'}
                  placeholder="Your password"
                  required
                />
                <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(v => !v)} className="absolute inset-y-0 right-1 w-12 grid place-items-center text-body-text">
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="club-action press w-full disabled:opacity-50"
            >
              {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {isLoading ? 'Signing in…' : <>Sign In <ArrowRight size={18} /></>}
            </button>
          </form>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-muted">
          <a href="/privacy.html" className="inline-flex items-center px-2 min-h-[44px] hover:text-body-text underline underline-offset-2">Privacy</a>
          <span aria-hidden="true">·</span>
          <a href="/terms.html" className="inline-flex items-center px-2 min-h-[44px] hover:text-body-text underline underline-offset-2">Terms</a>
          <span aria-hidden="true">·</span>
          <a href="/support.html" className="inline-flex items-center px-2 min-h-[44px] hover:text-body-text underline underline-offset-2">Support</a>
        </div>

        <p className="text-center text-xs text-muted mt-2 px-2">
          Grant, Grace, and Isaiah Russell are the owners of this club
        </p>
      </div>
    </div>
  );
}
