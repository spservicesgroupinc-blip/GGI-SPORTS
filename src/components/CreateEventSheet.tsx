import { useEffect, useRef, useState } from 'react';
import { X, Calendar, Loader2, Check } from 'lucide-react';
import { fetchFromGas, gasAuth } from '../services/gasService';
import { TOWNS } from '../lib/towns';

interface CreateEventSheetProps {
  open: boolean;
  onClose: () => void;
  /** Called with the event's town after a successful publish so the board can
   *  switch to that town (when needed) and refresh. */
  onCreated: (town: string) => void;
}

/**
 * Member-facing event organizer sheet (ERG-03 bottom sheet pattern):
 * any signed-in user can schedule a club event, not just admins.
 * Escape/scrim dismisses; focus lands on the close button on open.
 */
export default function CreateEventSheet({ open, onClose, onCreated }: CreateEventSheetProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const [title, setTitle] = useState('');
  const [when, setWhen] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [capacity, setCapacity] = useState('20');
  const [town, setTown] = useState(gasAuth.getActiveTown() || TOWNS[0]);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    closeRef.current?.focus();
    // Every open starts from a clean draft: keeping stale fields while the
    // date silently reset to tomorrow could publish the wrong event.
    setTitle('');
    setLocation('');
    setDescription('');
    setCapacity('20');
    // Prefill the next day at a round hour, so most taps are one edit away.
    const d = new Date();
    d.setHours(d.getHours() + 24, 0, 0, 0);
    setWhen(toLocalInput(d));
    setTown(gasAuth.getActiveTown() || TOWNS[0]);

    const getFocusable = () => {
      const panel = panelRef.current;
      if (!panel) return [] as HTMLElement[];
      return Array.from(panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
      )).filter(el => el.offsetParent !== null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      // Keep focus inside the sheet while it is open.
      const nodes = getFocusable();
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const inside = !!panelRef.current && !!active && panelRef.current.contains(active);
      if (e.shiftKey && (active === first || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const canPublish = title.trim().length >= 3 && !!when;

  const submit = async () => {
    if (!canPublish || publishing) return;
    setPublishing(true);
    setError(null);
    try {
      await fetchFromGas('addEvent', {
        town,
        event: {
          title: title.trim(),
          // Send an absolute instant: a bare "YYYY-MM-DDTHH:mm" is interpreted
          // in each viewer's own timezone.
          date: new Date(when).toISOString(),
          location: location.trim(),
          description: description.trim(),
          capacity: Math.max(0, parseInt(capacity, 10) || 0),
        },
      });
      setTitle('');
      setLocation('');
      setDescription('');
      setCapacity('20');
      onCreated(town);
      onClose();
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      const technical =
        raw.startsWith('Server returned status') ||
        raw.startsWith('Invalid JSON response') ||
        raw.startsWith('Google Apps Script returned') ||
        raw.startsWith('The club server took too long') ||
        raw.startsWith('Could not reach the server');
      setError(
        raw.startsWith('LOCK_TIMEOUT')
          ? 'The club board is busy right now — wait a moment and try again.'
          : raw === 'unauthorized'
            ? 'Your session expired — sign in again.'
            : technical
              ? "Couldn't reach the club server. Check your connection and try again."
              : raw || "Couldn't publish the event. Try again."
      );
    } finally {
      setPublishing(false);
    }
  };

  const inputClasses = 'w-full min-h-[48px] bg-surface border border-stroke focus:border-brand-500 rounded-full px-4 text-base text-ink outline-none shadow-soft transition-colors placeholder:text-muted';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center md:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Create event"
    >
      {/* Scrim */}
      <button
        type="button"
        aria-label="Close event creation"
        onClick={onClose}
        className="absolute inset-0 bg-ink/30 backdrop-blur-[2px] animate-fade-in"
      />
      {/* Sheet panel */}
      <div
        ref={panelRef}
        className="relative w-full md:max-w-lg max-h-[92dvh] overflow-y-auto overscroll-contain bg-canvas rounded-t-[28px] md:rounded-3xl px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+24px)] animate-sheet-up shadow-float"
      >
        <div className="sticky top-0 bg-canvas/95 backdrop-blur-sm -mx-5 px-5 pt-1 pb-2 z-10 flex items-center justify-between">
          <span className="absolute left-1/2 -translate-x-1/2 top-1.5 w-10 h-1.5 rounded-full bg-stroke" aria-hidden="true" />
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-brand-text pt-2">Organize</span>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close event creation"
            className="press mt-2 min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-muted hover:text-ink"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <h2 className="text-2xl font-extrabold text-ink tracking-tight mt-2">Schedule an event</h2>
        <p className="text-sm text-body-text mt-1 mb-5">
          Games, practices, team dinners — if the club should know about it, put it on the board.
        </p>

        {error && (
          <div role="alert" className="mb-4 px-4 py-3 bg-danger/10 rounded-2xl text-sm text-danger-text flex items-start gap-2 animate-shake">
            <Calendar className="w-4 h-4 mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => { e.preventDefault(); submit(); }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="evt-title" className="text-sm font-semibold text-ink block mb-1.5">What's happening?</label>
            <input
              id="evt-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Saturday scrimmage"
              maxLength={80}
              className={inputClasses}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="evt-when" className="text-sm font-semibold text-ink block mb-1.5">When</label>
              <input
                id="evt-when"
                type="datetime-local"
                value={when}
                min={toLocalInput(new Date())}
                onChange={(e) => setWhen(e.target.value)}
                className={`${inputClasses} tabular`}
              />
            </div>
            <div>
              <label htmlFor="evt-cap" className="text-sm font-semibold text-ink block mb-1.5">Spots</label>
              <input
                id="evt-cap"
                type="number"
                inputMode="numeric"
                min={0}
                max={999}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                placeholder="0 = no limit"
                className={`${inputClasses} tabular`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="evt-loc" className="text-sm font-semibold text-ink block mb-1.5">
              Where <span className="text-muted font-normal">(optional)</span>
            </label>
            <input
              id="evt-loc"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Field, address, or rink"
              maxLength={100}
              className={inputClasses}
            />
          </div>

          <div>
            <label htmlFor="evt-desc" className="text-sm font-semibold text-ink block mb-1.5">
              Details <span className="text-muted font-normal">(optional)</span>
            </label>
            <textarea
              id="evt-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What to bring, who's playing, anything else"
              rows={3}
              maxLength={400}
              className="w-full bg-surface border border-stroke focus:border-brand-500 rounded-2xl px-4 py-3 text-base text-ink outline-none shadow-soft transition-colors placeholder:text-muted resize-none"
            />
          </div>

          <div>
            <span className="text-sm font-semibold text-ink block mb-1.5">Which town?</span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Event town">
              {TOWNS.map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTown(t)}
                  aria-pressed={town === t}
                  className={`press min-h-[44px] px-4 rounded-full text-sm font-semibold transition-colors flex items-center gap-1.5 ${
                    town === t
                      ? 'bg-brand-700 text-white shadow-brand'
                      : 'bg-sunken text-body-text hover:text-ink border border-stroke'
                  }`}
                >
                  {town === t && <Check className="w-4 h-4" />}
                  {t}
                </button>
              ))}
            </div>
          </div>

          {!canPublish && (
            <p className="text-xs text-muted text-center">
              Add a name and a time to publish.
            </p>
          )}
          <button
            type="submit"
            disabled={!canPublish || publishing}
            className="press w-full min-h-[50px] bg-brand-700 hover:bg-brand-600 text-white rounded-full text-base font-bold shadow-brand disabled:opacity-40 flex items-center justify-center gap-2 mt-2"
          >
            {publishing
              ? <><Loader2 className="w-5 h-5 animate-spin" /> Publishing…</>
              : <><Calendar className="w-5 h-5" /> Put it on the board</>}
          </button>
        </form>
      </div>
    </div>
  );
}

/** Formats a Date for a datetime-local input in local time. */
function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
