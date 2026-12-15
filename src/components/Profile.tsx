import { storage } from '../lib/storage';
import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Check, Edit2, AlertCircle, Loader2, ShieldAlert, Sun, Moon, MonitorCog, LogOut, MapPin, Settings, X } from 'lucide-react';
import { gasAuth, fetchFromGas } from '../services/gasService';
import { ClubMark, MemberAvatar } from './ClubUI';
import UpdateButton from './UpdateButton';
import AvatarBuilder from './AvatarBuilder';

interface ProfileProps {
  onBack: () => void;
  onManage: () => void;
  onSignOut: () => void;
  onAvatarChange: (url: string) => void;
  /** Leaves a town. Resolves with the updated membership list; throws on failure. */
  onLeaveTown: (town: string) => Promise<string[]>;
}

type ThemeMode = 'light' | 'dark' | 'system';

const THEME_OPTIONS: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: 'light', label: 'Light', icon: Sun },
  { mode: 'dark', label: 'Dark', icon: Moon },
  { mode: 'system', label: 'System', icon: MonitorCog },
];

function applyThemeMode(mode: ThemeMode) {
  storage.setItem('ggi_theme', mode);
  const effective =
    mode === 'system'
      ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : mode;
  document.documentElement.dataset.theme = effective;
  const meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
  if (meta) meta.content = effective === 'dark' ? '#0E1116' : '#FAFAF8';
}

