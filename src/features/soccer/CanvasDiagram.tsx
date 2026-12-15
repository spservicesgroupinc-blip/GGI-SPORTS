import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { demos, type Kind } from './drillMotion';
import { createScene, width, height } from './drillScene';

export default function CanvasDiagram({ kind }: { kind: Kind }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const progress = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [slow, setSlow] = useState(false);
  const elapsed = useRef(demos[kind].still);
  const [visible, setVisible] = useState(true);
  const draw = useRef<ReturnType<typeof createScene> | null>(null);

  useEffect(() => {
    const node = canvas.current!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    node.width = Math.round(width*dpr);
    node.height = Math.round(height*dpr);
    draw.current = createScene(node,kind);
    elapsed.current = demos[kind].still;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(node);
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => setPlaying(!media.matches);
    media.addEventListener('change',motion);
    return () => {
      observer.disconnect();
      media.removeEventListener('change',motion);
      draw.current = null;
    };
  }, [kind]);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const paint = (now: number) => {
      if (!draw.current) return;
      const duration = demos[kind].duration;
      const active = playing && visible;
      if (active && now-last < 30) { frame = requestAnimationFrame(paint); return; }
      if (active) elapsed.current = (elapsed.current + Math.min(65,now-last)*(slow ? .0005 : .001)) % duration;
      last = now;
      const cue = draw.current(elapsed.current);
      if (label.current && label.current.textContent !== cue) label.current.textContent = cue;
      if (progress.current) progress.current.style.transform = 'scaleX(' + elapsed.current/duration + ')';
      if (active) frame = requestAnimationFrame(paint);
    };
    paint(last);
    return () => cancelAnimationFrame(frame);
  }, [kind,playing,slow,visible]);

  return (
    <div className="drill-demo">
      <canvas ref={canvas} role="img" aria-label={demos[kind].description} />
      <div className="fallback-timeline"><div ref={progress} /></div>
      <div className="demo-playback">
        <button type="button" aria-label={playing ? 'Pause demonstration' : 'Play demonstration'}
          onClick={() => setPlaying(v => !v)}>{playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}</button>
        <span ref={label} />
        <button type="button" aria-label="Half speed" aria-pressed={slow} onClick={() => setSlow(v => !v)}>
          {slow ? '0.5×' : '1×'}
        </button>
      </div>
    </div>
  );
}
