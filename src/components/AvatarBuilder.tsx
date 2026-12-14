import { useEffect, useRef, useState } from 'react';
import { Wand2, Loader2, Trash2, PawPrint, Camera, Check } from 'lucide-react';
import { fetchFromGas, gasAuth } from '../services/gasService';

// These IDs match PRESET_AVATARS in Code.gs and the bundled images in public/club.
const MASCOTS = ['tiger', 'panda', 'fox', 'koala', 'panther', 'bunny'].map(key => ({
  key, label: key[0].toUpperCase() + key.slice(1), url: '/club/' + key + '.webp',
}));

/* Avatar styles — the menu kids pick from. Keys must match AVATAR_STYLES in Code.gs. */
const STYLES: { key: string; label: string }[] = [
  { key: 'cartoon', label: 'Cartoon Star' },
  { key: 'superhero', label: 'Superhero' },
  { key: 'pixel', label: 'Pixel Player' },
  { key: 'sticker', label: 'Sticker' },
  { key: 'anime', label: 'Anime' },
  { key: 'card', label: 'Trading Card' },
];

const LOADING_LINES = [
  'Mixing the colors…',
  'Drawing your jersey…',
  'Adding sparkles…',
  'Fanning the hype…',
  'Polishing the pixels…',
  'Warming up the crowd…',
];

interface AvatarBuilderProps {
  currentUrl: string;
  onAvatarChange: (url: string) => void;
}

/** Square-crops + downsizes the picked photo to a ~512px JPEG data URL. */
async function processPhoto(file: File): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Couldn't read that file."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("That file doesn't look like a photo."));
    el.src = rawDataUrl;
  });

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error("Your browser can't process photos.");

  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - side) / 2;
  const sy = (img.naturalHeight - side) / 2;
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.85);
}

type Action = 'setPresetAvatar' | 'generateAvatar' | 'resetAvatar';

