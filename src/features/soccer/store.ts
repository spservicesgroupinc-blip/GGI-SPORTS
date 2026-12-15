/**
 * Soccer tracker store — local-first persistence with optional GAS/Sheets sync.
 *
 * - Logs are keyed by LOCAL `YYYY-MM-DD` (never UTC) to avoid midnight rollover bugs.
 * - Writes hit namespaced localStorage instantly (works offline / outside with a ball).
 * - A debounced background sync pushes the blob to the Apps Script backend
 *   (`getSoccerData` / `saveSoccerData` in Code.gs). Uploads wait for a successful
 *   read so a slow or offline launch cannot overwrite existing training history.
 * - Merging is additive only (union of days/habits, max/min records) so neither
 *   source can erase data.
 */

import { storage } from '../../lib/storage';
import type { HabitId } from './data';
import { fetchFromGas, gasAuth } from '../../services/gasService';

export interface SoccerRecords {
  /** Juggling PB — consecutive touches (higher is better). */
  jugglePb: number;
  /** Fastest 50 wall passes in seconds (lower is better; null until set). */
  wallPb: number | null;
}

export interface SoccerData {
  logs: Record<string, HabitId[]>;
  records: SoccerRecords;
}

const KEY_PREFIX = 'ggi_soccer_v1_';
const SYNC_DELAY_MS = 1500;

export const emptyData = (): SoccerData => ({
  logs: {},
  records: { jugglePb: 0, wallPb: null },
});

/* ---------------- date helpers (local time, no UTC surprises) ---------------- */

const pad2 = (n: number) => String(n).padStart(2, '0');

export const dateKey = (d: Date): string =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export const todayKey = (): string => dateKey(new Date());

export const parseKey = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (d: Date, n: number): Date => {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  out.setDate(out.getDate() + n);
  return out;
};

/** Monday 00:00 of the week containing `d`. */
export const startOfWeek = (d: Date): Date => {
  const day = d.getDay(); // 0 = Sun
  const back = day === 0 ? 6 : day - 1;
  return addDays(d, -back);
};

/** The 7 local date keys (Mon → Sun) of the week containing `d`. */
export const weekKeys = (d: Date): string[] => {
  const monday = startOfWeek(d);
  return Array.from({ length: 7 }, (_, i) => dateKey(addDays(monday, i)));
};

export const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/* ---------------- persistence ---------------- */

const storageKey = (): string => `${KEY_PREFIX}${gasAuth.getUserId() || 'guest'}`;

export const loadLocal = (): SoccerData => {
  try {
    const raw = storage.getItem(storageKey());
    if (!raw) return emptyData();
    const parsed = JSON.parse(raw) as SoccerData;
    if (!validLog(parsed)) return emptyData();
    return {
      logs: parsed.logs ?? {},
      records: {
        jugglePb: Number(parsed.records?.jugglePb) || 0,
        wallPb: typeof parsed.records?.wallPb === 'number' ? parsed.records.wallPb : null,
      },
    };
  } catch {
    return emptyData();
  }
};

export const saveLocal = (data: SoccerData): boolean => {
  return storage.setItem(storageKey(), JSON.stringify(data));
};

/** Additive merge — used when the backend returns a (possibly older) blob. */
export const mergeData = (local: SoccerData, remote: SoccerData): SoccerData => {
  const logs: Record<string, HabitId[]> = { ...local.logs };
  for (const [day, habits] of Object.entries(remote.logs || {})) {
    const set = new Set([...(logs[day] || []), ...habits]);
    logs[day] = Array.from(set);
  }
  // Wall PB: lower is better. A side that hasn't set one yet adopts the
  // other; when both are set, the faster (smaller) time wins.
  let wallPb: number | null;
  if (local.records.wallPb === null) {
    wallPb = remote.records?.wallPb ?? null;
  } else if (remote.records?.wallPb == null) {
    wallPb = local.records.wallPb;
  } else {
    wallPb = Math.min(local.records.wallPb, remote.records.wallPb);
  }
  return {
    logs,
    records: {
      jugglePb: Math.max(local.records.jugglePb, remote.records?.jugglePb || 0),
      wallPb,
    },
  };
};

