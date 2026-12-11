/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef } from 'react';
import { Calendar, LayoutTemplate, Users, MapPin, Clock, LogOut, Settings, MessageSquare, ArrowLeft, ChevronDown, UserSquare, Search, RefreshCw, WifiOff, AlertCircle, Target, Plus, Trash2, Loader2 } from 'lucide-react';
import Login from './components/Login';
import AdminPanel from './components/AdminPanel';
import CreateEventSheet from './components/CreateEventSheet';
import Chat from './components/Chat';
import Dashboard from './components/Dashboard';
import Profile from './components/Profile';
import DirectMessages from './components/DirectMessages';
import InstallPrompt from './components/InstallPrompt';
import SoccerTracker from './features/soccer/SoccerTracker';
import { fetchFromGas, gasAuth } from './services/gasService';
import { TOWNS } from './lib/towns';

type ViewMode = 'calendar' | 'admin' | 'inbox' | 'dashboard' | 'profile' | 'soccer';

const STAGGER = ['', 'animate-delay-100', 'animate-delay-200', 'animate-delay-300', 'animate-delay-400'];

/** Capacity 0 means "no limit" — those events can never be full. */
const isEventFull = (event: { capacity: number; currentRegistrations: number }) =>
  event.capacity > 0 && event.currentRegistrations >= event.capacity;

