/// <reference types="vite/client" />
import { storage } from '../lib/storage';

import { validAccount, validateResponse } from './responses';

// Fallback pinned to the club's live Apps Script deployment so every build
// (including a Vercel build without the env var set) always points at the
// right backend. The /exec URL is public by design — auth is per-request in
// the payload token, never in this URL — so baking it is safe. The env var
// still takes precedence for local overrides.
const GAS_URL_FALLBACK = 'https://script.google.com/macros/s/AKfycbzHOkVtTos4EdyPgXoNhlKOHw93BrLKfaZq8WWzicdPwf7U3r6Q1HombLWobcqsWbbS/exec';
export const GAS_URL = import.meta.env.NEXT_PUBLIC_GAS_WEB_APP_URL?.trim() || GAS_URL_FALLBACK;

const SESSION_KEY = 'ggi_session';

/** The transport only talks to Apps Script — except in dev, where a localhost
 *  mock can stand in for the backend when the real deployment is unavailable.
 *  Hostname equality (not a prefix check) so script.google.com.evil.com fails. */
const isAllowedGasUrl = (url: string) => {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' && parsed.hostname === 'script.google.com') return true;
    if (
      import.meta.env.DEV &&
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) return true;
    return false;
  } catch {
    return false;
  }
};

interface StoredSession {
  token: string;
  userId: string;
  fullName: string;
  role?: string;
  towns: string[];
  activeTown: string | null;
  avatarUrl?: string;
}

export async function callGas(payload: any, retryCount = 0, signal?: AbortSignal) {
  if (!GAS_URL || !isAllowedGasUrl(GAS_URL)) {
    throw new Error('Please provide a valid Google Apps Script Web App URL (must start with https://script.google.com)');
  }

  if (!navigator.onLine) throw new Error('You’re offline. Reconnect and try again.');
  // Apps Script can occasionally hang on a lock wait; never leave a spinner
  // running forever. 45s is above the backend's worst-case lock wait + retry.
  const controller = new AbortController();
  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  const timeoutId = setTimeout(cancel, payload.action === 'pollData' ? 15000 : 45000);

  try {
    const response = await fetch(GAS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      // GAS web apps always answer /exec with a 302 to script.googleusercontent.com
      // before the real response — never let the fetch treat that as terminal.
      redirect: 'follow',
      signal: controller.signal,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`Server returned status: ${response.status}`);
    }

    const text = await response.text();

    // A GAS deployment with the wrong permissions answers with an HTML login
    // page. Only inspect the START of the body — a chat message containing
    // "<html" inside valid JSON must not be misread as an HTML response.
    if (text.trim().startsWith('<')) {
      throw new Error('The club server is unavailable. Please try again later.');
    }

    let result;
    try {
      result = JSON.parse(text);
    } catch (e) {
      throw new Error('Invalid JSON response from server.');
    }

    if (!result || typeof result.success !== 'boolean') throw new Error('Incomplete server response. Try again.');
    if (!result.success) {
      if (result.error === 'unauthorized' && payload.token && payload.token === gasAuth.getToken()) {
        gasAuth.logout();
        window.dispatchEvent(new Event('gas-unauthorized'));
      }
      throw new Error(result.error || 'Unknown error');
    }

    validateResponse(payload.action, result.data, payload.messagesOnly === true);
    return result.data;
  } catch (error) {
    if (signal?.aborted) throw error;
    // The backend throws "LOCK_TIMEOUT: …" when another execution held the
    // script lock — retry with backoff instead of surfacing a scary error to a kid.
    const msg = error instanceof Error ? error.message : String(error);
    // Generation may already have been billed before the sheet lock failed.
    if (payload.action !== 'generateAvatar' && msg.startsWith('LOCK_TIMEOUT') && retryCount < 2) {
      await new Promise(r => setTimeout(r, 500 * (retryCount + 1) + Math.floor(Math.random() * 300)));
      return callGas(payload, retryCount + 1, signal);
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('The club server took too long to respond. Check your connection and try again.');
    }
    console.error('GAS Request Failed:', error);
    if (error instanceof TypeError) {
      throw new Error('Couldn’t reach the club. Check your connection and try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', cancel);
  }
}

