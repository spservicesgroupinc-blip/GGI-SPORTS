import { MemberAvatar } from './ClubUI';
import React, { useState, useEffect } from 'react';
import { fetchFromGas, gasAuth } from '../services/gasService';
import { Users, Trash2, Calendar as CalendarIcon, Plus, ArrowLeft, Loader2, RefreshCw, AlertCircle, Check } from 'lucide-react';

interface AdminPanelProps {
  onBack: () => void;
}

type AdminTab = 'events' | 'members';

/** Now, formatted for an <input type="datetime-local"> min attribute. */
function nowLocalInput(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

/**
 * Club management panel. Every member is an admin — there is no passcode
 * gate or role system — so this opens straight into the tools.
 */
export default function AdminPanel({ onBack }: AdminPanelProps) {
  const activeTown = gasAuth.getActiveTown();

  const [tab, setTab] = useState<AdminTab>('events');
  const [members, setMembers] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isListLoading, setIsListLoading] = useState(true);

  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDate, setNewEventDate] = useState('');
  const [newEventLocation, setNewEventLocation] = useState('');
  const [newEventDescription, setNewEventDescription] = useState('');
  const [newEventCapacity, setNewEventCapacity] = useState('20');
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    loadAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadAdminData = async () => {
    setLoadError(null);
    setIsListLoading(true);
    try {
      const [membersData, eventsData] = await Promise.all([
        fetchFromGas('getMembers'),
        fetchFromGas('getEvents')
      ]);
      setMembers(membersData);
      setEvents(eventsData);
    } catch (err) {
      console.error('Failed to load admin data', err);
      setLoadError("Couldn't load members and events.");
    } finally {
      setIsListLoading(false);
    }
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishing(true);
    setPublishError(null);
    try {
      await fetchFromGas('addEvent', {
        // The list is scoped to the active town, so create there — a
        // different town would publish successfully but never appear here.
        town: activeTown || '',
        event: {
          title: newEventTitle,
          date: new Date(newEventDate).toISOString(),
          location: newEventLocation,
          description: newEventDescription,
          capacity: parseInt(newEventCapacity, 10) || 0
        }
      });
      setNewEventTitle('');
      setNewEventDate('');
      setNewEventLocation('');
      setNewEventDescription('');
      setNewEventCapacity('20');
      loadAdminData();
    } catch (err) {
      setPublishError("Couldn't publish — your draft is saved. Try again.");
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    // Two-step inline confirm (STA-08) — no native confirm()
    if (pendingDeleteId !== id) {
      setPendingDeleteId(id);
      setDeleteError(null);
      return;
    }
    setPendingDeleteId(null);
    setDeletingId(id);
    setDeleteError(null);
    try {
      await fetchFromGas('deleteEvent', { id });
      loadAdminData();
    } catch (err) {
      setDeleteError("Couldn't delete that event. It may already be removed — refresh and check.");
    } finally {
      setDeletingId(null);
    }
  };

  const inputClasses = (hasError: boolean) =>
    `w-full min-h-[44px] bg-sunken border rounded-xl px-3 py-2.5 text-ink text-base outline-none transition-colors ${
      hasError ? 'border-danger animate-shake' : 'border-stroke focus:border-brand-500'
    }`;
  const labelClasses = 'text-sm font-medium text-ink';

  return (
    <div className="admin-page flex-1 flex flex-col h-full bg-canvas overflow-y-auto">
      <header className="pt-safe pb-4 border-b border-stroke flex items-center px-4 md:px-8 bg-canvas/95 backdrop-blur-md sticky top-0 z-10 shrink-0 gap-3 md:gap-6">
        <button
          onClick={onBack}
          title="Exit Admin"
          aria-label="Exit Admin"
          className="p-3 bg-sunken hover:bg-stroke text-body-text hover:text-ink rounded-full transition-colors flex items-center justify-center shrink-0"
        >
          <ArrowLeft className="w-6 h-6" />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="club-display">Manage</h1>
          <p className="text-xs text-muted uppercase tracking-widest mt-0.5 font-semibold truncate">
            {activeTown ? `Managing ${activeTown}` : 'Manage Events & Members'}
          </p>
        </div>
        <button
          onClick={loadAdminData}
          aria-label="Refresh"
          className="p-3 min-h-[44px] min-w-[44px] rounded-xl bg-sunken border border-stroke text-body-text hover:text-ink transition-colors flex items-center justify-center"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </header>

      {/* Segmented tabs — one objective per view (ERG-02) */}
      <div className="px-4 md:px-8 pt-4 sticky top-[calc(max(env(safe-area-inset-top),1rem)+4rem)] z-[5] bg-canvas/95 backdrop-blur-md pb-3">
        <div className="club-tabs max-w-5xl mx-auto" role="tablist">
          {(['events', 'members'] as AdminTab[]).map(t => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors active:bg-surface/60 ${
                tab === t ? 'bg-surface text-ink shadow-soft' : 'text-body-text hover:text-ink'
              }`}
            >
              {t === 'events' ? 'Events' : 'Members'}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 md:px-8 md:pb-8 max-w-5xl mx-auto w-full pb-8 flex-1">

        {loadError && (
          <div role="alert" className="mb-4 p-4 bg-danger/10 border border-danger/30 rounded-xl flex items-center gap-3 text-sm text-danger">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="flex-1">{loadError}</span>
            <button onClick={loadAdminData} className="min-h-[44px] px-3 font-semibold rounded-lg hover:bg-danger/15 shrink-0 flex items-center gap-1.5">
              <RefreshCw className="w-4 h-4" /> Retry
            </button>
          </div>
        )}

        {/* ---------- Events tab ---------- */}
        {tab === 'events' && (
          <div className="space-y-6">
            <details className="bg-surface border border-stroke rounded-2xl px-5 py-1 shadow-soft">
              <summary className="min-h-[44px] text-sm font-bold text-ink flex items-center gap-2 cursor-pointer">
                <Plus className="w-4 h-4" /> Create Event
              </summary>
              <form onSubmit={handleAddEvent} className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
                <div className="md:col-span-2 space-y-1.5">
                  <label htmlFor="ev-title" className={labelClasses}>Event Title</label>
                  <input id="ev-title" required value={newEventTitle} onChange={e => setNewEventTitle(e.target.value)} type="text" className={inputClasses(false)} />
                </div>
                <div className="md:col-span-2 space-y-1.5">
                  <label htmlFor="ev-date" className={labelClasses}>Date & Time</label>
                  <input id="ev-date" required value={newEventDate} onChange={e => setNewEventDate(e.target.value)} type="datetime-local" min={nowLocalInput()} className={`${inputClasses(!!publishError)} tabular`} />
                </div>
                <div className="space-y-1.5">
                  <span className={labelClasses}>Town</span>
                  <div className="min-h-[44px] flex items-center px-3 rounded-xl bg-sunken border border-stroke text-body-text text-sm">
                    {activeTown || 'No town selected'}
                  </div>
                  <p className="text-xs text-muted">Switch towns on the Events board to schedule elsewhere.</p>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="ev-capacity" className={labelClasses}>Capacity (0 = no limit)</label>
                  <input id="ev-capacity" required value={newEventCapacity} onChange={e => setNewEventCapacity(e.target.value)} type="number" min="0" inputMode="numeric" className={`${inputClasses(!!publishError)} tabular`} />
                </div>
                <div className="md:col-span-2 space-y-1.5">
                  <label htmlFor="ev-location" className={labelClasses}>Location</label>
                  <input id="ev-location" required value={newEventLocation} onChange={e => setNewEventLocation(e.target.value)} type="text" className={inputClasses(false)} />
                </div>
                <div className="md:col-span-2 space-y-1.5">
                  <label htmlFor="ev-desc" className={labelClasses}>Description</label>
                  <textarea id="ev-desc" required value={newEventDescription} onChange={e => setNewEventDescription(e.target.value)} rows={3} className={`${inputClasses(!!publishError)} min-h-0 py-2.5`} />
                </div>
                {publishError && (
                  <div role="alert" className="md:col-span-2 flex items-center gap-2 text-sm text-danger">
                    <AlertCircle className="w-4 h-4 shrink-0" /> {publishError}
                  </div>
                )}
                <div className="md:col-span-2">
                  <button type="submit" disabled={publishing} className="min-h-[44px] bg-brand-700 hover:bg-brand-600 active:bg-brand-800 text-white px-6 py-2.5 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 flex items-center gap-2">
                    {publishing && <Loader2 className="w-4 h-4 animate-spin" />}
                    {publishing ? 'Publishing…' : 'Create Event'}
                  </button>
                </div>
              </form>
            </details>

            <section className="bg-surface border border-stroke rounded-2xl p-6 shadow-soft">
              <h3 className="text-sm font-semibold text-muted uppercase tracking-wider mb-4 flex items-center gap-2">
                <CalendarIcon className="w-4 h-4" /> Manage Events
              </h3>
              {isListLoading ? (
                <div className="space-y-3 py-1">
                  {[0, 1, 2].map(i => (
                    <div key={i} className="py-3 space-y-2">
                      <div className="skeleton h-4 w-1/3" />
                      <div className="skeleton h-3 w-2/3" />
                    </div>
                  ))}
                </div>
              ) : events.length === 0 && !loadError ? (
                <p className="text-sm text-muted text-center py-4">No events scheduled yet.</p>
              ) : (
                <div className="divide-y divide-stroke">
                  {events.map((evt) => (
                    <div key={evt.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="text-ink font-semibold truncate">{evt.title}</h4>
                        <p className="text-xs text-muted mt-1 tabular">
                          {new Date(evt.date).toLocaleString()} · {evt.location || 'Location TBD'} · {evt.capacity > 0 ? `${evt.currentRegistrations}/${evt.capacity} spots filled` : `${evt.currentRegistrations} going (no limit)`}
                        </p>
                      </div>
                      {pendingDeleteId === evt.id ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-semibold text-danger hidden sm:inline">Delete?</span>
                          <button
                            onClick={() => handleDeleteEvent(evt.id)}
                            disabled={deletingId === evt.id}
                            className="min-h-[44px] px-3 rounded-xl bg-danger-fill hover:bg-danger text-white text-xs font-semibold transition-colors disabled:opacity-50 flex items-center gap-1.5"
                          >
                            {deletingId === evt.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                            Confirm
                          </button>
                          <button
                            onClick={() => setPendingDeleteId(null)}
                            className="min-h-[44px] px-3 rounded-xl border border-stroke text-body-text text-xs font-semibold hover:text-ink"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleDeleteEvent(evt.id)}
                          aria-label={`Delete ${evt.title}`}
                          className="min-h-[44px] min-w-[44px] p-3 text-muted hover:text-danger hover:bg-danger/10 rounded-xl transition-colors shrink-0"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {deleteError && (
                <p role="alert" className="mt-3 text-sm text-danger flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" /> {deleteError}
                </p>
              )}
            </section>
          </div>
        )}

        {/* ---------- Members tab ---------- */}
        {tab === 'members' && (
          <section className="bg-surface border border-stroke rounded-2xl p-6 shadow-soft">
            <h3 className="text-sm font-semibold text-muted uppercase tracking-wider mb-4 flex items-center gap-2">
              <Users className="w-4 h-4" /> Members
            </h3>
            <div className="divide-y divide-stroke">
              {isListLoading ? (
                [0, 1, 2].map(i => (
                  <div key={i} className="py-3 flex items-center gap-3">
                    <div className="flex-1 space-y-2">
                      <div className="skeleton h-4 w-1/3" />
                      <div className="skeleton h-3 w-1/5" />
                    </div>
                  </div>
                ))
              ) : members.map(member => (
                <div key={member.id} className="py-3 flex items-center justify-between gap-3"><MemberAvatar name={member.fullName} src={member.avatarUrl} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-ink font-semibold truncate">{member.fullName}</p>
                  </div>
                  {member.id === gasAuth.getUserId() && (
                    <span className="text-xs font-semibold text-muted shrink-0">You</span>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

      </div>
    </div>
  );
}
