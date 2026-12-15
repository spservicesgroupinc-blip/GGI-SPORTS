/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { Game } from './features/penalty/rules';
import type { Race } from './features/rush/run';
import Arcade from './components/Arcade';
import { Recovery, GameLoading } from './components/Recovery';
import { readIds, storage } from './lib/storage';
const DribbleRush = lazy(() => import('./features/rush/DribbleRush'));
const PenaltyWars = lazy(() => import('./features/penalty/PenaltyWars'));
import { Calendar, LayoutTemplate, Users, MapPin, LogOut, Settings, MessageSquare, ArrowLeft, ChevronDown, Search, RefreshCw, WifiOff, AlertCircle, Plus, Trash2, Loader2 } from 'lucide-react';
import { ClubMark, EventTicket, FooterMark } from './components/ClubUI';
import './club.css';
import Login from './components/Login';
import AdminPanel from './components/AdminPanel';
import CreateEventSheet from './components/CreateEventSheet';
import Chat from './components/Chat';
import { useOutbox, type DM, type TownMessage } from './components/useOutbox';
import Dashboard from './components/Dashboard';
import Profile from './components/Profile';
import DirectMessages from './components/DirectMessages';
import InstallPrompt from './components/InstallPrompt';
import SoccerTracker from './features/soccer/SoccerTracker';
import { fetchFromGas, gasAuth } from './services/gasService';
import { TOWNS } from './lib/towns';

import MobileDock, { destinations, type Destination } from './components/MobileDock';

type ViewMode = Destination | 'admin';


