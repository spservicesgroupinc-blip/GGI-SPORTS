// Storage access itself can throw on phones with restricted browsing or
// exhausted quota. A failed preference write must not unmount the app.
export const storage = {
  getItem(key: string) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  setItem(key: string, value: string) {
    try { localStorage.setItem(key, value); return true; } catch { return false; }
  },
  removeItem(key: string) {
    try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
  },
};

export function readIds(key: string): string[] {
  try {
    const ids = JSON.parse(storage.getItem(key) ?? '[]');
    return Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : [];
  } catch { return []; }
}
