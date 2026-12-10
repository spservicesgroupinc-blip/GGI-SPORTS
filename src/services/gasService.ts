/// <reference types="vite/client" />
// Fallback pinned to the club's live Apps Script deployment so every build
// (including a Vercel build without the env var set) always points at the
// right backend. The /exec URL is public by design — auth is per-request in
// the payload token, never in this URL — so baking it is safe. The env var
// still takes precedence for local overrides.
const GAS_URL_FALLBACK = 'https://script.google.com/macros/s/AKfycbw9_jAh6S7QiEYgkUBMNRqb0yl5e4bm4B86dFvT4hIisyRxzpK3JlCFJtZB16Iv9Y-Ohw/exec';
export const GAS_URL = ((import.meta.env.NEXT_PUBLIC_GAS_WEB_APP_URL || import.meta.env.VITE_GAS_WEB_APP_URL) as string) || GAS_URL_FALLBACK;

const SESSION_KEY = 'ggi_session';

interface StoredSession {
  token: string;
  userId: string;
  fullName: string;
  towns: string[];
  activeTown: string | null;
  avatarUrl?: string;
}

export async function callGas(payload: any, retryCount = 0) {
  if (!GAS_URL || !GAS_URL.startsWith('https://script.google.com')) {
    throw new Error('Please provide a valid Google Apps Script Web App URL (must start with https://script.google.com)');
  }

  try {
    const response = await fetch(GAS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      // GAS web apps always answer /exec with a 302 to script.googleusercontent.com
      // before the real response — never let the fetch treat that as terminal.
      redirect: 'follow',
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`Server returned status: ${response.status}`);
    }

    const text = await response.text();

    // Check if the response is actually an HTML login page due to wrong GAS deployment permissions
    if (text.trim().toLowerCase().startsWith('<!doctype html>') || text.includes('<html')) {
      throw new Error('Google Apps Script returned an HTML page. Ensure it is deployed with "Execute as: Me" and "Who has access: Anyone".');
    }

    let result;
    try {
      result = JSON.parse(text);
    } catch (e) {
      throw new Error('Invalid JSON response from server.');
    }

    if (!result.success) {
      if (result.error === 'unauthorized') {
        gasAuth.logout();
        window.dispatchEvent(new Event('gas-unauthorized'));
      }
      throw new Error(result.error || 'Unknown error');
    }

    return result.data;
  } catch (error) {
    // The backend throws "LOCK_TIMEOUT: …" when another execution held the
    // script lock — retry with backoff instead of surfacing a scary error to a kid.
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.startsWith('LOCK_TIMEOUT') && retryCount < 2) {
      await new Promise(r => setTimeout(r, 500 * (retryCount + 1) + Math.floor(Math.random() * 300)));
      return callGas(payload, retryCount + 1);
    }
    console.error('GAS Request Failed:', error);
    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new Error('Could not reach the server (CORS error or network failure). Check the URL.');
    }
    throw error;
  }
}

// Session state, hydrated from localStorage so refreshes keep the user signed in.
let sessionToken: string | null = null;
let currentUserId: string | null = null;
let currentFullName: string | null = null;
let currentTowns: string[] = [];
let activeTown: string | null = null;
let currentAvatarUrl: string | null = null;

function persistSession() {
  if (!sessionToken) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }
  const session: StoredSession = {
    token: sessionToken,
    userId: currentUserId || '',
    fullName: currentFullName || 'Member',
    towns: currentTowns,
    activeTown: activeTown,
    avatarUrl: currentAvatarUrl || '',
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function hydrateSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return;
    const session: StoredSession = JSON.parse(raw);
    if (!session.token || !session.userId) return;
    sessionToken = session.token;
    currentUserId = session.userId;
    currentFullName = session.fullName;
    currentTowns = Array.isArray(session.towns) ? session.towns : [];
    activeTown = session.activeTown || (currentTowns.length > 0 ? currentTowns[0] : null);
    currentAvatarUrl = session.avatarUrl || null;
  } catch (e) {
    localStorage.removeItem(SESSION_KEY);
  }
}

hydrateSession();

export const gasAuth = {
  login: async (username: string, password: string) => {
    // The instruction specifies username is the full name, we map it to "email" for the payload
    const data = await callGas({ action: 'login', email: username, password });
    sessionToken = data.token;
    currentUserId = data.userId;
    currentFullName = data.fullName;
    currentTowns = data.towns || [];
    activeTown = currentTowns.length > 0 ? currentTowns[0] : null;
    currentAvatarUrl = data.avatarUrl || null;
    persistSession();
    return data;
  },
  register: async (username: string, password: string, town: string) => {
    const data = await callGas({ action: 'register', email: username, password, town });
    sessionToken = data.token;
    currentUserId = data.userId;
    currentFullName = data.fullName;
    currentTowns = data.towns || [];
    activeTown = currentTowns.length > 0 ? currentTowns[0] : null;
    currentAvatarUrl = data.avatarUrl || null;
    persistSession();
    return data;
  },
  logout: () => {
    sessionToken = null;
    currentUserId = null;
    currentFullName = null;
    currentTowns = [];
    activeTown = null;
    currentAvatarUrl = null;
    persistSession();
  },
  getToken: () => sessionToken,
  getUserId: () => currentUserId,
  getFullName: () => currentFullName || 'Member',
  getAvatarUrl: () => currentAvatarUrl || '',
  /** Keeps the in-memory + persisted avatar in sync after generation/reset. */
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
  setActiveTown: (town: string) => {
    activeTown = town;
    persistSession();
  },
  getActiveTown: () => activeTown,
  isAuthenticated: () => sessionToken !== null,
};

export async function fetchFromGas(action: string, payload: any = {}, opts: { silent?: boolean } = {}) {
  const token = gasAuth.getToken();
  if (!token) {
    if (opts.silent) return null;
    throw new Error('unauthorized');
  }

  try {
    return await callGas({
      action,
      token,
      town: activeTown,
      ...payload,
    });
  } catch (error) {
    if (opts.silent) return null; // caller owns the fallback (e.g. soccer tracker)
    throw error;
  }
}