export default function AvatarBuilder({ currentUrl, onAvatarChange }: AvatarBuilderProps) {
  const savedMascot = MASCOTS.find(m => m.url === currentUrl);
  const [selfie, setSelfie] = useState(false);
  const [draftPreset, setDraftPreset] = useState<string | null>(null);
  const presetId = draftPreset ?? savedMascot?.key ?? MASCOTS[0].key;
  const [style, setStyle] = useState(STYLES[0].key);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<Action | 'processing' | null>(null);
  const [error, setError] = useState('');
  const [loadingLine, setLoadingLine] = useState(LOADING_LINES[0]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const generating = busy === 'generateAvatar';
  const selected = selfie ? style : presetId;
  const alreadySaved = savedMascot?.key === presetId;

  useEffect(() => {
    if (!generating) return;
    let i = 0;
    const timer = setInterval(() => {
      i = (i + 1) % LOADING_LINES.length;
      setLoadingLine(LOADING_LINES[i]);
    }, 2200);
    return () => clearInterval(timer);
  }, [generating]);

  const changeMode = (useSelfie: boolean) => {
    if (busy || selfie === useSelfie) return;
    setSelfie(useSelfie);
    setPhotoUrl(null);
    setError('');
  };

  const pickPhoto = async (file: File | undefined) => {
    if (!file || busy) return;
    setError('');
    setBusy('processing');
    try {
      setPhotoUrl(await processPhoto(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load that photo.");
    } finally {
      setBusy(null);
    }
  };

  const save = async (action: Action) => {
    if (busy || (action === 'generateAvatar' && (!selfie || !photoUrl))) return;
    const token = gasAuth.getToken();
    setBusy(action);
    setError('');
    try {
      const payload = action === 'setPresetAvatar' ? { presetId }
        : action === 'generateAvatar' ? { image: photoUrl, mimeType: 'image/jpeg', style }
        : {};
      const result = await fetchFromGas(action, payload);
      if (token !== gasAuth.getToken()) return;
      const url = action === 'resetAvatar' ? '' : result?.url;
      if (action !== 'resetAvatar' && (!url || typeof url !== 'string')) {
        throw new Error("Couldn't save your avatar. Please try again.");
      }
      gasAuth.setAvatarUrl(url);
      onAvatarChange(url);
      setDraftPreset(null);
      setPhotoUrl(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Couldn't update your avatar.";
      if (message === 'Unknown action: setPresetAvatar') {
        setError('The club server needs an update before it can save mascots. Your avatar is unchanged.');
      } else if (action === 'generateAvatar' && message.startsWith('LOCK_TIMEOUT')) {
        setError("We couldn't confirm the save. Check your profile before generating another avatar.");
      } else {
        setError(message);
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="avatar-studio">
      <h2 className="club-display">Avatar Studio</h2>
      <div role="group" aria-label="Avatar type" className="club-tabs mt-3">
        <button type="button" disabled={!!busy} aria-pressed={!selfie} onClick={() => changeMode(false)}>
          <PawPrint size={17} /> Ready-made
        </button>
        <button type="button" disabled={!!busy} aria-pressed={selfie} onClick={() => changeMode(true)}>
          <Camera size={17} /> Selfie
        </button>
      </div>
      <p className="text-sm text-body-text mt-3">
        {selfie ? 'Optional. Pick a style for your selfie. The club pays for each AI avatar.'
          : 'Pick a free mascot. No photo needed.'}
      </p>
      {generating ? (
        <div role="status" className="mt-5 flex flex-col items-center text-center py-6 animate-pop-in">
          <Wand2 className="w-10 h-10 text-brand-600 animate-float" />
          <p className="text-base font-bold text-ink mt-5">{loadingLine}</p>
          <p className="text-sm text-body-text mt-1 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Making your avatar…
          </p>
        </div>
      ) : (
        <div className="avatar-options" role="group" aria-label={selfie ? 'Selfie styles' : 'Team mascots'}>
          {(selfie ? STYLES : MASCOTS).map(({ key, label }) => (
            <button type="button" key={key} disabled={!!busy}
              onClick={() => {
                setError('');
                if (selfie) setStyle(key);
                else setDraftPreset(key);
              }}
              aria-pressed={selected === key} className="press">
              <img src={'/club/' + key + '.webp'} alt="" width="256" height="256" />
              {selected === key && <Check size={18} strokeWidth={3} />}
              {label}
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert" className="mt-4 px-4 py-3 bg-danger/10 rounded-2xl text-sm text-danger-text">{error}</p>}
      {!selfie ? (
        <div className="mt-4">
          {currentUrl && !savedMascot && (
            <p className="text-sm text-body-text mb-2">Saving a mascot will remove your custom avatar.</p>
          )}
          <button type="button" className="press club-action w-full" disabled={!!busy || alreadySaved}
            onClick={() => save('setPresetAvatar')}>
            {busy === 'setPresetAvatar' ? <><Loader2 size={18} className="animate-spin" /> Saving…</>
              : alreadySaved ? <><Check size={18} /> Avatar saved</> : 'Save avatar'}
          </button>
        </div>
      ) : !generating && (
        <div className="mt-4">
          {photoUrl ? (
            <>
              <div className="flex items-center gap-4">
                <img src={photoUrl} alt="Your chosen photo" className="w-16 h-16 rounded-2xl object-cover" />
                <button type="button" disabled={!!busy} onClick={() => { setPhotoUrl(null); setError(''); }}
                  className="press text-sm font-bold text-body-text min-h-[44px]">
                  Choose a different photo
                </button>
              </div>
              <p className="text-sm text-body-text my-3">Generating sends your photo to OpenRouter and replaces your avatar.</p>
              <button type="button" disabled={!!busy} onClick={() => save('generateAvatar')} className="press club-action w-full">
                <Wand2 size={18} /> Generate from selfie
              </button>
            </>
          ) : (
            <>
              <button type="button" disabled={!!busy} onClick={() => fileInputRef.current?.click()} className="press club-action w-full">
                {busy === 'processing' ? <><Loader2 size={18} className="animate-spin" /> Preparing photo…</>
                  : <><Camera size={18} /> Take or pick a selfie</>}
              </button>
              <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden
                onChange={e => { pickPhoto(e.target.files?.[0]); e.target.value = ''; }}
                aria-label="Choose a photo for your avatar" />
            </>
          )}
        </div>
      )}
      {!generating && (
        <div className="mt-2 flex items-center gap-3">
          <p className="text-xs text-muted leading-relaxed flex-1" role="status">
            {currentUrl ? 'Your avatar is visible to club members.' : 'Club members will see your avatar.'}
          </p>
          {currentUrl && (
            <button type="button" onClick={() => save('resetAvatar')} disabled={!!busy}
              className="press min-h-[44px] px-2 text-danger-text text-sm font-bold flex items-center gap-2">
              {busy === 'resetAvatar' ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
              Remove
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export { STYLES as AVATAR_STYLES };
