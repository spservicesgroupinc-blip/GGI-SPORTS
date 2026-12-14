/**
 * Coaching-board diagrams for drill cards — and they move. Each diagram
 * acts its drill out on a loop: balls ride paths, feet alternate, targets
 * flash. Every animated element is drawn at its static position, so with
 * reduced motion (or without offset-path support) the board renders as the
 * still version. Colors come from CSS variables; teaching strokes use
 * `currentColor` (the container sets text-body-text).
 * A drill's `mediaUrl` (GIF/MP4) replaces these when provided.
 */

import type { CSSProperties } from 'react';

interface DiagramProps {
  kind: string;
}

const INK = 'currentColor';
/** Tactic-board dotted run path (round dots). */
const DOTTED = '0.1 8';
/** Return / second-touch path. */
const DASHED = '6 6';

/** Dashed boundary suggesting the training grid. */
function Frame() {
  return (
    <g stroke="var(--color-stroke)" strokeWidth="1.25" fill="none">
      <rect x="8" y="8" width="224" height="134" rx="4" opacity=".45" />
      <path d="M24 8H12Q8 8 8 12V24 M216 8H228Q232 8 232 12V24 M8 126V138Q8 142 12 142H24 M216 142H228Q232 142 232 138V126" strokeWidth="2.5" />
      <path d="M8 46H24V104H8 M232 46H216V104H232" opacity=".32" />
    </g>
  );
}

/** Attacking player: orange disc with a jersey dot. */
function Player({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r="10" fill="var(--color-brand-600)" />
      <circle cx={x} cy={y} r="3.2" fill="var(--color-surface)" />
    </g>
  );
}

/** Ball: white disc, ink outline, pentagon mark. */
function Ball({ x = 0, y = 0 }: { x?: number; y?: number }) {
  return (
    <g>
      <g transform={`translate(${x} ${y})`}>
        <circle r="8.5" cy="1" fill="black" opacity=".4" />
        <circle r="8" fill="white" stroke="var(--color-ink)" strokeWidth="1.2" />
        <path d="M0-3.6L3.4-1 2 3H-2L-3.4-1Z M-2-7.1L0-5.6 2-7.1Z M6-4L5.7-1 7.5.1Z M-6-4L-5.7-1-7.5.1Z M6 4L3 4.5 3 7Z M-6 4L-3 4.5-3 7Z"
          fill="var(--color-ink)" />
        <path d="M0-3V-7 M3-1L7-2 M-3-1L-7-2 M2 3L4 6 M-2 3L-4 6" stroke="var(--color-ink)" strokeWidth=".7" />
      </g>
    </g>
  );
}

/** Training cone (green when it marks a target to hit). */
function Cone({
  x, y, target = false, className, style,
}: { x: number; y: number; target?: boolean; className?: string; style?: CSSProperties }) {
  return (
    <path
      className={className}
      style={style}
      d={`M ${x - 7} ${y + 5} L ${x} ${y - 6} L ${x + 7} ${y + 5} Z`}
      fill={target ? 'var(--color-success)' : 'var(--color-brand-600)'}
    />
  );
}

/** Planted foot with an L / R label; `liftClass` animates the foot only. */
function Foot({
  x, y, flip = false, label, liftClass,
}: { x: number; y: number; flip?: boolean; label: string; liftClass?: string }) {
  return (
    <g>
      <g className={liftClass ? `dg-tb ${liftClass}` : undefined}>
        <g transform={`translate(${x} ${y - 3}) rotate(${flip ? -22 : 22}) scale(${flip ? -1 : 1} 1)`}>
          <path d="M-5 8C-5 4-8-1-6-8Q-5-13 1-13Q6-13 6-6C6 0 4 1 5 8Q5 12 0 12Q-5 12-5 8Z"
            fill="var(--color-brand-600)" stroke="white" strokeWidth="1.2" />
          <path d="M-3-5H3 M-3-2H3 M-2 1H2 M-2 7Q0 5 2 7" fill="none" stroke="var(--color-ink)" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      </g>
      <text x={x} y={y + 21} textAnchor="middle" fontSize="10" fontWeight="800" fill={INK}>{label}</text>
    </g>
  );
}

/** Arrowhead pointing along `angle` degrees (0 = to the right). */
function Head({ x, y, angle, color }: { x: number; y: number; angle: number; color: string }) {
  return (
    <path
      d={`M ${x} ${y} L ${x - 11} ${y - 5} L ${x - 11} ${y + 5} Z`}
      fill={color}
      transform={`rotate(${angle} ${x} ${y})`}
    />
  );
}

/** Rebounding wall with grooves and a label. */
function Wall() {
  return (
    <g>
      <rect x="196" y="26" width="14" height="98" rx="3" fill={INK} opacity="0.3" />
      {[201, 205, 209].map(x => (
        <line key={x} x1={x} y1="32" x2={x} y2="118" stroke="var(--color-surface)" strokeWidth="1.5" opacity="0.6" />
      ))}
      <text x="203" y="140" textAnchor="middle" fontSize="10" fontWeight="800" fill={INK}>Wall</text>
    </g>
  );
}

