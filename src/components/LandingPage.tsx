import { ArrowRight, ArrowUpRight, Asterisk, Star } from 'lucide-react';
import { ClubMark } from './ClubUI';
import { TOWNS } from '../lib/towns';
import './landing.css';

function SignupLink() {
  return (
    <a href="#signup" className="club-action press landing-signup">
      Sign up for GGI <ArrowRight aria-hidden="true" />
    </a>
  );
}

export default function LandingPage() {
  return (
    <main className="club-shell landing">
      <header className="landing-header">
        <ClubMark />
        <a href="#signin">Sign in <ArrowUpRight size={18} aria-hidden="true" /></a>
      </header>

      <section className="landing-hero">
        <div className="landing-photo">
          <img src="/club/pickup.webp" width="1056" height="792" alt="" fetchPriority="high" />
        </div>
        <div className="landing-copy">
          <h1 className="club-display">Their game.<br />Their rules.<br /><em>Their future.</em></h1>
          <svg className="landing-play" aria-hidden="true" viewBox="0 0 80 104" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M51 9l14 16M65 8L49 26M9 82l16 17M26 80L8 99" />
            <path strokeDasharray="6 8" d="M34 88C86 77 78 28 48 46C26 60 11 41 20 14" />
            <path d="M7 23L22 9L29 28" />
          </svg>
          <p>Kids organize the games. Teens coach. Everyone gets to play for the fun of it.</p>
          <SignupLink />
        </div>
      </section>

      <div className="landing-strip" aria-hidden="true">
        <Asterisk /> Youth sports for the youth <Asterisk />
      </div>

      <section className="landing-story">
        <p className="club-label">The club owners</p>
        <h2 className="club-display">What does GGI<br />stand for?</h2>
        <p><strong>Grant, Grace, and Isaiah Russell.</strong> They’re the kids who own and run GGI Youth Sports.</p>
        <p>Playing soccer shouldn’t mean expensive club fees, giving up every Saturday, or getting yelled at from the sidelines.</p>
        <p>A ball, a patch of grass, and a message to your friends. <strong>Who wants to play?</strong></p>
      </section>

      <section className="landing-rules">
        <div className="club-art">
          <img src="/club/team.webp" alt="" loading="lazy" />
          <h2 className="club-display">How we<br /><em>play.</em></h2>
        </div>
        <ol>
          <li>
            <h3 className="club-display">Kids set the schedule</h3>
            <p>Pick a field and a time, post a pickup game, and see who’s in.</p>
          </li>
          <li>
            <h3 className="club-display">Teens coach</h3>
            <p>Older players show younger kids a new move, give them a chance to try it, and cheer them on.</p>
          </li>
          <li>
            <h3 className="club-display">Players choose the drills</h3>
            <p>Work on your first touch with a friend or beat your juggling record in the backyard.</p>
          </li>
        </ol>
      </section>

      <footer className="landing-end">
        <div className="landing-stars" aria-hidden="true"><Star /><Star /><Star /></div>
        <h2 className="club-display">Who’s <em>in?</em></h2>
        <p>Choose your town when you sign up.</p>
        <ul>{TOWNS.map(town => <li key={town}>{town}</li>)}</ul>
        <SignupLink />
        <a className="landing-member" href="#signin">Already a member? <strong>Sign in</strong></a>
        <nav aria-label="Club information">
          <a href="/privacy.html">Privacy</a>
          <a href="/terms.html">Terms</a>
          <a href="/support.html">Support</a>
        </nav>
      </footer>
    </main>
  );
}
