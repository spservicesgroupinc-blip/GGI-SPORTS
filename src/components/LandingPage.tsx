import { useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Asterisk, Calendar, CalendarX2, Check, ChevronDown, Flag, MapPin, Menu, Music2, Trophy, Utensils, X } from 'lucide-react';
import { ClubMark, FooterMark } from './ClubUI';
import { TOWNS } from '../lib/towns';
import ParentInterest from './ParentInterest';
import './landing.css';

const stages = [
  ['Saturday 01', 'Kickoff festival', 'Pick a team name with your teen coach and dive into a tournament of 30-minute games. Grab lunch at the food trucks. Before you head home, pick one skill to work on together.', 'training/pitch'],
  ['In between', 'Kids call the game', 'Teen coaches lead optional practices. Kids can round up friends, mark goals with backpacks and try that new move in a pickup game. A ball and a little space are enough.', 'club/sprint'],
  ['Saturday 02', 'Championship festival', 'Bring that move back to the field for another tournament. Play quick matches, cheer on friends between games and finish with finals, music and prizes for players and young leaders.', 'club/celebrate'],
] as const;

const questions = [
  ['Do we have to commit to weekly practices?', 'No. Plan for two full Saturdays with breaks for food, rest and activities between games. Practices and pickup games between festivals are optional.'],
  ['What do teen coaches do? What about adults?', 'Teens plan warmups, teach skills and rotate players. Adults supervise, handle logistics and help coaches work through tough calls. Families can cheer and let the teens do the coaching.'],
  ['Can I help without playing?', 'Yes. Ask your club organizer about announcing matches, running the scoreboard, choosing music or helping with equipment.'],
  ['Where do I find dates, ages and fees?', 'Ask for season info below and the club can email you details. Already a member? Open Events for your town to see published festival details.'],
  ['How do I reserve a spot?', 'Use Player signup to create a club account. Once a festival is listed, open it in Events and register there. Requesting season info alone doesn’t reserve a spot.'],
];

function jump(id: string) {
  const section = document.getElementById(id);
  section?.focus({ preventScroll: true });
  section?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

function LandingHeader() {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const links = [
    ['why', 'Why GGI'], ['season', 'The season'], ['leaders', 'Youth leaders'],
    ['app', 'The app'], ['families', 'Family FAQ'], ['interest', 'Get season info'],
  ];
  return (
    <header className="landing-header" onKeyDown={event => {
      if (expanded && event.key === 'Escape') {
        setExpanded(false);
        toggle.current?.focus();
      }
    }}>
      <ClubMark />
      <a href="#signin" onClick={()=>setExpanded(false)}>Sign in <ArrowUpRight size={18} aria-hidden="true" /></a>
      <button ref={toggle} className="landing-toggle" aria-label="Explore the season" aria-controls="landing-nav"
        aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
        {expanded ? <X/> : <Menu/>}
      </button>
      <nav id="landing-nav" aria-label="Explore the season">
        {links.map(([id, label]) => (
          <button key={id} onClick={()=>{
            setExpanded(false);
            requestAnimationFrame(() => jump(id));
          }}>{label}</button>
        ))}
      </nav>
    </header>
  );
}

function FamilyWeekends() {
  return (
    <section className="landing-section family-weekends" id="why" tabIndex={-1}>
      <div>
        <p className="club-label">Why GGI</p>
        <h2 className="club-display"><span>6–8</span> Saturdays back.</h2>
        <p>You love watching your third grader play. You’d also love a Saturday when nobody asks, “What time do we have to leave?”</p>
        <p>An hour-long game can take up the whole morning, week after week. With GGI, circle two tournament days. Take a trip, sleep in or spend a Saturday doing absolutely nothing.</p>
      </div>
      <dl className="saturday-count">
        <div>
          <dt>Weekly league example</dt>
          <dd>8–10 Saturdays</dd>
          <dd aria-hidden="true">
            {Array.from({length: 10}, (_, i) => <CalendarX2 key={i} className={i >= 8 ? 'extra-day' : undefined}/>)}
          </dd>
        </div>
        <div>
          <dt>GGI festivals</dt>
          <dd>2 Saturdays</dd>
          <dd aria-hidden="true">
            <Trophy/><Trophy/>
            {Array.from({length: 8}, (_, i) => <Calendar key={i} className="open-day"/>)}
          </dd>
        </div>
      </dl>
    </section>
  );
}

export default function LandingPage({ onTown }: { onTown: (town:string) => void }) {
  const [town,setTown] = useState('');
  const signup = <a href="#signup" className="club-action press landing-signup" onClick={()=>onTown(town)}>
    Sign up for GGI <ArrowRight aria-hidden="true" />
  </a>;
  return (
    <main className="club-shell landing">
      <LandingHeader />

      <section className="landing-hero">
        <img className="landing-photo" src="/club/pickup.webp" width="900" height="675" alt="Two young players racing for the ball on a sunny field" fetchPriority="high" />
        <div className="landing-copy">
          <p className="club-label">Youth-led soccer</p>
          <h1 className="club-display">Two Saturdays.<br/><em>One season.</em></h1>
          <p>Trade 8–10 Saturdays of league games for two all-day soccer festivals. Kids learn to play. Teens learn to lead. Families get their weekends back.</p>
          <div className="landing-actions">
            <button className="club-action press landing-signup" onClick={()=>jump('interest')}>Get season info <ChevronDown size={21}/></button>
            <button onClick={()=>jump('join')}>Player signup <ArrowRight size={17}/></button>
          </div>
        </div>
      </section>

      <ul className="landing-strip">
        <li><Flag/>30-minute games</li><li><Utensils/>Food trucks</li><li><Music2/>Music</li><li><Trophy/>Prizes</li>
      </ul>

      <FamilyWeekends />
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
          <h2 className="club-display">A kid learns a move.<br/><em>A teen learns to lead.</em></h2>
          <p>Picture a third grader trying to turn away from a defender. The first explanation doesn’t click. So their teen coach slows down, asks what feels tricky and walks through the move beside them.</p>
          <p>That’s how teens learn to lead here. They plan practices, draw a quiet teammate into the game and figure out what to say after a tough loss. Adults supervise and give them room to make decisions.</p>
          <button onClick={()=>jump('interest')}>Get season info <ArrowRight size={19}/></button>
        </div>
      </section>

      <section id="app" className="landing-section landing-app" tabIndex={-1}>
        <div>
          <p className="club-label">The GGI app</p>
          <h2 className="club-display">From phone to field.</h2>
          <p>We built the GGI app so kids can learn a move at home, find friends to play with and try it out on the field.</p>
          <ul>
            <li><strong>Learn a move.</strong> Pick a drill, watch the footwork at half speed and start a practice timer.</li>
            <li><strong>Beat your best.</strong> Log a session, build a weekly streak or see how many juggles you can string together.</li>
            <li><strong>Get a game going.</strong> Talk through pickup plans in town chat. Check Events with your family to see when and where to play.</li>
          </ul>
          <button className="club-action press" onClick={()=>jump('join')}>Player signup <ArrowRight size={19}/></button>
        </div>
        <figure>
          <div className="app-phones">
            <img src="/club/app-home.webp" alt="GGI home screen with an example pickup game and links to training and town chat" width="390" height="844" loading="lazy"/>
            <img src="/club/app-training.webp" alt="Soccer training guide with a drill library and a Start session button" width="390" height="844" loading="lazy"/>
          </div>
          <figcaption>GGI app preview · Sample schedule</figcaption>
        </figure>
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
