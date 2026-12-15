import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, ZoomIn, ZoomOut } from 'lucide-react';
import { demos, poseAt, type Kind } from './drillMotion';

// Keep the offline drill usable if the video fails to load or decode.
const CanvasDiagram = lazy(() => import('./CanvasDiagram'));

export default function DrillDiagram({ kind }: { kind: Kind }) {
  return <Film key={kind} kind={kind} />;
}

function Film({ kind }: { kind: Kind }) {
  const { duration, description, still } = demos[kind];
  const video = useRef<HTMLVideoElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState(() => !navigator.onLine);
  const [playing, setPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [visible, setVisible] = useState(false);
  const [slow, setSlow] = useState(false);
  const [close, setClose] = useState(false);
  const [ready, setReady] = useState(false);
  const [preview, setPreview] = useState(true);
  const canZoom = kind === 'cuts' || kind === 'toeTaps' || kind === 'juggle';
  const src = '/training/film/' + kind;

  // Use media time as the only clock. A buffering connection or a change in
  // playback rate must never pull the caption ahead of the actual touch.
  const sync = useCallback(() => {
    const t = video.current?.currentTime ?? 0;
    if (!slider.current || !label.current) return;
    const cue = poseAt(kind, t).cue;
    if (label.current.textContent !== cue) label.current.textContent = cue;
    slider.current.value = String(t);
    slider.current.style.setProperty('--played', (100 * t / duration) + '%');
  }, [kind, duration]);

  useEffect(() => {
    const node = video.current;
    if (!node) return;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => setPlaying(!media.matches);
    let onScreen = false;
    const visibility = () => setVisible(onScreen && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      visibility();
    });
    observer.observe(node);
    document.addEventListener('visibilitychange', visibility);
    media.addEventListener('change', motion);
    return () => {
      node.pause();
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      media.removeEventListener('change', motion);
    };
  }, [failed]);

  useEffect(() => {
    const node = video.current;
    if (!node) return;
    if (!playing || !visible) {
      node.pause();
      return;
    }
    let cancelled = false;
    let frame = 0;
    let lastTime = -1;
    const tick = () => {
      // Skip unchanged or buffered frames, especially on 120 Hz screens.
      if (Math.abs(node.currentTime - lastTime) >= 1/30) {
        lastTime = node.currentTime;
        sync();
      }
      frame = requestAnimationFrame(tick);
    };
    let timeout = 0;
    const waiting = () => {
      clearTimeout(timeout);
      timeout = window.setTimeout(() => { if (!cancelled) setFailed(true); }, 8000);
    };
    const running = () => clearTimeout(timeout);
    node.addEventListener('waiting', waiting);
    node.addEventListener('playing', running);
    waiting();
    node.play().then(() => {
      running();
      if (!cancelled) tick();
    }).catch(error => {
      if (cancelled) return;
      if (error.name === 'NotSupportedError') setFailed(true);
      else setPlaying(false); // iOS Low Power Mode may require a user gesture.
    });
    return () => {
      cancelled = true;
      running();
      node.removeEventListener('waiting', waiting);
      node.removeEventListener('playing', running);
      cancelAnimationFrame(frame);
    };
  }, [playing, visible, sync, failed]);

  if (failed) {
    return <Suspense fallback={<img src={src + '.jpg'} alt={description} />}>
      <CanvasDiagram kind={kind} />
    </Suspense>;
  }
  const toggle = () => {
    if (!playing && preview && ready && video.current) video.current.currentTime = still;
    setPlaying(v => !v);
  };
  return (
    <div className="drill-demo">
      <div className={close ? 'demo-screen detail-view' : 'demo-screen'}>
        <video ref={video} muted playsInline loop preload="auto" disablePictureInPicture
          src={src + '.mp4'} aria-label={description}
          onClick={toggle} onError={() => setFailed(true)}
          onPlaying={() => setPreview(false)}
          onLoadedMetadata={event => {
            const node = event.currentTarget;
            node.playbackRate = slow ? .5 : 1;
            setReady(true);
          }}
          onSeeked={sync} onPause={sync} />
        {/* Seeking on load can clear the poster before WebKit paints a paused video. */}
        {preview && <img className="demo-still" src={src + '.jpg'} alt="" />}
        {canZoom && <button type="button" className="demo-zoom" aria-pressed={close}
          aria-label="Footwork close-up" onClick={() => setClose(v => !v)}>
          {close ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
        </button>}
      </div>
      <input type="range" className="demo-seek" min={0} max={duration} step={1/30}
        disabled={!ready} defaultValue={still} ref={slider} aria-label="Scrub demonstration"
        style={{ '--played': (100 * still / duration) + '%' } as React.CSSProperties}
        onChange={e => {
          const node = video.current;
          if (!node) return;
          setPlaying(false);
          setPreview(false);
          node.pause();
          node.currentTime = Math.min(Number(e.currentTarget.value),duration - 1/30);
          sync();
        }} />
      <div className="demo-playback">
        <button type="button" aria-label={playing ? 'Pause demonstration' : 'Play demonstration'}
          onClick={toggle}>{playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button>
        <span ref={label}>{poseAt(kind, still).cue}</span>
        <button type="button" aria-label="Half speed" aria-pressed={slow}
          onClick={() => {
            if (video.current) video.current.playbackRate = slow ? 1 : .5;
            setSlow(v => !v);
          }}>
          {slow ? '0.5×' : '1×'}
        </button>
      </div>
    </div>
  );
}
