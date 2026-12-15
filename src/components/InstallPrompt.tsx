import { storage } from '../lib/storage';
import { useEffect, useState } from 'react';
import { Share, Plus, X } from 'lucide-react';

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'ggi_install_dismissed';

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Install experience (PWA step 6):
 * - Android/desktop Chrome: uses the captured beforeinstallprompt for a real native install.
 * - iOS Safari: shows the "Share → Add to Home Screen" hint (no install prompt API exists).
 * Hidden in standalone mode (already installed) or after dismissal.
 */
export default function InstallPrompt({ visible }: { visible: boolean }) {
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(() => storage.getItem(DISMISS_KEY) === '1');

  useEffect(() => {
    if (dismissed || isStandalone()) return;

    const onBip = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BIPEvent);
    };

    const ua = window.navigator.userAgent;
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && 'ontouchend' in document);
    const isSafariLike = /Safari/.test(ua) && !/Chrome|Edg|Fxi|CriOS/.test(ua);
    if (isIOS && isSafariLike && !isStandalone()) {
      setShowIosHint(true);
    }

    const installed = () => { setDeferred(null); setDismissed(true); };
    window.addEventListener('appinstalled', installed);
    window.addEventListener('beforeinstallprompt', onBip);
    return () => {
      window.removeEventListener('appinstalled', installed);
      window.removeEventListener('beforeinstallprompt', onBip);
    };
  }, [dismissed]);

  const dismiss = () => {
    storage.setItem(DISMISS_KEY, '1');
    setDismissed(true);
  };

  const install = async () => {
    if (!deferred) return;
    setDeferred(null);
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === 'accepted') dismiss();
    } catch { /* this one-use prompt expired, wait for the next event */ }
  };

  if (!visible || dismissed || isStandalone()) return null;
  if (!deferred && !showIosHint) return null;

  return (
    <div
      role="region"
      aria-label="Install app"
      className="md:hidden fixed left-3 right-3 bottom-[calc(env(safe-area-inset-bottom)+116px)] z-40 animate-rise-in"
    >
      <div className="mx-auto max-w-md bg-surface/95 backdrop-blur-md border border-stroke/60 rounded-2xl shadow-float pl-3 pr-2 py-2 flex items-center gap-2">
        <img src="/icons/icon-192.png" alt="" width="40" height="40" className="rounded-[10px] max-[365px]:hidden shrink-0" />
        {deferred ? (
          <>
            <p className="flex-1 min-w-0 text-sm font-semibold text-ink leading-tight">
              Add GGI Sports to your home screen
            </p>
            <button
              onClick={install}
              className="press min-h-[44px] px-4 rounded-full bg-brand-700 text-white text-sm font-bold shrink-0"
            >
              Install
            </button>
          </>
        ) : (
          <p className="flex-1 min-w-0 text-sm text-ink leading-tight flex items-center gap-1.5">
            Tap <Share className="w-4 h-4 inline text-brand-600 shrink-0" /> then{' '}
            <span className="inline-flex items-center gap-0.5 font-semibold">
              <Plus className="w-3.5 h-3.5 text-brand-600" /> Add to Home Screen
            </span>
          </p>
        )}
        <button
          onClick={dismiss}
          aria-label="Dismiss install suggestion"
          className="p-2.5 min-h-[44px] min-w-[44px] -mr-1 flex items-center justify-center text-muted hover:text-ink rounded-full shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
