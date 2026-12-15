import { ChevronRight } from 'lucide-react';
import { ClubMark } from './ClubUI';
import '../features/rush/arcade.css';

const games = [
  { id: 'rush', title: 'Dribble Rush', image: '/club/sprint.webp', goal: 'Dodge cones and outrun defenders.' },
  { id: 'wars', title: 'Penalty Wars', image: '/penalty/cover.webp', goal: 'Take shots and defend your goal.' },
] as const;

export default function Arcade({ invites, open }: {
  invites: number;
  open: (game: 'rush' | 'wars') => void;
}) {
  return (
    <main className="ggi-arcade" data-tab-scroll="start">
      <header><h1 className="club-display">Games</h1><ClubMark/></header>
      {games.map(({ id, title, image, goal }) => {
        const [first, second] = title.split(' ');
        const description = id === 'wars' && invites
          ? invites + (invites === 1 ? ' new challenge' : ' new challenges') : goal;
        return (
          <button type="button" key={id} className={'arcade-' + id} aria-label={title}
            style={{ backgroundImage: 'url(' + image + ')' }}
            aria-description={description} onClick={() => open(id)}>
            <span className="club-display">{first} <em>{second}</em></span>
            <span className="game-caption">{description}<ChevronRight aria-hidden="true"/></span>
          </button>
        );
      })}
    </main>
  );
}
