import { useEffect, useRef, useState } from 'react';
import { Wand2, Loader2, RefreshCw, Trash2, Sparkles, Camera, Check } from 'lucide-react';
import { fetchFromGas, gasAuth } from '../services/gasService';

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

export default function AvatarBuilder({ onAvatarChange }: AvatarBuilderProps) {
  const currentUrl = gasAuth.getAvatarUrl();

  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [style, setStyle] = useState<string>('cartoon');
  const [isGenerating, setIsGenerating] = useState(false);
  const [loadingLine, setLoadingLine] = useState(LOADING_LINES[0]);
  const [error, setError] = useState<string | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Playful rotating loading copy while the model works
  useEffect(() => {
    if (!isGenerating) return;
    let i = 0;
    const t = setInterval(() => {
      i = (i + 1) % LOADING_LINES.length;
      setLoadingLine(LOADING_LINES[i]);
    }, 2200);
    return () => clearInterval(t);
  }, [isGenerating]);

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      setPhotoUrl(await processPhoto(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load that photo.");
    }
  };

  const generate = async () => {
    if (!photoUrl || isGenerating) return;
    setIsGenerating(true);
    setError(null);
    try {
      const res = await fetchFromGas('generateAvatar', { image: photoUrl, mimeType: 'image/jpeg', style });
      const url = (res as any)?.url;
      if (!url) throw new Error('The avatar service returned nothing. Try again.');
      gasAuth.setAvatarUrl(url);
      onAvatarChange(url);
      setPhotoUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Avatar generation failed.';
      setError(
        raw === 'unauthorized'
          ? 'Session expired — sign in again.'
          : raw
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const remove = async () => {
    if (isRemoving) return;
    setIsRemoving(true);
    setError(null);
    try {
      await fetchFromGas('resetAvatar');
      gasAuth.setAvatarUrl('');
      onAvatarChange('');
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove the avatar.");
    } finally {
      setIsRemoving(false);
    }
  };

  return (
    <section className="avatar-studio">
      <h2 className="club-display">Avatar Studio</h2>
      <p className="text-sm text-body-text mt-2">Pick a style and turn your selfie into a club avatar.</p>
      {!isGenerating && (
        <div className="avatar-options" role="group" aria-label="Avatar style examples">
          {STYLES.map(s => (
            <button type="button" key={s.key} onClick={() => setStyle(s.key)}
              aria-pressed={style === s.key} className="press">
              <img src={'/club/' + s.key + '.webp'} alt="" loading="lazy" />
              {style === s.key && <Check size={18} strokeWidth={3} />}
              {s.label}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div role="alert" className="mt-4 px-4 py-3 bg-danger/10 rounded-2xl text-sm text-danger-text flex items-start gap-2">
          <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="flex-1">{error}</span>
        </div>
      )}

      {isGenerating ? (
        /* Loading state — playful, layout-stable */
        <div className="mt-5 flex flex-col items-center text-center py-6 animate-pop-in">
          <div className="w-24 h-24 rounded-3xl bg-surface shadow-float flex items-center justify-center relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-tr from-brand-300/40 via-transparent to-brand-100 animate-pulse" />
            <Wand2 className="w-10 h-10 text-brand-600 animate-float relative" />
          </div>
          <p className="text-base font-bold text-ink mt-5">{loadingLine}</p>
          <p className="text-sm text-body-text mt-1 flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Usually takes ~15 seconds
          </p>
        </div>
      ) : photoUrl ? (
        /* Step 2: picked photo + style picker */
        <div className="mt-5 animate-rise-in">
          <div className="flex items-center gap-4">
            <img
              src={photoUrl}
              alt="Your chosen photo"
              className="w-20 h-20 rounded-3xl object-cover shadow-soft shrink-0"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-ink">{STYLES.find(s => s.key === style)?.label}</p>
              <button
                onClick={() => setPhotoUrl(null)}
                className="press mt-1.5 text-sm font-semibold text-muted hover:text-ink min-h-[44px]"
              >
                Choose a different photo
              </button>
            </div>
          </div>

          <button
            onClick={generate}
            className="press mt-5 w-full min-h-[48px] bg-brand-700 hover:bg-brand-600 text-white rounded-full text-base font-bold shadow-brand flex items-center justify-center gap-2"
          >
            <Wand2 className="w-5 h-5" /> Make my avatar
          </button>
        </div>
      ) : (
        /* Step 1: pick a photo (or remix current avatar) */
        <div className="mt-5 animate-rise-in">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="press club-action w-full"
          >
            {currentUrl ? <RefreshCw size={18} /> : <Camera size={18} />}
            {currentUrl ? 'Choose a new selfie' : 'Take or pick a selfie'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => pickPhoto(e.target.files?.[0])}
            className="sr-only"
            aria-label="Choose a photo for your avatar"
          />

          {currentUrl && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <div className="flex-1 flex items-center gap-3 min-w-0">
                <img
                  src={currentUrl}
                  alt="Your current avatar"
                  className="w-12 h-12 rounded-full object-cover shadow-soft shrink-0 bg-surface"
                  referrerPolicy="no-referrer"
                />
                <span className="text-sm font-semibold text-success-text flex items-center gap-1.5 min-w-0">
                  <Check className="w-4 h-4 shrink-0" /> Avatar live
                </span>
              </div>
              <button
                onClick={remove}
                disabled={isRemoving}
                className="press min-h-[44px] px-4 rounded-full bg-surface border border-danger/30 text-danger text-sm font-bold flex items-center gap-2 disabled:opacity-50 shrink-0"
              >
                {isRemoving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                Remove
              </button>
            </div>
          )}

          {!currentUrl && (
            <p className="text-xs text-muted mt-3 px-1 leading-relaxed">
              Use a clear photo of yourself. Your avatar will be visible to other club members.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export { STYLES as AVATAR_STYLES };
