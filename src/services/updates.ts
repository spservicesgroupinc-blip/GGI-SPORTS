// A waiting worker keeps the current release's chunks available until the
// last window closes. Only an explicit reload may interrupt the current tab.
let registration: ServiceWorkerRegistration | undefined;
export function registerUpdates() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const register = async () => {
    try {
      registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
    } catch {
      // First load offline or service workers disabled. Retry on reconnect.
    }
  };
  let checked = Date.now();
  const check = () => {
    if (document.hidden || !navigator.onLine) return;
    if (!registration) { void register(); return; }
    if (Date.now() - checked < 30 * 60 * 1000) return;
    checked = Date.now();
    void registration.update().catch(() => {});
  };
  void register();
  document.addEventListener('visibilitychange', check);
  window.addEventListener('online', check);
}

export function reloadApp() {
  const waiting = registration?.waiting;
  if (!waiting) { location.reload(); return; }
  const reload = () => location.reload();
  navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
  waiting.postMessage({ type: 'SKIP_WAITING' });
  setTimeout(reload, 3500);
}

// A manual check also waits for the new shell to finish precaching.
export async function checkUpdate(): Promise<boolean> {
  const reg = registration;
  if (!reg) throw new Error('Update service unavailable');
  if (reg.waiting) return true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = async () => {
    await reg.update();
    const worker = reg.installing;
    if (worker) {
      await new Promise<void>((resolve, reject) => {
        const changed = () => {
          if (worker.state === 'installing') return;
          worker.removeEventListener('statechange', changed);
          if (worker.state === 'redundant') reject(new Error('Update failed'));
          else resolve();
        };
        worker.addEventListener('statechange', changed);
        changed();
      });
    }
    return !!reg.waiting;
  };
  try {
    return await Promise.race([check(), new Promise<never>((_,reject) => {
      timer = setTimeout(() => reject(new Error('Update check timed out')), 15000);
    })]);
  } finally { clearTimeout(timer); }
}