export default function Profile({ onBack, onManage, onSignOut, onLeaveTown, onAvatarChange }: ProfileProps) {
  const [fullName, setFullName] = useState(gasAuth.getFullName());
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [towns, setTowns] = useState<string[]>(() => gasAuth.getTowns());
  const [leavingTown, setLeavingTown] = useState<string | null>(null);
  const [leaveError, setLeaveError] = useState('');
  const [themeMode, setThemeMode] = useState<ThemeMode>(
    () => (storage.getItem('ggi_theme') as ThemeMode) || 'light'
  );
  const avatarUrl = gasAuth.getAvatarUrl();

  // Delete account (CMP-02)
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const handleTheme = (mode: ThemeMode) => {
    setThemeMode(mode);
    applyThemeMode(mode);
  };

  const handleSave = async () => {
    if (!fullName.trim()) return;
    setIsSaving(true);
    setError('');
    try {
      await fetchFromGas('updateProfile', { fullName: fullName.trim() });
      gasAuth.setFullName(fullName.trim());
      setIsEditing(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }
    setIsDeleting(true);
    setDeleteError('');
    try {
      await fetchFromGas('deleteAccount');
      // Tell the Login screen why the session ended (STA-08: explicit end state)
      storage.setItem('ggi_account_deleted', '1');
      gasAuth.logout();
      window.dispatchEvent(new Event('gas-unauthorized'));
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete account. Try again or contact support.');
      setIsDeleting(false);
    }
  };

  const handleLeaveTown = async (town: string) => {
    if (towns.length <= 1 || leavingTown) return;
    setLeavingTown(town);
    setLeaveError('');
    try {
      const next = await onLeaveTown(town);
      setTowns(next);
      gasAuth.setTowns(next);
    } catch (err) {
      setLeaveError(err instanceof Error ? err.message : "Couldn't leave that town. Try again.");
    } finally {
      setLeavingTown(null);
    }
  };

  return (
    <div className="club-page profile-page">
      <header className="club-bar">
        <button type="button" className="club-icon press md:hidden" aria-label="Back home" onClick={onBack}><ChevronLeft /></button>
        <h1 className="club-display mr-auto">Profile</h1>
        <ClubMark />
      </header>
      <div className="club-scroll">
        <div className="max-w-2xl mx-auto space-y-6">
          <section className="club-art member-pass animate-fade-in">
            <img src="/club/jersey.webp" alt="" />
            <div className="min-w-0">
              <p className="club-label">Club member</p>
              <h2 className="club-display">{gasAuth.getFullName()}</h2>
              <span className="flex gap-1 items-center text-sm font-bold"><MapPin size={15} />{gasAuth.getActiveTown()}</span>
            </div>
            <MemberAvatar name={gasAuth.getFullName()} src={avatarUrl} />
          </section>

          <details className="profile-options" open={!avatarUrl}>
            <summary>Change avatar <ChevronDown size={18} /></summary>
            <AvatarBuilder currentUrl={avatarUrl} onAvatarChange={onAvatarChange} />
          </details>

          {saved && (
            <div role="status" className="animate-pop-in px-4 py-3 bg-success/10 rounded-2xl flex items-center gap-2 text-success-text text-sm font-semibold">
              <Check className="w-4 h-4 shrink-0" /> Profile updated
            </div>
          )}

          {/* Full name row */}
          <section className="animate-rise-in animate-delay-100">
            <div className="flex items-center justify-between px-1 mb-2">
              <h3 className="text-sm font-bold text-ink uppercase tracking-wider">Sign-in name</h3>
              {!isEditing && (
                <button
                  onClick={() => setIsEditing(true)}
                  className="press flex items-center gap-1.5 min-h-[44px] px-3 text-brand-text rounded-full text-sm font-bold hover:bg-brand-100"
                >
                  <Edit2 className="w-4 h-4" /> Edit
                </button>
              )}
            </div>

            {error && (
              <div role="alert" className="mb-3 px-4 py-3 bg-danger/10 rounded-2xl flex items-center gap-2 text-danger-text text-sm">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            {isEditing ? (
              <div className="space-y-3">
                <input
                  id="profile-name" aria-label="Full name"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={`w-full min-h-[48px] bg-surface border rounded-full px-5 text-ink text-base outline-none shadow-soft transition-colors ${
                    error ? 'border-danger animate-shake' : 'border-stroke focus:border-brand-500'
                  }`}
                />
                <p className="text-xs text-muted px-2">
                  This is also how you sign in — change it only if you'll remember it.
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    onClick={() => {
                      setIsEditing(false);
                      setFullName(gasAuth.getFullName());
                      setError('');
                    }}
                    className="press min-h-[44px] px-5 text-body-text hover:text-ink text-sm font-semibold rounded-full"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={isSaving || !fullName.trim()}
                    className="press flex items-center gap-2 min-h-[44px] bg-brand-700 hover:bg-brand-600 text-white px-6 rounded-full text-sm font-bold shadow-brand disabled:opacity-40"
                  >
                    {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    {isSaving ? 'Saving…' : 'Save'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-lg text-ink font-semibold px-1">{gasAuth.getFullName()}</div>
            )}
          </section>

          {/* Appearance — light is the normal mode */}
          <section className="animate-rise-in animate-delay-200">
            <h3 className="text-sm font-bold text-ink uppercase tracking-wider px-1 mb-2">Appearance</h3>
            <div className="flex items-center gap-1 p-1.5 bg-sunken rounded-full" role="radiogroup" aria-label="Theme">
              {THEME_OPTIONS.map(({ mode, label, icon: Icon }) => (
                <button
                  key={mode}
                  role="radio"
                  aria-checked={themeMode === mode}
                  onClick={() => handleTheme(mode)}
                  className={`press flex-1 flex items-center justify-center gap-2 min-h-[44px] rounded-full text-sm font-semibold transition-colors ${
                    themeMode === mode ? 'bg-surface text-ink shadow-soft' : 'text-body-text hover:text-ink'
                  }`}
                >
                  <Icon className="w-4 h-4" /> {label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted mt-2 px-1">
              {themeMode === 'system' ? 'Following your device setting.' : themeMode === 'dark' ? 'Dark mode on.' : 'Light mode on.'}
            </p>
          </section>

          {/* Towns — memberships with an exit (join more via the Events town picker) */}
          <section className="animate-rise-in animate-delay-200">
            <h3 className="text-sm font-bold text-ink uppercase tracking-wider px-1 mb-2">Towns</h3>
            {leaveError && (
              <div role="alert" className="mb-3 px-4 py-3 bg-danger/10 rounded-2xl flex items-center gap-2 text-danger-text text-sm">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {leaveError}
              </div>
            )}
            <div className="rounded-3xl bg-surface shadow-soft overflow-hidden divide-y divide-stroke/60">
              {towns.map(town => {
                const isLast = towns.length === 1;
                const busy = leavingTown === town;
                return (
                  <div key={town} className="flex items-center gap-3 px-4 py-3">
                    <span className="w-9 h-9 rounded-full bg-brand-100 flex items-center justify-center shrink-0" aria-hidden="true">
                      <MapPin className="w-4.5 h-4.5 text-brand-600" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-ink truncate">{town}</p>
                      <p className="text-xs text-muted">
                        {town === gasAuth.getActiveTown() ? 'Active town' : 'Member'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleLeaveTown(town)}
                      disabled={isLast || leavingTown !== null}
                      aria-label={isLast ? `${town} is your only town — join another before leaving this one` : `Leave ${town}`}
                      className="press min-h-[44px] px-3.5 rounded-full text-sm font-semibold text-muted hover:text-danger hover:bg-danger/10 transition-colors disabled:opacity-40 disabled:pointer-events-none flex items-center gap-1.5"
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                      {isLast ? 'Only town' : 'Leave'}
                    </button>
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-muted mt-2 px-1">
              Join more towns from the town picker on the Events board.
            </p>
          </section>

          <UpdateButton/>

          {/* Sign out — calm, reversible action; lives above the danger zone */}
          <button type="button" onClick={onManage} className="club-link w-full gap-3">
            <Settings size={19}/> Manage club <ChevronRight size={18} className="ml-auto"/>
          </button>

          <section className="animate-rise-in animate-delay-200">
            <button
              onClick={onSignOut}
              className="press w-full min-h-[56px] rounded-full bg-surface shadow-soft px-5 flex items-center gap-3 text-body-text hover:text-ink transition-colors"
            >
              <span className="w-10 h-10 rounded-full bg-brand-100 flex items-center justify-center shrink-0">
                <LogOut className="w-5 h-5 text-brand-600" />
              </span>
              <span className="text-base font-bold">Sign out</span>
            </button>
          </section>

          <details className="profile-options" onToggle={e => {
            if (!e.currentTarget.open) setConfirmingDelete(false);
          }}>
            <summary>Delete account <ChevronDown size={18} /></summary>
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-danger/10 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5 text-danger" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-body-text mt-1 max-w-sm">
                  Permanently removes your profile, event registrations, and messages. This cannot be undone.
                </p>
              </div>
            </div>

            {deleteError && (
              <div role="alert" className="mt-4 px-4 py-3 bg-danger/10 rounded-2xl flex items-center gap-2 text-danger-text text-sm">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {deleteError}
              </div>
            )}

            <div className="profile-danger mt-4 flex flex-wrap items-center gap-3">
              {!confirmingDelete ? (
                <button
                  onClick={handleDeleteAccount}
                  className="press min-h-[44px] px-5 rounded-full bg-danger/10 text-danger text-sm font-bold hover:bg-danger/20"
                >
                  Delete Account
                </button>
              ) : (
                <>
                  <span className="text-sm font-bold text-danger flex-1 min-w-0">Are you sure? This is permanent.</span>
                  <button
                    onClick={() => setConfirmingDelete(false)}
                    className="press min-h-[44px] px-5 bg-surface border border-stroke text-body-text hover:text-ink text-sm font-semibold rounded-full"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeleteAccount}
                    disabled={isDeleting}
                    className="press flex items-center gap-2 min-h-[44px] px-5 rounded-full bg-danger-fill hover:bg-danger text-white text-sm font-bold disabled:opacity-50"
                  >
                    {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {isDeleting ? 'Deleting…' : 'Confirm Delete'}
                  </button>
                </>
              )}
            </div>
          </details>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-4 text-sm text-muted">
            <a href="/privacy.html" className="inline-flex items-center px-2 min-h-[44px] hover:text-body-text underline underline-offset-2">Privacy</a>
            <span aria-hidden="true">·</span>
            <a href="/terms.html" className="inline-flex items-center px-2 min-h-[44px] hover:text-body-text underline underline-offset-2">Terms</a>
            <span aria-hidden="true">·</span>
            <a href="/support.html" className="inline-flex items-center px-2 min-h-[44px] hover:text-body-text underline underline-offset-2">Support</a>
          </div>
        </div>
      </div>
    </div>
  );
}