export default function DrillDiagram({ kind }: DiagramProps) {
  switch (kind) {
    case 'toeTaps':
      return (
        <svg viewBox="0 0 240 150" className="w-full h-full" role="img" aria-label="Animation: alternate sole taps on the ball, left and right foot">
          <Frame />
          <line x1="78" y1="84" x2="162" y2="84" stroke={INK} strokeWidth="2" opacity="0.2" strokeLinecap="round" />
          {/* tap arcs from each foot onto the ball */}
          <path d="M 88 94 Q 98 72 108 66" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeDasharray={DOTTED} />
          <Head x={110} y={64} angle={-34} color={INK} />
          <path d="M 152 94 Q 142 72 132 66" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeDasharray={DOTTED} />
          <Head x={130} y={64} angle={214} color={INK} />
          {/* contact ripples, one per foot */}
          <circle className="dg-tap-ripple dg-r1 dg-tb" cx="120" cy="64" r="13" fill="none" stroke="var(--color-brand-600)" strokeWidth="2.5" />
          <circle className="dg-tap-ripple dg-r2 dg-tb" cx="120" cy="64" r="13" fill="none" stroke="var(--color-brand-600)" strokeWidth="2.5" />
          <g className="dg-tb dg-tap-ball">
            <Ball x={120} y={64} />
          </g>
          <Foot x={84} y={112} label="L" liftClass="dg-foot" />
          <Foot x={156} y={112} flip label="R" liftClass="dg-foot dg-foot-r" />
        </svg>
      );

    case 'cuts':
      return (
        <svg viewBox="0 0 240 150" className="w-full h-full" role="img" aria-label="Animation: dribble a weave around cones, cutting with outside and inside of the foot">
          <Frame />
          <Cone x={86} y={88} className="dg-tb-bottom dg-cone" style={{ animationDelay: '0.45s' }} />
          <Cone x={120} y={88} className="dg-tb-bottom dg-cone" style={{ animationDelay: '1.05s' }} />
          <Cone x={154} y={88} className="dg-tb-bottom dg-cone" style={{ animationDelay: '1.65s' }} />
          {/* weave lane: over cone 1, under cone 2, over cone 3 */}
          <path
            d="M 58 108 C 74 108, 78 70, 90 70 C 102 70, 106 106, 120 106 C 134 106, 138 70, 152 70 C 164 70, 170 96, 186 104"
            fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeDasharray={DOTTED}
          />
          <Head x={188} y={105} angle={27} color={INK} />
          <Player x={36} y={118} />
          <g className="dg-rest"><Ball x={58} y={108} /></g>
          <g className="dg-runner dg-run-weave"><Ball /></g>
        </svg>
      );

    case 'wallPass':
      return (
        <svg viewBox="0 0 240 150" className="w-full h-full" role="img" aria-label="Animation: pass into the wall, then trap the rebound">
          <Frame />
          <Wall />
          {/* pass out */}
          <path d="M 92 88 L 184 88" stroke="var(--color-brand-600)" strokeWidth="3.5" strokeLinecap="round" />
          <Head x={188} y={88} angle={0} color="var(--color-brand-600)" />
          {/* rebound + trap zone */}
          <path d="M 190 70 L 126 56" stroke="var(--color-info)" strokeWidth="3" strokeLinecap="round" strokeDasharray={DASHED} />
          <Head x={122} y={55} angle={192} color="var(--color-info)" />
          <circle cx="106" cy="62" r="17" fill="none" stroke="var(--color-info)" strokeWidth="2.5" strokeDasharray="5 5" />
          <circle className="dg-trap-ping dg-tb" cx="106" cy="62" r="17" fill="none" stroke="var(--color-info)" strokeWidth="2.5" />
          <Player x={54} y={88} />
          <g className="dg-runner dg-run-wp-out"><Ball x={78} y={88} /></g>
          <g className="dg-runner dg-run-wp-back"><Ball x={78} y={88} /></g>
        </svg>
      );

    case 'rapidFire':
      return (
        <svg viewBox="0 0 240 150" className="w-full h-full" role="img" aria-label="Animation: rapid one-touch passes, out and back off the wall">
          <Frame />
          <Wall />
          <path className="dg-rf-out" d="M 88 66 L 184 66" stroke="var(--color-brand-600)" strokeWidth="3.5" strokeLinecap="round" />
          <Head x={188} y={66} angle={0} color="var(--color-brand-600)" />
          <path className="dg-rf-back" d="M 184 88 L 96 88" stroke="var(--color-info)" strokeWidth="3" strokeLinecap="round" strokeDasharray={DASHED} />
          <Head x={92} y={88} angle={180} color="var(--color-info)" />
          {/* pace ticks */}
          <g className="dg-rf-ticks">
            <path d="M 100 110 L 114 110 M 122 110 L 128 110" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
          </g>
          <Player x={52} y={77} />
          <g className="dg-tb dg-rf-ball">
            <Ball x={76} y={77} />
          </g>
        </svg>
      );

    case 'juggle':
      return (
        <svg viewBox="0 0 240 150" className="w-full h-full" role="img" aria-label="Animation: juggle with lace touches, ball rising and falling between feet">
          <Frame />
          <line x1="66" y1="126" x2="174" y2="126" stroke={INK} strokeWidth="2" opacity="0.2" strokeLinecap="round" />
          {/* left foot up, right foot receives */}
          <path d="M 92 112 Q 98 70 110 58" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeDasharray={DOTTED} />
          <Head x={112} y={56} angle={-45} color={INK} />
          <path d="M 130 58 Q 146 80 148 106" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeDasharray={DOTTED} />
          <Head x={149} y={108} angle={86} color={INK} />
          {/* apex sparks */}
          <path className="dg-spark" d="M 106 42 L 101 35" stroke="var(--color-brand-600)" strokeWidth="2.5" strokeLinecap="round" />
          <path className="dg-spark dg-s2" d="M 118 39 L 118 31" stroke="var(--color-brand-600)" strokeWidth="2.5" strokeLinecap="round" />
          <path className="dg-spark dg-s3" d="M 130 42 L 135 35" stroke="var(--color-brand-600)" strokeWidth="2.5" strokeLinecap="round" />
          <g className="dg-rest"><Ball x={92} y={108} /></g>
          <g className="dg-runner dg-run-juggle"><Ball /></g>
          <Foot x={88} y={114} label="L" liftClass="dg-foot-j" />
          <Foot x={152} y={114} flip label="R" liftClass="dg-foot-j dg-foot-jr" />
        </svg>
      );

    case 'cones':
      return (
        <svg viewBox="0 0 240 150" className="w-full h-full" role="img" aria-label="Animation: strike low into the corner cone targets inside the posts">
          <Frame />
          {/* goal line + net hint */}
          <path d="M 48 30 V 120" stroke={INK} strokeWidth="5" opacity="0.35" strokeLinecap="round" />
          <path d="M 48 30 Q 34 75 48 120" stroke={INK} strokeWidth="2" opacity="0.2" fill="none" />
          {/* corner targets flash when hit */}
          <Cone x={66} y={44} target className="dg-tb-bottom dg-target" />
          <Cone x={66} y={106} target className="dg-tb-bottom dg-target dg-s2" />
          {/* strikes draw into both corners */}
          <g className="dg-strike-group">
            <path d="M 138 68 L 80 50" pathLength={100} className="dg-strike-line" stroke="var(--color-brand-600)" strokeWidth="3.5" strokeLinecap="round" />
            <Head x={76} y={49} angle={197} color="var(--color-brand-600)" />
          </g>
          <g className="dg-strike-group dg-s2">
            <path d="M 138 82 L 80 100" pathLength={100} className="dg-strike-line" stroke="var(--color-brand-600)" strokeWidth="3.5" strokeLinecap="round" />
            <Head x={76} y={101} angle={163} color="var(--color-brand-600)" />
          </g>
          <Player x={158} y={92} />
          <Ball x={140} y={74} />
        </svg>
      );

    case 'stretch':
      return (
        <svg viewBox="0 0 240 150" className="w-full h-full" role="img" aria-label="Animation: seated hamstring stretch — flat back, reach for the toes, breathe and hold">
          <Frame />
          {/* mat */}
          <rect x="36" y="112" width="168" height="12" rx="6" fill={INK} opacity="0.1" />
          {/* legs along the mat */}
          <path d="M 82 110 L 148 110" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
          {/* breathing torso + head */}
          <g className="dg-tb-bottom dg-breathe">
            <path d="M 82 110 C 68 102, 68 84, 80 72" stroke={INK} strokeWidth="3.5" strokeLinecap="round" fill="none" />
            <circle cx="88" cy="64" r="8" fill={INK} />
          </g>
          {/* breathe cues */}
          <path className="dg-breathe-arc" d="M 58 52 Q 66 44 74 48" stroke="var(--color-success)" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path className="dg-breathe-arc dg-b2" d="M 52 62 Q 62 50 76 56" stroke="var(--color-success)" strokeWidth="2" fill="none" strokeLinecap="round" />
          {/* arms reaching for the toes */}
          <g className="dg-tb dg-reach">
            <path d="M 86 78 C 100 96, 116 104, 136 107" stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" />
            <path d="M 140 106 L 150 108" stroke="var(--color-brand-600)" strokeWidth="3" strokeLinecap="round" />
            <Head x={153} y={109} angle={11} color="var(--color-brand-600)" />
          </g>
        </svg>
      );

    default:
      return null;
  }
}