function validLog(value: SoccerData) {
  return !!value?.logs && typeof value.logs === 'object' && !Array.isArray(value.logs) &&
    Object.values(value.logs).every(row => Array.isArray(row) && row.every(id => typeof id === 'string'));
}

export async function fetchTraining(signal: AbortSignal): Promise<SoccerData> {
  const remote = await fetchFromGas('getSoccerData', {}, {signal});
  if (!validLog(remote) || !Number.isFinite(remote.records?.jugglePb) ||
      (remote.records.wallPb !== null && !Number.isFinite(remote.records.wallPb))) {
    throw new Error('Invalid training data');
  }
  return remote;
}

// Serialize writes so a slow connection cannot save an earlier edit last.
let syncTimer: ReturnType<typeof setTimeout> | undefined;
let writing = Promise.resolve();
export function scheduleSync(data: SoccerData, report: (saved:boolean) => void) {
  const owner = gasAuth.getToken();
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    writing = writing.then(async () => {
      if (!owner || owner !== gasAuth.getToken()) return;
      const response = await fetchFromGas('saveSoccerData', { blob: data }, { silent: true });
      if (owner === gasAuth.getToken()) report(response?.saved === true);
    });
  }, SYNC_DELAY_MS);
}

/* ---------------- streak / stats math ---------------- */

/** Distinct logged days in a week, given that week's 7 date keys. */
const countStamped = (keys: string[], logs: Record<string, HabitId[]>): number =>
  keys.filter(k => (logs[k]?.length || 0) > 0).length;

/** Whether a specific week (any date inside it) reached the 4-of-7 goal. */
export const isWeekComplete = (anyDay: Date, logs: Record<string, HabitId[]>): boolean =>
  countStamped(weekKeys(anyDay), logs) >= 4;

/** Consecutive completed weeks ending at the current (or previous) week. */
export const currentWeeklyStreak = (logs: Record<string, HabitId[]>): number => {
  let streak = 0;
  let cursor = startOfWeek(new Date());
  // The in-progress week counts once it already has 4 stamped days.
  if (!isWeekComplete(cursor, logs)) cursor = addDays(cursor, -7);
  while (isWeekComplete(cursor, logs)) {
    streak += 1;
    cursor = addDays(cursor, -7);
  }
  return streak;
};

/** Total number of weeks (anywhere in history) that hit 4-of-7. */
export const completedWeeksTotal = (logs: Record<string, HabitId[]>): number => {
  const allDays = Object.keys(logs).filter(k => (logs[k]?.length || 0) > 0);
  if (allDays.length === 0) return 0;
  const first = startOfWeek(parseKey(allDays.reduce((a, b) => (a < b ? a : b))));
  const last = startOfWeek(new Date());
  let count = 0;
  for (let w = first; w <= last; w = addDays(w, 7)) {
    if (isWeekComplete(w, logs)) count += 1;
  }
  return count;
};

/** Longest run of consecutive completed weeks in history. */
export const longestWeeklyStreak = (logs: Record<string, HabitId[]>): number => {
  const allDays = Object.keys(logs).filter(k => (logs[k]?.length || 0) > 0);
  if (allDays.length === 0) return 0;
  const first = startOfWeek(parseKey(allDays.reduce((a, b) => (a < b ? a : b))));
  const last = startOfWeek(new Date());
  let best = 0;
  let run = 0;
  for (let w = first; w <= last; w = addDays(w, 7)) {
    if (isWeekComplete(w, logs)) {
      run += 1;
      best = Math.max(best, run);
    } else {
      run = 0;
    }
  }
  return best;
};

export const totalHabitLogs = (logs: Record<string, HabitId[]>): number =>
  Object.values(logs).reduce((sum, habits) => sum + habits.length, 0);

export const countHabit = (logs: Record<string, HabitId[]>, habit: HabitId): number =>
  Object.values(logs).reduce((sum, habits) => sum + (habits.includes(habit) ? 1 : 0), 0);
