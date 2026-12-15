import { useState } from 'react';
import { ArrowRight, ArrowUpRight, Asterisk, Check, ChevronDown, Flag, MapPin, Music2, Trophy, Utensils } from 'lucide-react';
import { ClubMark, FooterMark } from './ClubUI';
import { TOWNS } from '../lib/towns';
import ParentInterest from './ParentInterest';
import './landing.css';

const stages = [
  ['Saturday 01', 'Kickoff festival', 'Meet your teen coach, pick a team name and get straight into 30-minute games. Between matches, try a skills challenge or grab lunch with your team.', 'training/pitch'],
  ['In between', 'Play your way', 'Try a new move in the backyard. Invite friends to a pickup game. Teen coaches can organize optional practices, and families can keep their weekends open.', 'club/sprint'],
  ['Saturday 02', 'Championship festival', 'Bring your new skills back for tournament games, finals and prizes. Celebrate the teammate who set up the goal, the player who scored it and the coach who helped them grow.', 'club/celebrate'],
] as const;

const questions = [
  ['How much time does a season take?', 'Plan for two full Saturdays. Each festival mixes 30-minute games with rest, food and activities. Practices and pickup games between festivals are optional.'],
  ['Who coaches and supervises?', 'Teen coaches lead warmups, teach skills and make team decisions. Adults handle supervision and logistics. Families help kids get there and cheer them on.'],
  ['Can I help without playing?', 'Yes. Ask your club organizer about announcing matches, running the scoreboard, choosing music or helping with equipment.'],
  ['Where do I find dates, ages and fees?', 'Join GGI and open Events for your town. Check each festival listing for its location, schedule, age groups and any fees before you register.'],
  ['Does signing up reserve a spot?', 'Signing up creates a club account. Once a festival is listed, open it in Events and register there to reserve your spot.'],
];

function jump(id: string) {
  const section = document.getElementById(id);
  section?.focus({ preventScroll: true });
  section?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

export default function LandingPage({ onTown }: { onTown: (town:string) => void }) {
  const [town,setTown] = useState('');
  const signup = <a href="#signup" className="club-action press landing-signup" onClick={()=>onTown(town)}>
    Sign up for GGI <ArrowRight aria-hidden="true" />
  </a>;
  return (
    <main className="club-shell landing">
      <header className="landing-header">
        <ClubMark />
        <nav aria-label="Explore the season">
          <button onClick={()=>jump('season')}>The season</button>
          <button onClick={()=>jump('leaders')}>Youth leaders</button>
          <button onClick={()=>jump('families')}>Family FAQ</button>
        </nav>
        <a href="#signin">Sign in <ArrowUpRight size={18} aria-hidden="true" /></a>
      </header>

      <section className="landing-hero">
        <img className="landing-photo" src="/club/pickup.webp" width="900" height="675" alt="Two young players racing for the ball on a sunny field" fetchPriority="high" />
        <div className="landing-copy">
          <p className="club-label">Youth-led soccer</p>
          <h1 className="club-display">Two Saturdays.<br/><em>One season.</em></h1>
          <p>Kids play. Teens coach. Families get their weekends back. Join us for two all-day soccer festivals packed with 30-minute games.</p>
          <div className="landing-actions">
            <button className="club-action press landing-signup" onClick={()=>jump('interest')}>Get season info <ChevronDown size={21}/></button>
            <button onClick={()=>jump('join')}>Player signup <ArrowRight size={17}/></button>
          </div>
        </div>
      </section>

      <ul className="landing-strip">
        <li><Flag/>30-minute games</li><li><Utensils/>Food trucks</li><li><Music2/>Music</li><li><Trophy/>Prizes</li>
      </ul>

      <section id="season" className="landing-section" tabIndex={-1}>
        <p className="club-label">The season</p>
        <h2 className="club-display">From kickoff to the cup.</h2>
        <ol className="season-stages">
          {stages.map(([when,title,copy,image])=><li key={when}>
            <div><img src={'/'+image+'.webp'} alt="" loading="lazy"/><b>{when}</b></div>
            <h3 className="club-display">{title}</h3><p>{copy}</p>
          </li>)}
        </ol>
      </section>

      <section className="landing-leaders" id="leaders" tabIndex={-1}>
        <img src="/club/team.webp" loading="lazy" alt="Teammates put their hands together in a huddle"/>
        <div>
          <p className="club-label">Youth leadership</p>
          <h2 className="club-display">Today’s player.<br/><em>Tomorrow’s coach.</em></h2>
          <p>A younger player learns a turn. A captain leads the warmup. A teen coach notices who hasn’t had a touch and changes the lineup.</p>
          <p>Kids can also announce games, run the scoreboard and help put on the festival. Adults supervise and give them room to lead.</p>
          <button onClick={()=>jump('join')}>Find your town <ArrowRight size={19}/></button>
        </div>
      </section>

      <section id="families" className="landing-section landing-faq" tabIndex={-1}>
        <div><p className="club-label">Family FAQ</p><h2 className="club-display">Before you <br/>lace up.</h2></div>
        <div>{questions.map(([q,a])=><details key={q}>
          <summary>{q}<ChevronDown size={21}/></summary><p>{a}</p>
        </details>)}</div>
      </section>

      <ParentInterest />
      <footer className="landing-end" id="join" tabIndex={-1}>
        <Asterisk className="landing-star" aria-hidden="true"/>
        <h2 className="club-display">Who’s <em>in?</em></h2>
        <p>Choose your town to get started. After signup, open Events to register for a festival.</p>
        <div className="landing-towns" role="group" aria-label="Choose your town">
          {TOWNS.map(t=><button type="button" key={t} aria-pressed={town===t} onClick={()=>setTown(t)}>
            {town===t?<Check size={17}/>:<MapPin size={17}/>}{t}
          </button>)}
        </div>
        {signup}
        <a className="landing-member" href="#signin">Already a member? <strong>Sign in</strong></a>
        <nav aria-label="Club information">
          <a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="/support.html">Support</a>
        </nav>
        <p className="landing-dedication">Dedicated to Grant, Grace, and Isaiah.</p>
        <FooterMark />
      </footer>
    </main>
  );
}
