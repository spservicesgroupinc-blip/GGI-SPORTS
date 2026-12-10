import React, { useState, useEffect } from 'react';
import { gasAuth } from '../services/gasService';
import { Trophy, Loader2, AlertCircle, Check } from 'lucide-react';
import SetupFlow from './SetupFlow';

interface LoginProps {
  onLogin: (role?: string, opts?: { initialView?: 'profile' | 'dashboard' }) => void;
}

export default function Login({ onLogin }: LoginProps) {
  const [isRegistering, setIsRegistering] = useState(false);
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [selectedTown, setSelectedTown] = useState(
    () => localStorage.getItem('ggi_last_town') || ''
  );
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

  const TOWNS = ['Huntertown', 'Auburn', 'Garrett', 'Fort Wayne'];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRegistering && !selectedTown) {
      setError('Please select a town to register.');
      triggerShake();
      return;
    }
    setError(null);
    setIsLoading(true);

    try {
      let role = 'user';
      if (isRegistering) {
        const res = await gasAuth.register(fullName, password, selectedTown);
        localStorage.setItem('ggi_last_town', selectedTown);
        role = res.role;
      } else {
        const res = await gasAuth.login(fullName, password);
        role = res.role;
      }
      onLogin(role);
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
    <div className="min-h-[100dvh] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8 text-center animate-rise-in">
          <div className="w-16 h-16 bg-gradient-to-br from-brand-500 to-brand-700 rounded-3xl rotate-[-5deg] flex items-center justify-center mb-5 shadow-brand">
            <Trophy className="w-8 h-8 text-white animate-float" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-ink tracking-tight">GGI Youth Sports</h1>
          <p className="text-body-text mt-2 text-base">
            See upcoming club events and register in one tap
          </p>
          <p className="text-brand-text mt-1 text-xs uppercase tracking-widest font-bold">
            Building Leadership Today
          </p>
        </div>

        <div className="bg-surface/90 backdrop-blur-sm rounded-3xl p-8 shadow-float animate-pop-in animate-delay-150">
          <div className="grid grid-cols-2 p-1.5 bg-sunken rounded-full mb-6 gap-1">
            <button
              type="button"
              onClick={() => { setIsRegistering(false); setError(null); }}
              className={`press min-h-[44px] rounded-full text-base font-semibold transition-colors ${
                !isRegistering ? 'bg-surface text-ink shadow-soft' : 'text-body-text hover:text-ink'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setIsRegistering(true); setError(null); }}
              className={`press min-h-[44px] rounded-full text-base font-semibold transition-colors ${
                isRegistering ? 'bg-surface text-ink shadow-soft' : 'text-body-text hover:text-ink'
              }`}
            >
              Create Account
            </button>
          </div>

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
              onDone={(role, opts) => onLogin(role, opts)}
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
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={inputClasses(!!error)}
                placeholder="Your name"
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-ink mb-1.5">
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete={isRegistering ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClasses(!!error)}
                placeholder={isRegistering ? 'Create a password' : 'Your password'}
                required
              />
            </div>

            {isRegistering && (
              <div>
                <label htmlFor="town" className="block text-sm font-medium text-ink mb-1.5">
                  Select Town
                </label>
                <select
                  id="town"
                  value={selectedTown}
                  onChange={(e) => setSelectedTown(e.target.value)}
                  className={`${inputClasses(!!error && !selectedTown)} appearance-none`}
                  required
                >
                  <option value="" disabled>Choose your town</option>
                  {TOWNS.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="press w-full min-h-[48px] py-3 bg-brand-700 hover:bg-brand-600 disabled:opacity-40 text-white rounded-full text-base font-bold shadow-brand focus-visible:outline-2 focus-visible:outline-brand-300 flex items-center justify-center gap-2"
            >
              {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {isLoading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-muted">
          <a href="/privacy.html" className="inline-flex items-center px-2 min-h-[44px] hover:text-body-text underline underline-offset-2">Privacy</a>
          <span aria-hidden="true">·</span>
          <a href="/terms.html" className="inline-flex items-center px-2 min-h-[44px] hover:text-body-text underline underline-offset-2">Terms</a>
          <span aria-hidden="true">·</span>
          <a href="/support.html" className="inline-flex items-center px-2 min-h-[44px] hover:text-body-text underline underline-offset-2">Support</a>
        </div>

        <p className="text-center text-sm text-muted mt-4">
          Grant, Grace, and Isaiah Russell are the owners of this club
        </p>
      </div>
    </div>
  );
}
