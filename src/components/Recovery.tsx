import { Component, useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { reloadApp } from '../services/updates';

type Props = { children: ReactNode; back?: () => void };

// Keep the dock and session alive if a game module or renderer fails.
export class Recovery extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    const back = this.props.back;
    return <div className="app-recovery" role="alert">
      <strong>{back ? 'This game couldn’t open.' : 'This screen couldn’t open.'}</strong>
      <p>Check your connection and reload to get the latest app.</p>
      {back && <button onClick={back}><ArrowLeft size={18}/> Back to Arcade</button>}
      <button onClick={reloadApp}><RefreshCw size={18}/> Reload app</button>
    </div>;
  }
}

export function GameLoading({ name, back }: { name: string; back: () => void }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 7000);
    return () => clearTimeout(timer);
  }, []);
  return <div className="app-recovery" role="status">
    <strong>Loading {name}…</strong>
    {slow && <p>Taking a while? Check your connection or reload the app.</p>}
    <button onClick={back}><ArrowLeft size={18}/> Back to Arcade</button>
    {slow && <button onClick={reloadApp}>Reload app</button>}
  </div>;
}
