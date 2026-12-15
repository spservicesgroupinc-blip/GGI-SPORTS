import { useState, type FormEvent } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { TOWNS } from '../lib/towns';
import { callGas } from '../services/gasService';

export default function ParentInterest() {
  const [state, setState] = useState<'ready' | 'sending' | 'saved' | 'error'>('ready');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === 'sending') return;
    const form = new FormData(event.currentTarget);
    setState('sending');
    try {
      const result = await callGas({
        action: 'parentInterest',
        parentName: form.get('parentName'),
        email: form.get('email'),
        town: form.get('town'),
        website: form.get('website'),
      });
      setState(result?.saved === true ? 'saved' : 'error');
    } catch {
      setState('error');
    }
  }

  return (
    <section id="interest" className="landing-section parent-interest" tabIndex={-1} aria-labelledby="interest-title">
      <div>
        <p className="club-label">For parents &amp; guardians</p>
        <h2 id="interest-title" className="club-display">Keep me<br/>in the loop.</h2>
        <p>Have a kid who wants to play or a teen who wants to coach? Leave your email so GGI can follow up with festival dates, locations and signup details.</p>
        <p>No account needed. Festival registration is separate.</p>
      </div>
      {state === 'saved' ? (
        <div className="interest-confirm" role="status">
          <Check size={40} aria-hidden="true"/>
          <h3>You’re on the list!</h3>
          <p>GGI has your request. Watch your inbox for season details from the club.</p>
        </div>
      ) : (
        <form onSubmit={submit}>
          <fieldset disabled={state === 'sending'}>
            <label>Parent or guardian name
              <input name="parentName" autoComplete="name" required maxLength={80} pattern=".*\S.*" placeholder="Your name"/>
            </label>
            <label>Email address
              <input type="email" name="email" autoComplete="email" required maxLength={254} pattern=".+@.+[.].+" placeholder="you@example.com"/>
            </label>
            <label>Nearest town
              <select name="town" required defaultValue="">
                <option disabled value="">Choose a town</option>
                {TOWNS.map(town => <option key={town}>{town}</option>)}
                <option value="Other">Other / Unsure</option>
              </select>
            </label>
            <input hidden name="website" tabIndex={-1} autoComplete="off"/>
            <button type="submit" className="press">
              {state === 'sending' ? 'Saving your request…' : 'Send me season info'} <ArrowRight aria-hidden="true"/>
            </button>
          </fieldset>
          {state === 'error' && <p role="alert">We couldn’t confirm your request. Check your details and try again, or <a href="/support.html">contact GGI</a>.</p>}
          <small>By submitting, you’re asking GGI to email you about soccer. <a href="/privacy.html" target="_blank" rel="noopener">Privacy</a></small>
        </form>
      )}
    </section>
  );
}