const NAV_ITEMS: { view: ViewMode; label: string; icon: typeof LayoutTemplate }[] = [
  { view: 'dashboard', label: 'Dashboard', icon: LayoutTemplate },
  { view: 'calendar', label: 'Events', icon: Calendar },
  { view: 'soccer', label: 'Train', icon: Target },
  { view: 'inbox', label: 'Inbox', icon: MessageSquare },
  { view: 'profile', label: 'Profile', icon: UserSquare },
];

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(gasAuth.isAuthenticated());
  const [view, setView] = useState<ViewMode>('dashboard');
  // Hydrate from the persisted session — otherwise admins lose the Admin
  // button on every refresh (the role was only set during login).
  const [userRole, setUserRole] = useState<string>(() => gasAuth.getRole());
  const [activeTown, setActiveTown] = useState<string | null>(gasAuth.getActiveTown());
  const [userTowns, setUserTowns] = useState<string[]>(gasAuth.getTowns());
  const [isSwitchingTown, setIsSwitchingTown] = useState(false);
  // Joining a town is a membership change — confirm it, never do it silently.
  const [pendingJoinTown, setPendingJoinTown] = useState<string | null>(null);
  // Set when the backend forces a logout mid-session, so Login can explain why.
  const [sessionExpired, setSessionExpired] = useState(false);

  const [events, setEvents] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [directMessages, setDirectMessages] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState(false);
  const [selectedEventUrlId, setSelectedEventUrlId] = useState<string | null>(null);
  const [registeringEventId, setRegisteringEventId] = useState<string | null>(null);
  const [registerError, setRegisterError] = useState<{ eventId: string; message: string } | null>(null);

  // Event board search & filter
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'week'>('all');

  // Connection health (FND-03): stale-data banner instead of silent failure
  const [isStale, setIsStale] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);

  // Focused-task tracking so global bottom nav can hide (ERG-04)
  const [dmThreadOpen, setDmThreadOpen] = useState(false);

  // Member event organizer — any signed-in user can schedule events
  const [isCreateEventOpen, setIsCreateEventOpen] = useState(false);
  const createTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const showStatus = (message: string) => {
    setStatusNotice(message);
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusNotice(null), 4000);
  };

  // Inbox sub-tab: town-wide chat or direct messages
  const [inboxTab, setInboxTab] = useState<'chat' | 'dms'>('chat');

  // Inline town-join error (no native alerts)
  const [townError, setTownError] = useState<string | null>(null);

  const [seenEventIds, setSeenEventIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('seenEventIds') || '[]'); } catch { return []; }
  });

  const [seenMessageIds, setSeenMessageIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('seenMessageIds') || '[]'); } catch { return []; }
  });

  const [seenDirectMessageIds, setSeenDirectMessageIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('seenDirectMessageIds') || '[]'); } catch { return []; }
  });

  const toastedMessageIds = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);
  const [activeToast, setActiveToast] = useState<{ id: string, text: string, fromUser: string, fromUserId: string } | null>(null);

  useEffect(() => {
    localStorage.setItem('seenEventIds', JSON.stringify(seenEventIds));
  }, [seenEventIds]);

  useEffect(() => {
    localStorage.setItem('seenMessageIds', JSON.stringify(seenMessageIds));
  }, [seenMessageIds]);

  useEffect(() => {
    localStorage.setItem('seenDirectMessageIds', JSON.stringify(seenDirectMessageIds));
  }, [seenDirectMessageIds]);

  useEffect(() => {
    if (view === 'calendar' && events.length > 0) {
      setSeenEventIds(prev => {
        const newIds = events.map(e => e.id).filter(id => !prev.includes(id));
        return newIds.length > 0 ? [...prev, ...newIds] : prev;
      });
    }
  }, [view, events]);

  useEffect(() => {
    if (view === 'inbox' && inboxTab === 'chat' && messages.length > 0) {
      setSeenMessageIds(prev => {
        const newIds = messages.map(m => m.id).filter(id => !prev.includes(id));
        return newIds.length > 0 ? [...prev, ...newIds] : prev;
      });
    }
  }, [view, inboxTab, messages]);

  useEffect(() => {
    if (directMessages.length > 0) {
      const userId = gasAuth.getUserId();
      const unseenDMs = directMessages.filter(m => m.toUserId === userId && !seenDirectMessageIds.includes(m.id));
      if (unseenDMs.length > 0) {
        const newest = unseenDMs[unseenDMs.length - 1];
        if (!toastedMessageIds.current.has(newest.id)) {
            toastedMessageIds.current.add(newest.id);
            const fromMember = members.find(m => m.id === newest.fromUserId);
            if (fromMember && !(view === 'inbox' && inboxTab === 'dms' && dmThreadOpen)) {
                setActiveToast({
                    id: newest.id,
                    text: newest.text,
                    fromUser: fromMember.fullName,
                    fromUserId: fromMember.id
                });

                try {
                   if (navigator.vibrate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate(200);
                } catch(e) {}

                if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
                toastTimerRef.current = window.setTimeout(() => setActiveToast(null), 4000);
            }
        }
      }
    }
  }, [directMessages, seenDirectMessageIds, members, view]);

  const markDMsAsSeen = (fromUserId: string) => {
    setSeenDirectMessageIds(prev => {
        const userId = gasAuth.getUserId();
        const newIds = directMessages
            .filter(m => m.toUserId === userId && m.fromUserId === fromUserId)
            .map(m => m.id)
            .filter(id => !prev.includes(id));
        return newIds.length > 0 ? [...prev, ...newIds] : prev;
    });
  };

  useEffect(() => {
    const handleUnauthorized = () => {
      // Only a mid-session expiry deserves the "session expired" banner —
      // Profile's own sign-out/delete flows route to Login deliberately.
      if (authedRef.current) setSessionExpired(true);
      setIsAuthenticated(false);
      setView('dashboard');
    };
    window.addEventListener('gas-unauthorized', handleUnauthorized);
    return () => window.removeEventListener('gas-unauthorized', handleUnauthorized);
  }, []);

  // Latest town, readable from inside an in-flight request.
  const activeTownRef = useRef(activeTown);
  activeTownRef.current = activeTown;

  // Current auth state for event handlers that run before a re-render.
  const authedRef = useRef(isAuthenticated);
  authedRef.current = isAuthenticated;

  const pollState = useRef({ inFlight: false, queued: false, seq: 0 });
  const loadData = async (opts?: { force?: boolean }) => {
    if (!isAuthenticated || !activeTown) return;
    const state = pollState.current;
    if (state.inFlight) {
      // Never stack polls: a slow backend response would otherwise let the
      // 15-second timer pile up requests (and lock waits) on top of each other.
      // A forced refresh (after a write or a town switch) runs once when the
      // current request finishes instead of being silently dropped.
      if (opts?.force) state.queued = true;
      return;
    }
    state.inFlight = true;
    const seq = ++state.seq;
    const town = activeTown;
    try {
      const data = await fetchFromGas('pollData', { town });
      // Discard stale responses: switching towns while a poll is in flight
      // must not overwrite the new town's events/chat with the old town's.
      if (seq !== state.seq || town !== activeTownRef.current) return;
      if (data) {
        setEvents(data.events || []);
        setMessages(data.messages || []);
        setDirectMessages(data.directMessages || []);
        setMembers(data.members || []);
      }
      setIsStale(false);
      setLastUpdated(Date.now());
    } catch (err) {
      if (seq === state.seq && town === activeTownRef.current) {
        console.error('Failed to poll data:', err);
        setIsStale(true);
      }
    } finally {
      state.inFlight = false;
      if (state.queued) {
        state.queued = false;
        loadData();
      }
    }
  };

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (isAuthenticated && activeTown) {
      setIsLoadingEvents(true);
      loadData({ force: true }).finally(() => {
        setIsLoadingEvents(false);
      });
      interval = setInterval(() => {
        loadData();
      }, 15000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, activeTown]);

  // Organizer/admin delete. Lets the error bubble so the confirm control can
  // show a recoverable message, and updates the board without a full reload.
  const handleDeleteEvent = async (eventId: string) => {
    await fetchFromGas('deleteEvent', { id: eventId });
    setEvents(prev => prev.filter(e => e.id !== eventId));
    setSelectedEventUrlId(null);
    setRegisterError(null);
    loadData();
  };

  const handleRegister = async (eventId: string) => {
    setRegisteringEventId(eventId);
    setRegisterError(null);
    try {
      await fetchFromGas('registerForEvent', { eventId });
      // Optimistic confirmation — don't make the user wait on a full refetch (STA-08)
      const myName = gasAuth.getFullName();
      setEvents(prev => prev.map(e =>
        e.id === eventId
          ? { ...e, attendees: [...(e.attendees || []), myName], currentRegistrations: (e.currentRegistrations || 0) + 1 }
          : e
      ));
      setRegisteringEventId(null);
      loadData(); // reconcile in the background
    } catch (error) {
      const raw = error instanceof Error ? error.message : 'Failed to register';
      const friendly =
        raw === 'Already registered for this event'
          ? "You're already registered for this event."
          : raw === 'Event is full'
            ? 'This event just filled up.'
            : raw === 'unauthorized'
              ? 'Your session expired — please sign in again.'
              : raw.startsWith('LOCK_TIMEOUT')
                ? 'The club board is busy — try again in a moment.'
                : "Couldn't reach the club server. Check your connection and try again.";
      setRegisterError({ eventId, message: friendly });
    } finally {
      setRegisteringEventId(null);
    }
  };

  const unreadEventsCount = events.filter(e => !seenEventIds.includes(e.id)).length;
  const unreadMessagesCount = messages.filter(m => !seenMessageIds.includes(m.id)).length;
  const unreadDirectMessagesCount = directMessages.filter(m => m.toUserId === gasAuth.getUserId() && !seenDirectMessageIds.includes(m.id)).length;
  const unreadInboxCount = unreadMessagesCount + unreadDirectMessagesCount;

  const handleLoginSuccess = (role?: string, opts?: { initialView?: 'profile' | 'dashboard' }) => {
    setIsAuthenticated(true);
    setUserRole(role || gasAuth.getRole());
    setActiveTown(gasAuth.getActiveTown());
    setUserTowns(gasAuth.getTowns());
    setSessionExpired(false);
    // Fresh signups land in the Avatar Studio; sign-ins go to the Dashboard.
    if (opts?.initialView) setView(opts.initialView);
  };

  const handleTownChange = (town: string) => {
    if (!town || town === activeTown) return;
    if (userTowns.includes(town)) {
      // Already a member — switching is safe and reversible.
      gasAuth.setActiveTown(town);
      setActiveTown(town);
      setSelectedEventUrlId(null);
    } else {
      // Joining is a membership change: confirm it instead of doing it
      // silently on a dropdown tap.
      setPendingJoinTown(town);
    }
  };

  const confirmJoinTown = async () => {
    const town = pendingJoinTown;
    if (!town) return;
    setIsSwitchingTown(true);
    setTownError(null);
    try {
      const res = await fetchFromGas('addTownToUser', { townToAdd: town });
      const towns = res.towns || [...userTowns, town];
      setUserTowns(towns);
      gasAuth.setTowns(towns);
      gasAuth.setActiveTown(town);
      setActiveTown(town);
      setSelectedEventUrlId(null);
      setPendingJoinTown(null);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Failed to join town';
      setTownError(
        raw === 'unauthorized'
          ? 'Session expired — please sign in again.'
          : `Couldn't join ${town}. Tap the town selector to retry.`
      );
      setPendingJoinTown(null);
    } finally {
      setIsSwitchingTown(false);
    }
  };

  /** Leaves a town (Profile). Returns the updated list; throws on failure. */
  const handleLeaveTown = async (town: string): Promise<string[]> => {
    const res = await fetchFromGas('removeTownFromUser', { townToRemove: town });
    const towns = res.towns || userTowns.filter(t => t !== town);
    setUserTowns(towns);
    gasAuth.setTowns(towns);
    // If the active town was the one left, fall back to another membership.
    if (activeTown && !towns.includes(activeTown)) {
      const next = towns[0] || null;
      gasAuth.setActiveTown(next || '');
      setActiveTown(next);
      setSelectedEventUrlId(null);
    }
    return towns;
  };

  const handleEventCreated = async (town: string) => {
    // The new event lives in the town it was published to. If that isn't the
    // active town, switch the board there so the organizer actually sees it.
    if (town && town !== activeTown) {
      await handleTownChange(town);
    } else {
      loadData({ force: true });
    }
    showStatus(town ? `Event posted to ${town}.` : 'Event posted to the board.');
    createTriggerRef.current?.focus();
  };

  const handleLogout = async () => {
    // Revoke the session server-side so a copied token stops working.
    try { await fetchFromGas('logout'); } catch { /* best effort */ }
    gasAuth.logout();
    setIsAuthenticated(false);
    setView('dashboard');
  };

  const selectedEvent = events.find(e => e.id === selectedEventUrlId);

  // Mobile event detail behaves like a modal: move focus into it, let Escape
  // dismiss it, and keep the covered board out of the tab order mentally.
  const mobileDetailBackRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const isMobile = !window.matchMedia('(min-width: 1024px)').matches;
    if (!(selectedEvent && view === 'calendar') || !isMobile) return;
    mobileDetailBackRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedEventUrlId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedEventUrlId, view]);

  // Focused tasks hide the global bottom nav (ERG-04)
  const isFocusedTask = view === 'admin' || (view === 'inbox' && inboxTab === 'dms' && dmThreadOpen);

  // Filtered events for the board
  const filteredEvents = events
    .filter(e => {
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        if (!e.title?.toLowerCase().includes(q) && !e.location?.toLowerCase().includes(q)) return false;
      }
      if (dateFilter === 'week') {
        const now = new Date();
        const weekAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        const d = new Date(e.date);
        return d >= new Date(now.setHours(0, 0, 0, 0)) && d <= weekAhead;
      }
      return true;
    })
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  if (!isAuthenticated) {
    return <Login onLogin={handleLoginSuccess} sessionExpired={sessionExpired} />;
  }

  const staleBanner = isStale && (
    <div className="flex items-center gap-3 px-4 py-2.5 bg-warning/10 border-b border-warning/30 text-sm text-warning-text">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span className="flex-1 min-w-0">
        {lastUpdated === null
          ? "Can't reach the server — no data loaded yet."
          : (
            <>
              Can't reach the server — showing data from{' '}
              <span className="tabular font-semibold">
                {new Date(lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </>
          )}
      </span>
      <button
        onClick={() => loadData({ force: true })}
        className="flex items-center gap-1.5 min-h-[44px] px-3 font-semibold rounded-lg bg-warning/15 hover:bg-warning/25 active:scale-[0.98] transition-all shrink-0"
      >
        <RefreshCw className="w-4 h-4" /> Retry
      </button>
    </div>
  );

  const townSelect = (compact: boolean) => (
    <select
      value={activeTown || ''}
      onChange={(e) => handleTownChange(e.target.value)}
      disabled={isSwitchingTown}
      aria-label="Active town"
      className={`min-h-[44px] rounded-full bg-sunken border border-stroke text-base font-medium text-ink outline-none appearance-none focus:border-brand-500 disabled:opacity-50 ${
        compact ? 'pl-3 pr-8' : 'w-full pl-3 pr-8'
      }`}
    >
      <option value="" disabled>Select Town</option>
      {TOWNS.map(t => (
        <option key={t} value={t}>{t} {!userTowns.includes(t) ? '(Join)' : ''}</option>
      ))}
    </select>
  );

  return (
    <div className="h-[100dvh] w-full text-body-text font-sans flex flex-col md:flex-row overflow-hidden">
      {/* Sidebar - Desktop */}
      <aside className="hidden md:flex w-64 bg-surface/80 backdrop-blur-md border-r border-stroke/60 flex-col shrink-0">
        <div className="p-6 flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 rotate-[-4deg] shadow-brand flex items-center justify-center">
             <span className="font-extrabold text-white text-lg">G</span>
          </div>
          <span className="font-extrabold text-ink tracking-tight text-lg">Youth Sports</span>
        </div>

        <div className="px-4 pb-4 border-b border-stroke">
          <span className="text-xs font-semibold text-muted uppercase tracking-wider block mb-2">Active Town</span>
          <div className="relative">
            {townSelect(false)}
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
          </div>
          {townError && <p role="alert" className="mt-2 text-xs text-danger font-medium">{townError}</p>}
        </div>

        <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-xs font-semibold text-muted uppercase tracking-wider">Navigation</div>
          {NAV_ITEMS.map(({ view: v, label, icon: Icon }) => (
            <button key={v} onClick={() => setView(v)} className={`press relative flex w-full items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-full transition-colors ${view === v ? 'bg-brand-100 text-brand-text font-semibold' : 'text-body-text hover:bg-sunken hover:text-ink'}`}>
              <Icon className={`w-5 h-5 ${view === v ? 'scale-110' : ''} transition-transform`} /> <span>{label}</span>
              {v === 'calendar' && unreadEventsCount > 0 && <span className="absolute right-3 bg-info text-on-info text-xs font-bold px-1.5 py-0.5 rounded-full tabular">{unreadEventsCount}</span>}
              {v === 'inbox' && unreadInboxCount > 0 && <span className="absolute right-3 bg-info text-on-info text-xs font-bold px-1.5 py-0.5 rounded-full tabular">{unreadInboxCount}</span>}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-stroke space-y-4">
          <div className="flex items-center justify-between gap-2 p-2.5 bg-sunken rounded-xl">
            <div className="flex items-center gap-3 min-w-0">
            {gasAuth.getAvatarUrl() ? (
                <img
                  src={gasAuth.getAvatarUrl()}
                  alt="Your avatar"
                  className="w-10 h-10 rounded-full object-cover shrink-0 bg-brand-100"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-brand-100 text-on-brand flex items-center justify-center text-xs font-bold shrink-0 uppercase">
                  {gasAuth.getFullName().split(' ').map(n => n[0]).slice(0, 2).join('')}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="text-sm text-ink font-medium truncate">{gasAuth.getFullName()}</div>
                <div className="text-xs text-muted uppercase font-semibold">{userRole}</div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="p-3 text-muted hover:text-ink transition-colors rounded-xl hover:bg-surface"
              title="Log out"
              aria-label="Log out"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
          <div className="text-center text-xs text-muted px-2 leading-snug">
            Grant, Grace, and Isaiah Russell are the owners of this club
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {/* Global connection banner — covers every view (FND-03) */}
        {staleBanner}
        {view === 'admin' ? (
          <AdminPanel
            onBack={() => setView('calendar')}
          />
        ) : view === 'soccer' ? (
          <SoccerTracker />
        ) : view === 'inbox' ? (
          <main className="flex-1 flex flex-col h-full overflow-hidden">
            <header className="pt-safe pb-3 flex items-center px-4 md:px-6 bg-canvas/80 backdrop-blur-md sticky top-0 z-10 shrink-0 gap-3">
              <h2 className="text-xl font-extrabold text-ink tracking-tight flex-1">Inbox</h2>
              <div className="grid grid-cols-2 p-1 bg-sunken rounded-full gap-1" role="tablist" aria-label="Inbox type">
                <button
                  role="tab"
                  aria-selected={inboxTab === 'chat'}
                  onClick={() => setInboxTab('chat')}
                  className={`press min-h-[44px] px-4 rounded-full text-sm font-semibold transition-colors ${inboxTab === 'chat' ? 'bg-surface text-ink shadow-soft' : 'text-body-text hover:text-ink'}`}
                >
                  Town Chat
                </button>
                <button
                  role="tab"
                  aria-selected={inboxTab === 'dms'}
                  onClick={() => setInboxTab('dms')}
                  className={`press min-h-[44px] px-4 rounded-full text-sm font-semibold transition-colors ${inboxTab === 'dms' ? 'bg-surface text-ink shadow-soft' : 'text-body-text hover:text-ink'}`}
                >
                  Direct
                </button>
              </div>
            </header>
            {inboxTab === 'chat' ? (
              <Chat key={activeTown} messages={messages} isLoading={isLoadingEvents} onRefresh={loadData} />
            ) : (
              <DirectMessages
                onBack={() => setView('dashboard')}
                directMessages={directMessages}
                members={members}
                markDMsAsSeen={markDMsAsSeen}
                seenMessageIds={seenDirectMessageIds}
                isLoading={isLoadingEvents}
                onFocusedChange={setDmThreadOpen}
              />
            )}
          </main>
        ) : view === 'profile' ? (
          <main className="flex-1 flex flex-col h-full overflow-hidden">
            <Profile onBack={() => setView('dashboard')} onLeaveTown={handleLeaveTown} />
          </main>
        ) : view === 'dashboard' ? (
          <main className="flex-1 flex flex-col h-full overflow-hidden">
            <Dashboard events={events} isLoading={isLoadingEvents} onViewEvents={() => setView('calendar')} />
          </main>
        ) : (
          <div className="flex-1 flex overflow-hidden">
            <main className="flex-1 flex flex-col h-full bg-canvas overflow-y-auto">
              <header className="pt-safe pb-3 flex items-center justify-between px-4 md:px-8 bg-canvas/80 backdrop-blur-md sticky top-0 z-10 shrink-0 gap-3">
                <div className="flex-1 min-w-0">
                  <h1 className="text-xl font-extrabold text-ink tracking-tight truncate">Events</h1>
                  <p className="text-xs text-muted mt-0.5 hidden md:block uppercase tracking-widest font-semibold">Explore & Register</p>
                  <div className="flex items-center gap-2 mt-1 md:hidden">
                    <div className="relative -ml-1">
                      {townSelect(true)}
                      <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted pointer-events-none" />
                    </div>
                  </div>
                  {townError && <p role="alert" className="md:hidden mt-1 text-xs text-danger font-medium">{townError}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={(e) => {
                      createTriggerRef.current = e.currentTarget;
                      setIsCreateEventOpen(true);
                    }}
                    aria-label="Create event"
                    className="press min-h-[44px] pl-3.5 pr-4 rounded-full bg-brand-700 hover:bg-brand-600 active:bg-brand-800 text-white text-sm font-bold transition-colors flex items-center gap-1.5 shadow-brand"
                  >
                    <Plus className="w-4 h-4" /> <span className="hidden sm:inline">New event</span>
                  </button>
                  {/* Open to every member — everyone is an admin now. */}
                  <button
                    onClick={() => setView('admin')}
                    aria-label="Admin panel"
                    className="min-h-[44px] px-4 rounded-xl bg-sunken border border-stroke hover:text-ink text-body-text text-sm font-semibold transition-colors flex items-center gap-2 shrink-0"
                  >
                    <Settings className="w-4 h-4" /> <span className="hidden sm:inline">Admin</span>
                  </button>
                </div>
              </header>

              <div className="p-4 md:p-8 pt-4 max-w-5xl mx-auto w-full flex-1 pb-28 md:pb-8">
                {/* Search & filter */}
                <div className="flex flex-col sm:flex-row gap-3 mb-4 md:mb-6">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search events or locations"
                      aria-label="Search events"
                      className="w-full min-h-[44px] pl-10 pr-4 rounded-full bg-surface/85 border border-stroke/70 text-base text-ink outline-none focus:border-brand-500 focus:bg-surface placeholder:text-muted shadow-soft"
                    />
                  </div>
                  <div className="flex gap-2" role="group" aria-label="Date filter">
                    {(['all', 'week'] as const).map(f => (
                      <button
                        key={f}
                        onClick={() => setDateFilter(f)}
                        aria-pressed={dateFilter === f}
                        className={`press min-h-[44px] px-4 rounded-full text-sm font-semibold ${
                          dateFilter === f
                            ? 'bg-brand-700 text-white shadow-brand'
                            : 'bg-sunken text-body-text hover:text-ink border border-stroke'
                        }`}
                      >
                        {f === 'all' ? 'All events' : 'This week'}
                      </button>
                    ))}
                  </div>
                </div>

                {isLoadingEvents ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 md:gap-6">
                    {[0, 1, 2, 3].map(i => (
                      <div key={i} className="bg-surface border border-stroke rounded-2xl overflow-hidden">
                        <div className="p-5 space-y-3">
                          <div className="skeleton h-5 w-3/4" />
                          <div className="skeleton h-4 w-1/2" />
                          <div className="skeleton h-4 w-2/3" />
                          <div className="skeleton h-4 w-1/2" />
                        </div>
                        <div className="px-5 py-3 border-t border-stroke flex justify-between">
                          <div className="skeleton h-3.5 w-20" />
                          <div className="skeleton h-3.5 w-14" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredEvents.length === 0 ? (
                  <div className="text-center py-14 px-6 mt-4 animate-pop-in">
                    <div className="w-20 h-20 mx-auto rounded-full bg-brand-100 flex items-center justify-center animate-float">
                      <Calendar className="w-9 h-9 text-brand-600" />
                    </div>
                    <h3 className="text-xl font-extrabold text-ink mt-6">
                      {events.length === 0 ? 'No events yet' : 'No matching events'}
                    </h3>
                    <p className="text-base text-body-text mt-2 max-w-sm mx-auto">
                      {events.length === 0
                        ? 'Be the first to organize something — practices, games, team dinners all live here.'
                        : 'Try a different search or switch the date filter back to all events.'}
                    </p>
                    <div className="flex items-center justify-center gap-3 mt-6">
                      <button
                        onClick={() => loadData({ force: true })}
                        className="min-h-[44px] px-4 rounded-xl bg-sunken border border-stroke text-sm font-semibold text-body-text hover:text-ink active:scale-[0.98] transition-all flex items-center gap-2"
                      >
                        <RefreshCw className="w-4 h-4" /> Refresh
                      </button>
                      {(searchQuery || dateFilter !== 'all') && (
                        <button
                          onClick={() => { setSearchQuery(''); setDateFilter('all'); }}
                          className="min-h-[44px] px-4 rounded-xl bg-brand-100 text-brand-text text-sm font-semibold hover:bg-brand-300/40 active:scale-[0.98] transition-all"
                        >
                          Clear search
                        </button>
                      )}
                      {events.length === 0 && (
                        <button
                          onClick={(e) => {
                            createTriggerRef.current = e.currentTarget;
                            setIsCreateEventOpen(true);
                          }}
                          className="min-h-[44px] px-4 rounded-xl bg-brand-700 hover:bg-brand-600 active:bg-brand-800 text-white text-sm font-semibold transition-colors flex items-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" /> Create Event
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 md:gap-5">
                    {filteredEvents.map((evt, i) => {
                      const isSelected = selectedEventUrlId === evt.id;
                      const isFull = isEventFull(evt);
                      const fillPct = evt.capacity > 0 ? Math.min(100, Math.round((evt.currentRegistrations / evt.capacity) * 100)) : 0;
                      const d = new Date(evt.date);
                      return (
                        <button
                          key={evt.id}
                          onClick={() => setSelectedEventUrlId(evt.id)}
                          className={`animate-rise-in ${STAGGER[Math.min(i + 1, 4)]} press text-left bg-surface/85 hover:bg-surface rounded-3xl p-4 md:p-5 shadow-soft hover:shadow-float transition-all cursor-pointer ${
                            isSelected ? 'ring-2 ring-brand-500 bg-surface' : ''
                          }`}
                        >
                          <div className="flex items-start gap-4">
                            {/* Playful date badge */}
                            <div className="w-14 h-14 shrink-0 rounded-2xl bg-brand-100 text-brand-text flex flex-col items-center justify-center rotate-[-3deg]">
                              <span className="text-[10px] font-extrabold tracking-widest leading-none">
                                {d.toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}
                              </span>
                              <span className="text-xl font-extrabold leading-none mt-0.5 tabular">{d.getDate()}</span>
                            </div>
                            <div className="flex-1 min-w-0">
                              <h3 className="text-base font-bold text-ink leading-tight line-clamp-2">{evt.title}</h3>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-sm text-body-text">
                                <span className="flex items-center gap-1.5 tabular">
                                  <Clock className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                                  {d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                                </span>
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <MapPin className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                                  <span className="truncate">{evt.location}</span>
                                </span>
                              </div>
                            </div>
                          </div>
                          {/* Capacity meter — 0 means no limit */}
                          <div className="mt-4">
                            <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                              <span className={isFull ? 'text-warning-text' : 'text-muted'}>
                                {evt.capacity === 0 ? 'No limit' : isFull ? 'Full — waitlist only' : 'Spots filling'}
                              </span>
                              <span className={`tabular ${isFull ? 'text-warning-text' : 'text-brand-text'}`}>
                                {evt.capacity === 0 ? `${evt.currentRegistrations} going` : `${evt.currentRegistrations} / ${evt.capacity}`}
                              </span>
                            </div>
                            {evt.capacity > 0 && (
                              <div className="h-2 rounded-full bg-sunken overflow-hidden">
                                <div
                                  className={`h-full rounded-full origin-left ${isFull ? 'bg-warning' : 'bg-gradient-to-r from-brand-300 to-brand-500'}`}
                                  style={{ width: `${fillPct}%`, animation: 'grow-bar 500ms cubic-bezier(0.22,1,0.36,1) both' }}
                                />
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </main>

            {/* Right Panel - Event Details (Desktop only, mobile handled via overlay) */}
            <aside className="hidden lg:flex w-80 bg-surface border-l border-stroke flex-col shrink-0">
              {selectedEvent ? (
                <EventDetail
                  key={selectedEvent.id}
                  event={selectedEvent}
                  onRegister={handleRegister}
                  registering={registeringEventId === selectedEvent.id}
                  error={registerError && registerError.eventId === selectedEvent.id ? registerError.message : null}
                  onDismissError={() => setRegisterError(null)}
                  myName={gasAuth.getFullName()}
                  canDelete={selectedEvent.createdBy === gasAuth.getUserId() || userRole === 'admin'}
                  onDelete={() => handleDeleteEvent(selectedEvent.id)}
                />
              ) : (
                <div className="p-6 h-full flex flex-col items-center justify-center text-center space-y-4 text-muted">
                  <LayoutTemplate className="w-12 h-12 text-stroke" />
                  <div>
                    <h3 className="text-sm font-medium text-body-text">No event selected</h3>
                    <p className="text-xs mt-1">Select an event from the board to view details.</p>
                  </div>
                </div>
              )}
            </aside>
          </div>
        )}

        {/* Town-join confirmation — a dropdown tap must never silently change membership */}
        {pendingJoinTown && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center md:items-center"
            role="dialog"
            aria-modal="true"
            aria-label={`Join ${pendingJoinTown}`}
          >
            <button
              type="button"
              aria-label="Cancel joining town"
              onClick={() => setPendingJoinTown(null)}
              className="absolute inset-0 bg-ink/30 backdrop-blur-[2px] animate-fade-in"
            />
            <div className="relative w-full md:max-w-sm bg-canvas rounded-t-[28px] md:rounded-3xl px-5 pt-5 pb-[calc(env(safe-area-inset-bottom)+24px)] animate-sheet-up shadow-float">
              <h2 className="text-xl font-extrabold text-ink tracking-tight">Join the {pendingJoinTown} club?</h2>
              <p className="text-sm text-body-text mt-1.5">
                You'll see {pendingJoinTown}'s event board and chat. You can leave anytime from your profile.
              </p>
              <div className="flex gap-2.5 mt-5">
                <button
                  type="button"
                  onClick={() => setPendingJoinTown(null)}
                  className="press flex-1 min-h-[48px] rounded-full bg-sunken border border-stroke text-body-text hover:text-ink font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmJoinTown}
                  disabled={isSwitchingTown}
                  className="press flex-1 min-h-[48px] rounded-full bg-brand-700 hover:bg-brand-600 text-white font-bold shadow-brand disabled:opacity-40 flex items-center justify-center gap-2"
                >
                  {isSwitchingTown && <Loader2 className="w-4 h-4 animate-spin" />}
                  {isSwitchingTown ? 'Joining…' : `Join ${pendingJoinTown}`}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Install suggestion — sits above the dock, only when not installed */}
        <InstallPrompt />

        {/* Member event organizer sheet — any signed-in user */}
        <CreateEventSheet
          open={isCreateEventOpen}
          onClose={() => {
            setIsCreateEventOpen(false);
            createTriggerRef.current?.focus();
          }}
          onCreated={handleEventCreated}
        />

        {/* Mobile Bottom Navigation — floating pill dock */}
        {!isFocusedTask && !(selectedEvent && view === 'calendar') && (
          <nav className="md:hidden fixed bottom-[calc(env(safe-area-inset-bottom)+10px)] left-3 right-3 z-40 flex items-center gap-1 bg-surface/95 backdrop-blur-md border border-stroke/50 rounded-full shadow-float px-2 h-[64px]">
            {NAV_ITEMS.map(({ view: v, label, icon: Icon }) => {
              const badge =
                v === 'calendar' ? unreadEventsCount :
                v === 'inbox' ? unreadInboxCount : 0;
              const active = view === v;
              return (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  aria-label={label}
                  aria-current={active ? 'page' : undefined}
                  className={`press flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[52px] rounded-full ${active ? 'bg-brand-100 text-brand-text' : 'text-muted'}`}
                >
                  <div className="relative">
                    <Icon className={`w-6 h-6 transition-transform ${active ? 'scale-110' : ''}`} />
                    {badge > 0 && <span className="absolute -top-1 -right-2 bg-info text-on-info text-xs font-bold px-1 min-w-4 h-4 flex items-center justify-center rounded-full tabular">{badge}</span>}
                  </div>
                  <span className={`text-[10px] leading-none ${active ? 'font-bold' : 'font-semibold'}`}>{label}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Mobile Event Details Overlay */}
        {selectedEvent && view === 'calendar' && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Event details"
            className="lg:hidden absolute inset-0 z-40 bg-canvas flex flex-col animate-rise-in"
          >
            <header className="pt-safe pb-4 border-b border-stroke flex items-center px-4 sticky top-0 bg-canvas/95 backdrop-blur-md shrink-0 gap-3">
              <button
                ref={mobileDetailBackRef}
                onClick={() => setSelectedEventUrlId(null)}
                aria-label="Back to events"
                title="Back"
                className="p-3 -ml-2 bg-sunken hover:bg-stroke text-body-text hover:text-ink transition-colors rounded-full"
              >
                <ArrowLeft className="w-6 h-6" />
              </button>
              <h2 className="text-lg font-bold text-ink truncate flex-1">{selectedEvent.title}</h2>
            </header>

            <div className="flex-1 overflow-y-auto p-4 space-y-6">
              <EventDetailBody event={selectedEvent} />
            </div>

            <div className="p-4 bg-surface border-t border-stroke shrink-0 pb-safe">
              {registerError && registerError.eventId === selectedEvent.id && (
                <div role="alert" className="flex items-center gap-2 text-sm text-danger mb-3">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="flex-1">{registerError.message}</span>
                </div>
              )}
              <RegisterButton
                event={selectedEvent}
                myName={gasAuth.getFullName()}
                registering={registeringEventId === selectedEvent.id}
                onRegister={() => handleRegister(selectedEvent.id)}
              />
              {(selectedEvent.createdBy === gasAuth.getUserId() || userRole === 'admin') && (
                <DeleteEventControl
                  key={selectedEvent.id}
                  eventTitle={selectedEvent.title}
                  onDelete={() => handleDeleteEvent(selectedEvent.id)}
                  compact
                />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Action confirmation (create event, etc.) — announced to screen readers */}
      {statusNotice && (
        <div role="status" aria-live="polite" className="absolute top-safe pt-4 left-0 right-0 flex justify-center z-50 pointer-events-none px-4">
          <div className="bg-ink text-canvas text-sm font-semibold px-4 py-2.5 rounded-full shadow-float animate-drop-in max-w-[90%] text-center">
            {statusNotice}
          </div>
        </div>
      )}

      {/* Global Toast Notification */}
      {activeToast && (
        <div className="absolute top-safe pt-4 left-0 right-0 flex justify-center z-50 pointer-events-none px-4">
          <button
            onClick={() => {
               setView('inbox');
               setInboxTab('dms');
               setActiveToast(null);
               setDmThreadOpen(false);
            }}
            className="bg-surface border border-stroke shadow-soft p-3 pr-4 rounded-2xl flex items-center gap-3 pointer-events-auto cursor-pointer max-w-[400px] w-full text-left animate-drop-in"
          >
            <div className="w-10 h-10 rounded-full bg-brand-100 flex items-center justify-center shrink-0">
               <MessageSquare className="w-5 h-5 text-brand-700" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-ink truncate">{activeToast.fromUser}</div>
              <div className="text-xs text-body-text truncate">{activeToast.text}</div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- Event detail pieces (shared by desktop panel & mobile overlay) ---------- */

function EventDetailBody({ event }: { event: any }) {
  return (
    <>
      <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 bg-brand-100 text-brand-text w-fit rounded-full tabular">
        {event.capacity > 0
          ? `${event.currentRegistrations} / ${event.capacity} spots filled`
          : `${event.currentRegistrations} going · no limit`}
      </div>

      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <Calendar className="w-5 h-5 text-muted shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-ink">Date & Time</div>
            <div className="text-sm text-body-text">
              {new Date(event.date).toLocaleString(undefined, { weekday: 'long', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <MapPin className="w-5 h-5 text-muted shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-ink">Location</div>
            <div className="text-sm text-body-text">{event.location || 'Location TBD'}</div>
          </div>
        </div>
      </div>

      <div>
        <div className="text-sm font-semibold text-ink mb-2">About this event</div>
        <p className="text-base text-body-text leading-relaxed whitespace-pre-wrap">
          {event.description || 'No details yet.'}
        </p>
      </div>

      <div>
        <div className="text-sm font-semibold text-ink mb-3 flex items-center gap-2">
          <MapPin className="w-4 h-4 text-muted" /> Event map
        </div>
        <div className="w-full h-48 bg-sunken rounded-xl overflow-hidden border border-stroke relative z-0">
          <iframe
            width="100%"
            height="100%"
            style={{ border: 0 }}
            loading="lazy"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
            title={`Map of ${event.location || event.town}`}
            src={`https://maps.google.com/maps?q=${encodeURIComponent(event.location || event.town)}&t=&z=13&ie=UTF8&iwloc=&output=embed`}
          ></iframe>
        </div>
      </div>

      {event.attendees && event.attendees.length > 0 && (
        <div>
          <div className="text-sm font-semibold text-ink mb-3 flex items-center gap-2">
            <Users className="w-4 h-4 text-muted" /> Attendees ({event.attendees.length})
          </div>
          <div className="flex overflow-x-auto pb-4 -mx-1 px-1 gap-3 no-scrollbar scroll-smooth snap-x">
            {event.attendees.map((name: string, index: number) => {
              const initials = name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase();
              return (
                <div key={index} className="flex items-center gap-2.5 px-3 py-2 bg-sunken text-body-text text-sm font-medium rounded-full border border-stroke shrink-0 snap-center">
                  <div className="w-6 h-6 rounded-full bg-brand-100 text-on-brand flex items-center justify-center text-[11px] font-bold">
                    {initials || '!'}
                  </div>
                  {name}
                </div>
              );
            })}
          </div>
        </div>
      )}
      <span className="hidden">{event.id}</span>
    </>
  );
}

function RegisterButton({ event, myName, registering, onRegister }: { event: any; myName: string; registering: boolean; onRegister: () => void }) {
  if (event.attendees?.includes(myName)) {
    return (
      <button disabled className="animate-pop-in w-full min-h-[48px] py-3 bg-success/10 text-success-text rounded-full text-sm font-extrabold flex items-center justify-center gap-2 cursor-default">
        <Calendar className="w-4 h-4" /> You're Going!
      </button>
    );
  }
  if (isEventFull(event)) {
    return (
      <button disabled className="w-full min-h-[48px] py-3 bg-sunken text-muted rounded-full text-sm font-semibold cursor-not-allowed">
        Event is Full
      </button>
    );
  }
  return (
    <button
      onClick={onRegister}
      disabled={registering}
      className="press w-full min-h-[48px] py-3 bg-brand-700 hover:bg-brand-600 text-white rounded-full text-sm font-bold shadow-brand disabled:opacity-60 flex items-center justify-center gap-2"
    >
      {registering ? 'Registering…' : 'Register for Event'}
    </button>
  );
}

/**
 * Organizer/admin delete control: two-step inline confirm (matches the admin
 * panel pattern), with its own busy/error state so the caller can just bubble
 * a rejected promise.
 */
function DeleteEventControl({ eventTitle, onDelete, compact = false }: {
  eventTitle: string;
  onDelete: () => Promise<void>;
  compact?: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setDeleting(true);
    setError(null);
    try {
      await onDelete();
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      setError(
        raw === 'unauthorized'
          ? 'Your session expired — sign in again.'
          : "Couldn't delete the event. It may already be gone — refresh and check."
      );
      setConfirming(false);
    } finally {
      setDeleting(false);
    }
  };

  if (error) {
    return (
      <div role="alert" className={`flex items-center gap-2 text-sm text-danger ${compact ? 'mt-2 justify-center' : 'mt-4'}`}>
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  if (confirming) {
    return (
      <div
        className={`flex items-center gap-2 ${compact ? 'mt-2' : 'mt-4'}`}
        role="group"
        aria-label="Confirm event deletion"
      >
        <span className="text-xs text-muted flex-1 min-w-0 truncate">Delete “{eventTitle}”?</span>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          disabled={deleting}
          className="press min-h-[44px] px-3 rounded-xl bg-sunken border border-stroke text-xs font-semibold text-body-text hover:text-ink disabled:opacity-50"
        >
          Keep
        </button>
        <button
          type="button"
          onClick={confirm}
          disabled={deleting}
          className="press min-h-[44px] px-3 rounded-xl bg-danger-fill hover:bg-danger text-white text-xs font-bold disabled:opacity-50 flex items-center gap-1.5"
        >
          {deleting
            ? <><Loader2 className="w-4 h-4 animate-spin" /> Deleting…</>
            : <><Trash2 className="w-4 h-4" /> Delete</>}
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      className={`press min-h-[44px] px-3 rounded-xl text-xs font-semibold text-danger hover:bg-danger/10 flex items-center gap-1.5 ${compact ? 'mt-2' : 'mt-4'}`}
    >
      <Trash2 className="w-4 h-4" /> Delete event
    </button>
  );
}

function EventDetail({ event, onRegister, registering, error, onDismissError, myName, canDelete, onDelete }: {
  event: any;
  onRegister: (id: string) => void;
  registering: boolean;
  error: string | null;
  onDismissError: () => void;
  myName: string;
  canDelete: boolean;
  onDelete: () => Promise<void>;
}) {
  return (
    <div className="p-6 h-full flex flex-col overflow-y-auto space-y-6">
      <div>
        <h2 className="text-xl font-bold text-ink mb-2">{event.title}</h2>
        <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 bg-brand-100 text-brand-text w-fit rounded-full tabular">
          {event.capacity > 0
            ? `${event.currentRegistrations} / ${event.capacity} spots filled`
            : `${event.currentRegistrations} going · no limit`}
        </div>
      </div>

      <EventDetailBody event={event} />

      {canDelete && (
        <DeleteEventControl eventTitle={event.title} onDelete={onDelete} />
      )}

      <div className="mt-auto pt-6">
        {error && (
          <div role="alert" className="flex items-center gap-2 text-sm text-danger mb-3">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="flex-1">{error}</span>
            <button onClick={onDismissError} className="min-h-[44px] px-2 text-xs font-semibold text-muted hover:text-ink">Dismiss</button>
          </div>
        )}
        <RegisterButton event={event} myName={myName} registering={registering} onRegister={() => onRegister(event.id)} />
      </div>
    </div>
  );
}
