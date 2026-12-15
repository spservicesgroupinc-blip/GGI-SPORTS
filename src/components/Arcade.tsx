import { ClubMark } from './ClubUI';
import '../features/rush/arcade.css';

// This route is part of the app shell. Neither game, WebGL, nor the network
// needs to start for a tap on the controller to show both choices.
export default function Arcade({ invites, open }: {
  invites: number;
  open: (game: 'rush' | 'wars') => void;
}) {
  return <main className="ggi-arcade" data-tab-scroll="start">
    <h1><ClubMark/> Arcade</h1>
    <button type="button" className="arcade-rush" onClick={() => open('rush')}>
      <img src="/club/sprint.webp" decoding="async" alt=""/>
      <span>Dribble<br/><em>Rush</em></span><b>Daily run →</b>
    </button>
    <button type="button" className="arcade-wars" onClick={() => open('wars')}>
      <img src="/penalty/cover.webp" decoding="async" alt=""/>
      <span>Penalty<br/><em>Wars</em></span><b>{invites ? invites+' waiting' : 'Shootout'} →</b>
    </button>
  </main>;
}
