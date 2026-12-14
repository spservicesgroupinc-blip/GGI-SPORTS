import { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff, LockKeyhole, Star, UserRound } from 'lucide-react';
import { ClubLogo } from './ClubUI';

type Poster = 'sprint' | 'team' | 'stadium' | 'jersey' | 'celebrate';

export function AccountPoster({ image }: { image: Poster }) {
  return (
    <header className="club-art login-cover" data-image={image}>
      <img key={image} src={'/club/' + image + '.webp'} alt="" fetchPriority="high" />
      <h1 aria-label="GGI Youth Sports">
        <span className="login-stars" aria-hidden="true">
          <Star /><Star /><Star />
        </span>
        <ClubLogo />
        <span className="login-ribbon">Youth Sports</span>
      </h1>
    </header>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { id: string; label: string };

export function NameField({ id, label, ...input }: FieldProps) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="login-input">
        <UserRound aria-hidden="true" size={20} />
        <input id={id} type="text" autoCapitalize="words" spellCheck={false} required {...input} />
      </div>
    </div>
  );
}

export function PasswordField({ id, label, autoComplete, ...input }: FieldProps) {
  const [visible, setVisible] = useState(false);
  const [help, setHelp] = useState(false);
  return (
    <div>
      <div className="club-row">
        <label htmlFor={id}>{label}</label>
        {autoComplete === 'current-password' && (
          <button type="button" className="login-help" aria-expanded={help} aria-controls="password-help"
            onClick={() => setHelp(!help)}>Forgot password?</button>
        )}
      </div>
      <div className="login-input">
        <LockKeyhole aria-hidden="true" size={20} />
        <input id={id} type={visible ? 'text' : 'password'} autoComplete={autoComplete}
          autoCapitalize="none" spellCheck={false} required {...input} />
        <button type="button" aria-label={visible ? 'Hide password' : 'Show password'}
          onClick={() => setVisible(!visible)}>
          {visible ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </div>
      {autoComplete === 'current-password' && (
        <p id="password-help" hidden={!help} className="login-hint">
          Ask a club administrator for help getting back into your account. You’ll need the full name you used to sign up.
        </p>
      )}
    </div>
  );
}