/** Capacity 0 means "no limit" — those events can never be full. */
const isEventFull = (event: { capacity: number; currentRegistrations: number }) =>
  event.capacity > 0 && event.currentRegistrations >= event.capacity;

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
  const [messages, setMessages] = useState<TownMessage[]>([]);
  const [directMessages, setDirectMessages] = useState<DM[]>([]);
  const inbox = useOutbox(activeTown, messages, directMessages);
  const [members, setMembers] = useState<any[]>([]);
  const [games,setGames]=useState<Game[]|null>([]);
  const [inMatch, setInMatch] = useState(false);
  const [peer,setPeer]=useState('');
  const revision=useRef(0);
  const [arcade,setArcade]=useState<'rush'|'wars'|'menu'>('menu');
  const [challenge,setChallenge]=useState<Race>();
  function openGame(game:'rush'|'wars'|'menu', id='', race?:Race) {
    setPeer(id);
    setChallenge(race);
    setArcade(game);
    setView('penalty');
  }
  const [isLoadingEvents, setIsLoadingEvents] = useState(false);
  const [selectedEventUrlId, setSelectedEventUrlId] = useState<string | null>(null);
  const [registeringEventId, setRegisteringEventId] = useState<string | null>(null);
  const [registerError, setRegisterError] = useState<{ eventId: string; message: string } | null>(null);

  // Event board search & filter
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'week' | 'going'>('all');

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
    return readIds('seenEventIds');
  });

  const [seenMessageIds, setSeenMessageIds] = useState<string[]>(() => {
    return readIds('seenMessageIds');
  });

  const [seenDirectMessageIds, setSeenDirectMessageIds] = useState<string[]>(() => {
    return readIds('seenDirectMessageIds');
  });

  const seenEvents = useMemo(() => new Set(seenEventIds), [seenEventIds]);
  const seenTown = useMemo(() => new Set(seenMessageIds), [seenMessageIds]);
  const seenDirect = useMemo(() => new Set(seenDirectMessageIds), [seenDirectMessageIds]);
  const toastedMessageIds = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);
  const [activeToast, setActiveToast] = useState<{ id: string, text: string, fromUser: string, fromUserId: string } | null>(null);

  useEffect(() => {
    storage.setItem('seenEventIds', JSON.stringify(seenEventIds));
  }, [seenEventIds]);

  useEffect(() => {
    storage.setItem('seenMessageIds', JSON.stringify(seenMessageIds));
  }, [seenMessageIds]);

  useEffect(() => {
    storage.setItem('seenDirectMessageIds', JSON.stringify(seenDirectMessageIds));
  }, [seenDirectMessageIds]);

  useEffect(() => {
    if (view === 'calendar' && events.length > 0) {
      setSeenEventIds(prev => {
        const seen = new Set(prev);
        const newIds = events.map(e => e.id).filter(id => !seen.has(id));
        return newIds.length > 0 ? [...prev, ...newIds] : prev;
      });
    }
  }, [view, events]);

  useEffect(() => {
    if (view === 'inbox' && inboxTab === 'chat' && messages.length > 0) {
      setSeenMessageIds(prev => {
        const seen = new Set(prev);
        const newIds = messages.map(m => m.id).filter(id => !seen.has(id));
        return newIds.length > 0 ? [...prev, ...newIds] : prev;
      });
    }
  }, [view, inboxTab, messages]);

  useEffect(() => {
    if (directMessages.length > 0) {
      const userId = gasAuth.getUserId();
      const unseenDMs = directMessages.filter(m => m.toUserId === userId && !seenDirect.has(m.id));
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
  }, [directMessages, seenDirect, members, view, inboxTab, dmThreadOpen]);

  const markDMsAsSeen = useCallback((fromUserId: string) => {
    setSeenDirectMessageIds(prev => {
        const userId = gasAuth.getUserId();
        const seen = new Set(prev);
        const newIds = directMessages
            .filter(m => m.toUserId === userId && m.fromUserId === fromUserId)
            .map(m => m.id)
            .filter(id => !seen.has(id));
        return newIds.length > 0 ? [...prev, ...newIds] : prev;
    });
  }, [directMessages]);

  useEffect(() => {
    const handleUnauthorized = () => {
      window.history.replaceState(null, '', '#signin');
      // Only a mid-session expiry deserves the "session expired" banner —
      // Profile's own sign-out/delete flows route to Login deliberately.
      if (authedRef.current) setSessionExpired(true);
      setMessages([]);
      setDirectMessages([]);
      setMembers([]);
      setActiveToast(null);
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

  const pollState = useRef({ controller: null as AbortController | null, queued: false });
  const stopPoll = useCallback(() => {
    const state = pollState.current;
    state.controller?.abort();
    state.controller = null;
    state.queued = false;
  }, []);
  const playing = useRef(inMatch);
  playing.current = inMatch;
  const loadData = async (opts?: { force?: boolean; messagesOnly?: boolean }) => {
    const town = activeTownRef.current;
    const token = gasAuth.getToken();
    if (!token || !town || playing.current || document.hidden) return;
    if (!navigator.onLine) {
      setIsLoadingEvents(false);
      setIsStale(true);
      return;
    }
    const state = pollState.current;
    if (state.controller) {
      // Never stack polls: a slow backend response would otherwise let the
      // refresh timer pile up requests on top of each other.
      // A forced refresh (after a write or a town switch) runs once when the
      // current request finishes instead of being silently dropped.
      if (opts?.force) state.queued = true;
      return;
    }
    const controller = new AbortController();
    state.controller = controller;
    const { signal } = controller;
    const avatarAtStart = gasAuth.getAvatarUrl();
    const before = revision.current;
    try {
      const data = await fetchFromGas('pollData', { town, messagesOnly: opts?.messagesOnly }, { signal });
      // Discard stale responses: switching towns while a poll is in flight
      // must not overwrite the new town's events/chat with the old town's.
      if (signal.aborted || town !== activeTownRef.current || token !== gasAuth.getToken()) return;
      if (data) {
        if (Array.isArray(data.events)) setEvents(data.events);
        setMessages(data.messages || []);
        setDirectMessages(data.directMessages || []);
        if (Array.isArray(data.members)) {
          if (revision.current===before) setGames(data.penaltyMatches??null);
          const self = data.members.find((member: { id: string }) => member.id === gasAuth.getUserId());
          if (self && typeof self.avatarUrl === 'string') {
            // A save completed while this poll was in flight. Keep the confirmed choice.
            const current = gasAuth.getAvatarUrl();
            if (current !== avatarAtStart) self.avatarUrl = current;
            else if (current !== self.avatarUrl) gasAuth.setAvatarUrl(self.avatarUrl);
          }
          setMembers(data.members);
        }
      }
      setIsStale(false);
      setLastUpdated(Date.now());
    } catch (err) {
      if (!signal.aborted && town === activeTownRef.current && token === gasAuth.getToken()) {
        console.error('Failed to poll data:', err);
        setIsStale(true);
      }
    } finally {
      if (state.controller === controller) {
        state.controller = null;
        if (!opts?.messagesOnly) setIsLoadingEvents(false);
        if (state.queued) {
          state.queued = false;
          void loadData();
        }
      }
    }
  };

  useEffect(() => {
    setGames([]);
    setEvents([]);
    setMessages([]);
    setDirectMessages([]);
    setMembers([]);
    setLastUpdated(null);
    setIsStale(false);
    setIsLoadingEvents(!!isAuthenticated && !!activeTown);
    return stopPoll;
  }, [isAuthenticated, activeTown, stopPoll]);

  const inInbox = view === 'inbox';
  useEffect(() => {
    if (!isAuthenticated || !activeTown || inMatch) {
      stopPoll();
      return;
    }
    let lastFull = Date.now();
    const refresh = (full: boolean) => {
      if (document.hidden || pollState.current.controller) return;
      const messagesOnly = !full && inInbox && Date.now() - lastFull < 15000;
      if (!messagesOnly) lastFull = Date.now();
      void loadData({ messagesOnly });
    };
    const resume = () => refresh(true);
    const visibility = () => document.hidden ? stopPoll() : resume();
    const offline = () => {
      stopPoll();
      setIsLoadingEvents(false);
      setIsStale(true);
    };
    resume();
    const interval = setInterval(() => refresh(false), inInbox ? 4000 : 15000);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('offline', offline);
    window.addEventListener('online', resume);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', resume);
    };
  }, [isAuthenticated, activeTown, inInbox, inMatch, stopPoll]);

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

  const unreadEventsCount = events.filter(e => !seenEvents.has(e.id)).length;
  const unreadMessagesCount = messages.filter(m => m.userId !== gasAuth.getUserId() && !seenTown.has(m.id)).length;
  const unreadDirectMessagesCount = directMessages.filter(m => m.toUserId === gasAuth.getUserId() && !seenDirect.has(m.id)).length;
  const unreadInboxCount = unreadMessagesCount + unreadDirectMessagesCount;

  const handleLoginSuccess = (role?: string, opts?: { initialView?: 'profile' | 'dashboard' }) => {
    window.history.replaceState(null, '', window.location.href.split('#')[0]);
    window.scrollTo(0, 0);
    setIsAuthenticated(true);
    setUserRole(role || gasAuth.getRole());
    setActiveTown(gasAuth.getActiveTown());
    setUserTowns(gasAuth.getTowns());
    setSessionExpired(false);
    setInboxTab('chat');
    setDateFilter('all');
    setSearchQuery('');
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
    setSearchQuery('');
    setDateFilter('all');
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
    // Start revocation while the session token is still available.
    void fetchFromGas('logout', {}, { silent: true });
    gasAuth.logout();
    window.history.replaceState(null, '', '#signin');
    setEvents([]);
    setMessages([]);
    setDirectMessages([]);
    setMembers([]);
    setActiveTown(null);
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

  const content = useRef<HTMLDivElement>(null);
  const badges: Partial<Record<Destination, number>> = {
    calendar: unreadEventsCount,
    penalty: games?.filter(game => game.status === 'received').length ?? 0,
    inbox: unreadInboxCount,
  };
  function navigate(tab: Destination, thread?: 'chat' | 'dms') {
    if (thread) {
      setInboxTab(thread);
      setView('inbox');
      return;
    }
    if (tab === 'penalty') return openGame('menu');
    if (tab === view) {
      const pane = content.current?.querySelector<HTMLElement>('[data-tab-scroll]');
      if (pane) pane.scrollTo({
        top: pane.dataset.tabScroll === 'end' ? pane.scrollHeight : 0,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
      return;
    }
    if (tab === 'inbox') {
      if (unreadDirectMessagesCount && !unreadMessagesCount) setInboxTab('dms');
      if (unreadMessagesCount && !unreadDirectMessagesCount) setInboxTab('chat');
    }
    setView(tab);
  }

  // Focused tasks hide the global bottom nav (ERG-04)
  const isFocusedTask = (view === 'penalty' && inMatch) || view === 'admin' || (view === 'inbox' && inboxTab === 'dms' && dmThreadOpen);

  // Filtered events for the board
  const filteredEvents = events
    .filter(e => {
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        if (!e.title?.toLowerCase().includes(q) && !e.location?.toLowerCase().includes(q)) return false;
      }
      if (dateFilter === 'going') return e.attendees?.includes(gasAuth.getFullName());
      if (dateFilter === 'week') {
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        const weekAhead = new Date(now);
        weekAhead.setDate(now.getDate() + 7);
        const d = new Date(e.date);
        return d >= now && d < weekAhead;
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

  const mobileTown = (
    <div className="club-town">
      <MapPin size={16} />{townSelect(true)}<ChevronDown size={15} />
    </div>
  );

  return (
    <div className="club-shell h-[100dvh] w-full text-body-text font-sans flex flex-col md:flex-row overflow-hidden">
      {/* Sidebar - Desktop */}
      <aside className="hidden md:flex w-64 bg-surface/80 backdrop-blur-md border-r border-stroke/60 flex-col shrink-0">
        <div className="p-6 flex items-center gap-3">
          <ClubMark />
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
          {destinations.map(({ view: v, label, icon: Icon }) => (
            <button key={v} onClick={() => navigate(v)} className={`press relative flex w-full items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-full transition-colors ${view === v ? 'bg-brand-100 text-brand-text font-semibold' : 'text-body-text hover:bg-sunken hover:text-ink'}`}>
              <Icon className={`w-5 h-5 ${view === v ? 'scale-110' : ''} transition-transform`} /> <span>{label}</span>
              {(badges[v] ?? 0) > 0 && <span className="absolute right-3 bg-info text-on-info text-xs font-bold px-1.5 py-0.5 rounded-full tabular">{badges[v]}</span>}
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
          <FooterMark />
        </div>
      </aside>

      {/* Main Content Area */}
      <div ref={content} className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {/* Global connection banner — covers every view (FND-03) */}
        {!inMatch && staleBanner}
        {townError && <p role="alert" className="md:hidden px-4 py-2 text-sm text-danger-text">{townError}</p>}
        {view === 'penalty' && arcade === 'menu' ? (
          <Arcade invites={badges.penalty ?? 0} open={openGame} />
        ) : view === 'penalty' ? (
          <Recovery key={arcade} back={() => openGame('menu')}>
            <Suspense fallback={<GameLoading name={arcade === 'rush' ? 'Dribble Rush' : 'Penalty Wars'} back={() => openGame('menu')}/>}>
              {arcade === 'rush' ? (
                <DribbleRush key={activeTown} focus={setInMatch} members={members} messages={directMessages}
                  challenge={challenge} send={inbox.actions.send} back={() => openGame('menu')}/>
              ) : (
                <PenaltyWars key={activeTown} onFocusChange={setInMatch} peer={peer} messages={directMessages} games={games} members={members}
                  update={data=>{revision.current++;setGames(data);}} back={() => openGame('menu')}/>
              )}
            </Suspense>
          </Recovery>
        ) : view === 'admin' ? (
          <AdminPanel
            onBack={() => { setView('calendar'); loadData({ force: true }); }}
          />
        ) : view === 'soccer' ? (
          <SoccerTracker />
        ) : view === 'inbox' ? (
          <main className="club-page inbox-page">
            {!dmThreadOpen && (
              <header className="inbox-header">
                <div className="club-art club-banner">
                  <img src="/club/team.webp" alt="" />
                  <p className="club-label">{activeTown}</p>
                  <h1 className="club-display">Inbox</h1>
                </div>
                <div className="club-tabs" role="group" aria-label="Inbox type">
                  <button aria-pressed={inboxTab === 'chat'} onClick={() => setInboxTab('chat')}>
                    <Users size={17} /> Town chat
                    {unreadMessagesCount > 0 && <b>{unreadMessagesCount}</b>}
                  </button>
                  <button aria-pressed={inboxTab === 'dms'} onClick={() => setInboxTab('dms')}>
                    <MessageSquare size={17} /> Direct
                    {unreadDirectMessagesCount > 0 && <b>{unreadDirectMessagesCount}</b>}
                  </button>
                </div>
              </header>
            )}
            {inboxTab === 'chat' ? (
              <Chat key={activeTown} members={members} messages={inbox.townMessages} isLoading={isLoadingEvents} actions={inbox.actions} />
            ) : (
              <DirectMessages
                onPlay={id=>openGame('wars',id)} onRace={race=>openGame('rush','',race)}
                key={activeTown}
                actions={inbox.actions}
                directMessages={inbox.directMessages}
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
            <Profile onBack={() => setView('dashboard')} onSignOut={handleLogout} onLeaveTown={handleLeaveTown}
              onAvatarChange={avatarUrl => {
                const id = gasAuth.getUserId();
                setMembers(prev => prev.map(m => m.id === id ? { ...m, avatarUrl } : m));
              }} />
          </main>
        ) : view === 'dashboard' ? (
          <main className="flex-1 flex flex-col h-full overflow-hidden">
            <Dashboard events={events} isLoading={isLoadingEvents} townPicker={mobileTown}
              onTrain={() => setView('soccer')} onProfile={() => setView('profile')}
              onChat={() => { setInboxTab('chat'); setView('inbox'); }}
              onViewEvents={id => {
                setDateFilter('all');
                setSearchQuery('');
                setSelectedEventUrlId(id ?? null);
                setView('calendar');
              }} />
          </main>
        ) : (
          <div className="flex-1 flex overflow-hidden">
            <main data-tab-scroll="start" className="flex-1 flex flex-col h-full bg-canvas overflow-y-auto">
              <header className="club-bar">
                <div className="md:hidden">{mobileTown}</div>
                <span className="hidden md:block font-bold text-ink">{activeTown}</span>
                <div className="flex items-center gap-2">
                  <button className="club-action press whitespace-nowrap" aria-label="Create event" onClick={e => {
                    createTriggerRef.current = e.currentTarget;
                    setIsCreateEventOpen(true);
                  }}>
                    <Plus size={17} /> New event
                  </button>
                  <button onClick={() => setView('admin')} aria-label="Admin panel" className="club-icon press">
                    <Settings size={20} />
                  </button>
                </div>
              </header>
              <div className="event-board px-4 max-w-5xl mx-auto w-full flex-1">
                <div className="club-art club-banner mb-4">
                  <img src="/club/stadium.webp" alt="" />
                  <p className="club-label">{new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', weekday: 'short' })}</p>
                  <h1 className="club-display">Events</h1>
                </div>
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
                  <div className="board-filters" role="group" aria-label="Filter events">
                    {(['all', 'week', 'going'] as const).map(f => (
                      <button
                        key={f}
                        onClick={() => setDateFilter(f)}
                        aria-pressed={dateFilter === f}
                        className="press"
                      >
                        {f === 'all' ? 'All events' : f === 'week' ? 'Next 7 days' : 'Going'}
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
                  <div className="text-center py-5 px-1 animate-fade-in">
                    <div className="w-20 h-20 mx-auto rounded-full bg-brand-100 flex items-center justify-center animate-float">
                      <Calendar className="w-9 h-9 text-brand-600" />
                    </div>
                    <h3 className="text-xl font-extrabold text-ink mt-6">
                      {events.length === 0 ? 'No events yet' : 'No matching events'}
                    </h3>
                    <p className="text-base text-body-text mt-2 max-w-sm mx-auto">
                      {events.length === 0
                        ? 'Schedule the first game or practice for your town.'
                        : 'Try another search or switch to All events.'}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
                      <button
                        onClick={() => loadData({ force: true })}
                        className="min-h-[44px] px-4 rounded-xl bg-sunken border border-stroke text-sm font-semibold text-body-text hover:text-ink active:scale-[0.98] transition-all flex items-center gap-2"
                      >
                        <RefreshCw className="w-4 h-4" /> Refresh
                      </button>
                      {events.length > 0 && (searchQuery || dateFilter !== 'all') && (
                        <button
                          onClick={() => { setSearchQuery(''); setDateFilter('all'); }}
                          className="min-h-[44px] px-4 rounded-xl bg-brand-100 text-brand-text text-sm font-semibold hover:bg-brand-300/40 active:scale-[0.98] transition-all"
                        >
                          Clear filters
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
                    {filteredEvents.map(evt => (
                      <EventTicket key={evt.id} event={evt} myName={gasAuth.getFullName()}
                        selected={selectedEventUrlId === evt.id} onOpen={setSelectedEventUrlId} />
                    ))}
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
              className="absolute inset-0 bg-black/50 backdrop-blur-[2px] animate-fade-in"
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
              <FooterMark />
            </div>
          </div>
        )}

        {/* Install suggestion — sits above the dock, only when not installed */}
        <InstallPrompt visible={view === 'dashboard' && !pendingJoinTown} />

        {/* Member event organizer sheet — any signed-in user */}
        <CreateEventSheet
          open={isCreateEventOpen}
          onClose={() => {
            setIsCreateEventOpen(false);
            createTriggerRef.current?.focus();
          }}
          onCreated={handleEventCreated}
        />

        {/* Reserve space for navigation and the mark outside the scrolling view. */}
        {!isFocusedTask && !(selectedEvent && view === 'calendar') && (
          <MobileDock current={view} navigate={navigate} openGame={openGame}
            badges={{ ...badges, chat: unreadMessagesCount, dms: unreadDirectMessagesCount }} />
        )}
        <div className="club-bottom md:hidden"><FooterMark /></div>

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
              <h2 className="club-display flex-1">Event details</h2>
            </header>

            <div className="event-info flex-1 overflow-y-auto p-4 space-y-5">
              <div className="club-art event-cover">
                <img src="/club/stadium.webp" alt="" />
                <p className="club-label">{selectedEvent.town || activeTown}</p>
                <h2 className="club-display">{selectedEvent.title}</h2>
              </div>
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
              <FooterMark />
            </div>
          </div>
        )}
      </div>

      {/* Action confirmation (create event, etc.) — announced to screen readers */}
      {statusNotice && view === 'calendar' && !selectedEvent && !isCreateEventOpen && !pendingJoinTown && (
        <div role="status" aria-live="polite" className="absolute top-safe pt-4 left-0 right-0 flex justify-center z-50 pointer-events-none px-4">
          <div className="bg-ink text-canvas text-sm font-semibold px-4 py-2.5 rounded-full shadow-float animate-drop-in max-w-[90%] text-center">
            {statusNotice}
          </div>
        </div>
      )}

      {/* Global Toast Notification */}
      {activeToast && view!=='penalty' && (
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
      className="club-action w-full press disabled:opacity-60"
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
