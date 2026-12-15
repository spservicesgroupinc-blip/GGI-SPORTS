import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { checkUpdate, reloadApp } from '../services/updates';

export default function UpdateButton() {
  const [state, setState] = useState<'idle'|'checking'|'ready'|'current'|'failed'>('idle');
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return null;
  async function check() {
    if (state === 'ready') return reloadApp();
    setState('checking');
    try { setState(await checkUpdate() ? 'ready' : 'current'); }
    catch { setState('failed'); }
  }
  return <div>
    <button className="club-link press" disabled={state === 'checking'} onClick={check}>
      <RefreshCw size={17}/>
      {state === 'checking' ? 'Checking…' : state === 'ready' ? 'Update and reload' : 'Check for updates'}
    </button>
    <p role="status" className="text-sm text-muted">
      {state === 'current' && 'You have the latest version.'}
      {state === 'failed' && 'Couldn’t check for updates. Try again when connected.'}
      {state === 'ready' && 'A new version is ready. Reloading clears unsent drafts.'}
    </p>
  </div>;
}