// Session state, hydrated from localStorage so refreshes keep the user signed in.
let sessionToken: string | null = null;
let currentUserId: string | null = null;
let currentFullName: string | null = null;
let currentRole: string = 'user';
let currentTowns: string[] = [];
let activeTown: string | null = null;
let currentAvatarUrl: string | null = null;

function persistSession() {
  if (!sessionToken) {
    storage.removeItem(SESSION_KEY);
    return;
  }
  const session: StoredSession = {
    token: sessionToken,
    userId: currentUserId || '',
    fullName: currentFullName || 'Member',
    role: currentRole,
    towns: currentTowns,
    activeTown: activeTown,
    avatarUrl: currentAvatarUrl || '',
  };
  storage.setItem(SESSION_KEY, JSON.stringify(session));
}

function hydrateSession() {
  try {
    const raw = storage.getItem(SESSION_KEY);
    if (!raw) return;
    const session: StoredSession = JSON.parse(raw);
    if (!validAccount(session)) return;
    sessionToken = session.token;
    currentUserId = session.userId;
    currentFullName = session.fullName;
    // Every member is an admin — the role system was removed.
    currentRole = 'admin';
    currentTowns = Array.isArray(session.towns) ? session.towns : [];
    activeTown = session.activeTown || (currentTowns.length > 0 ? currentTowns[0] : null);
    currentAvatarUrl = session.avatarUrl || null;
  } catch (e) {
    storage.removeItem(SESSION_KEY);
  }
}

hydrateSession();

/** Applies a login/register response to in-memory + persisted session state. */
function startSession(data: any) {
  sessionToken = data.token;
  currentUserId = data.userId;
  currentFullName = data.fullName;
  // Every member is an admin — the role system was removed.
  currentRole = 'admin';
  currentTowns = data.towns || [];
  activeTown = currentTowns.length > 0 ? currentTowns[0] : null;
  currentAvatarUrl = data.avatarUrl || null;
  persistSession();
  return data;
}

export const gasAuth = {
  login: async (username: string, password: string) => {
    // The instruction specifies username is the full name, we map it to "email" for the payload
    const data = await callGas({ action: 'login', email: username, password });
    return startSession(data);
  },
  register: async (username: string, password: string, town: string) => {
    const data = await callGas({ action: 'register', email: username, password, town });
    return startSession(data);
  },
  logout: () => {
    sessionToken = null;
    currentUserId = null;
    currentFullName = null;
    currentRole = 'user';
    currentTowns = [];
    activeTown = null;
    currentAvatarUrl = null;
    persistSession();
  },
  getToken: () => sessionToken,
  getUserId: () => currentUserId,
  getRole: () => currentRole,
  getFullName: () => currentFullName || 'Member',
  getAvatarUrl: () => currentAvatarUrl || '',
  /** Keep the in-memory and persisted profile pictures in sync. */
  setAvatarUrl: (url: string) => {
    currentAvatarUrl = url || null;
    persistSession();
  },
  /** Keeps the in-memory + persisted identity in sync after a profile rename. */
  setFullName: (name: string) => {
    currentFullName = name;
    persistSession();
  },
  getTowns: () => currentTowns,
  /** Keeps the persisted membership list in sync when the user joins a town. */
  setTowns: (towns: string[]) => {
    currentTowns = Array.isArray(towns) ? towns : [];
    persistSession();
  },
  setActiveTown: (town: string) => {
    activeTown = town;
    if (town && !currentTowns.includes(town)) currentTowns = [...currentTowns, town];
    persistSession();
  },
  getActiveTown: () => activeTown,
  isAuthenticated: () => sessionToken !== null,
};

export async function fetchFromGas(action: string, payload: any = {}, opts: { silent?: boolean; signal?: AbortSignal } = {}) {
  const token = gasAuth.getToken();
  if (!token) {
    if (opts.silent) return null;
    throw new Error('unauthorized');
  }

  try {
    // Identity fields are applied last so a payload can never spoof the
    // session token or action; town stays caller-overridable (pollData
    // passes an explicit one) and otherwise falls back to the active town.
    const body = { town: activeTown, ...payload };
    const result = await callGas({ ...body, action, token }, 0, opts.signal);
    if (action !== 'logout' && token !== gasAuth.getToken()) throw new Error('Session changed.');
    return result;
  } catch (error) {
    if (opts.silent) return null; // caller owns the fallback (e.g. soccer tracker)
    throw error;
  }
}
