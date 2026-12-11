/**
 * Coaching-board diagrams for drill cards — dotted run paths, solid pass
 * arrows, players, balls and cones. Colors come from CSS variables so the
 * graphics follow light/dark theme; strokes on teaching content use
 * `currentColor` (the container sets text-body-text).
 * A drill's `mediaUrl` (GIF/MP4) replaces these when provided.
 */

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
    <rect
      x="8" y="8" width="224" height="134" rx="14"
      fill="none" stroke="var(--color-stroke)" strokeWidth="2"
      strokeDasharray="1 7" strokeLinecap="round"
    />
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
function Ball({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r="7.5" fill="var(--color-surface)" stroke="var(--color-ink)" strokeWidth="2" />
      <path
        d={`M ${x} ${y - 3} L ${x - 2.9} ${y - 0.9} L ${x - 1.8} ${y + 2.4} L ${x + 1.8} ${y + 2.4} L ${x + 2.9} ${y - 0.9} Z`}
        fill="var(--color-ink)"
      />
    </g>
  );
}

/** Training cone (green when it marks a target to hit). */
function Cone({ x, y, target = false }: { x: number; y: number; target?: boolean }) {
  return (
    <path
      d={`M ${x - 7} ${y + 5} L ${x} ${y - 6} L ${x + 7} ${y + 5} Z`}
      fill={target ? 'var(--color-success)' : 'var(--color-brand-600)'}
    />
  );
}

/** Planted foot with an L / R label. */
function Foot({ x, y, flip = false, label }: { x: number; y: number; flip?: boolean; label: string }) {
  return (
    <g>
      <ellipse
        cx={x} cy={y} rx="10" ry="4.5"
        fill={INK} opacity="0.15" stroke={INK} strokeWidth="2"
        transform={`rotate(${flip ? 18 : -18} ${x} ${y})`}
      />
      <text x={x} y={y + 17} textAnchor="middle" fontSize="10" fontWeight="800" fill={INK}>{label}</text>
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

export default function DrillDiagram({ kind }: DiagramProps) {
  switch (kind) {
    case 'toeTaps':
      return (
        <svg viewBox="0 0 240 150" className="w-full h-full" role="img" aria-label="Diagram: alternate sole taps on the ball, left and right foot">
          <Frame />
          <line x1="78" y1="84" x2="162" y2="84" stroke={INK} strokeWidth="2" opacity="0.2" strokeLinecap="round" />
          {/* taps: dotted arcs from each foot onto the ball */}
          <path d="M 88 94 Q 98 72 108 66" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeDasharray={DOTTED} />
          <Head x={110} y={64} angle={-34} color={INK} />
          <path d="M 152 94 Q 142 72 132 66" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeDasharray={DOTTED} />
          <Head x={130} y={64} angle={214} color={INK} />
          {/* bounce sparks */}
          <path d="M 108 46 L 103 39 M 120 43 L 120 35 M 132 46 L 137 39" stroke="var(--color-brand-600)" strokeWidth="2.5" strokeLinecap="round" />
          <Ball x={120} y={64} />
          <Foot x={84} y={112} label="L" />
          <Foot x={156} y={112} flip label="R" />
        </svg>
      );

    case 'cuts':
      return (
        <svg viewBox="0 0 240 150" className="w-full h-full" role="img" aria-label="Diagram: dribble a weave around cones, cutting with outside and inside of the foot">
          <Frame />
          <Cone x={86} y={88} />
          <Cone x={120} y={88} />
          <Cone x={154} y={88} />
          {/* weave: over cone 1, under cone 2, over cone 3 */}
          <path
            d="M 58 108 C 74 108, 78 70, 90 70 C 102 70, 106 106, 120 106 C 134 106, 138 70, 152 70 C 164 70, 170 96, 186 104"
            fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeDasharray={DOTTED}
          />
          <Head x={188} y={105} angle={27} color={INK} />
          <Player x={36} y={118} />
          <Ball x={56} y={110} />
        </svg>
      );

    case 'wallPass':
      return (
        <svg viewBox="0 0 240 150" className="w-full h-full" role="img" aria-label="Diagram: pass into the wall, then trap the rebound">
          <Frame />
          {/* wall with grooves */}
          <rect x="196" y="26" width="14" height="98" rx="3" fill={INK} opacity="0.3" />
          {[201, 205, 209].map(x => (
            <line key={x} x1={x} y1="32" x2={x} y2="118" stroke="var(--color-surface)" strokeWidth="1.5" opacity="0.6" />
          ))}
          <text x="203" y="140" textAnchor="middle" fontSize="10" fontWeight="800" fill={INK}>Wall</text>
          {/* pass out */}
          <path d="M 92 88 L 184 88" stroke="var(--color-brand-600)" strokeWidth="3.5" strokeLinecap="round" />
          <Head x={188} y={88} angle={0} color="var(--color-brand-600)" />
          {/* rebound + trap zone */}
          <path d="M 190 70 L 126 56" stroke="var(--color-info)" strokeWidth="3" strokeLinecap="round" strokeDasharray={DASHED} />
          <Head x={122} y={55} angle={192} color="var(--color-info)" />
          <circle cx="106" cy="62" r="17" fill="none" stroke="var(--color-info)" strokeWidth="2.5" strokeDasharray="5 5" />
          <Player x={54} y={88} />
          <Ball x={78} y={88} />
        </svg>
      );

    case 'rapidFire':
      return (
        <svg viewBox="0 0 240 150" className="w-full h-full" role="img" aria-label="Diagram: rapid one-touch passes, out and back off the wall">
          <Frame />
          <rect x="196" y="26" width="14" height="98" rx="3" fill={INK} opacity="0.3" />
          {[201, 205, 209].map(x => (
            <line key={x} x1={x} y1="32" x2={x} y2="118" stroke="var(--color-surface)" strokeWidth="1.5" opacity="0.6" />
          ))}
          <text x="203" y="140" textAnchor="middle" fontSize="10" fontWeight="800" fill={INK}>Wall</text>
          {/* out fast, come back to the same touch */}
          <path d="M 88 66 L 184 66" stroke="var(--color-brand-600)" strokeWidth="3.5" strokeLinecap="round" />
          <Head x={188} y={66} angle={0} color="var(--color-brand-600)" />
          <path d="M 184 88 L 96 88" stroke="var(--color-info)" strokeWidth="3" strokeLinecap="round" strokeDasharray={DASHED} />
          <Head x={92} y={88} angle={180} color="var(--color-info)" />
          {/* pace ticks */}
          <path d="M 100 110 L 114 110 M 122 110 L 128 110" stroke={INK} strokeWidth="2.5" strokeLinecap="round" opacity="0.4" />
          <Player x={52} y={77} />
          <Ball x={76} y={77} />
        </svg>
      );

    case 'juggle':
      return (
        <svg viewBox="0 0 240 150" className="w-full h-full" role="img" aria-label="Diagram: juggle with lace touches, ball rising and falling between feet">
          <Frame />
          <line x1="66" y1="126" x2="174" y2="126" stroke={INK} strokeWidth="2" opacity="0.2" strokeLinecap="round" />
          {/* left foot up, right foot receives */}
          <path d="M 92 112 Q 98 70 110 58" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeDasharray={DOTTED} />
          <Head x={112} y={56} angle={-45} color={INK} />
          <path d="M 130 58 Q 146 80 148 106" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeDasharray={DOTTED} />
          <Head x={149} y={108} angle={86} color={INK} />
          {/* apex sparks */}
          <path d="M 106 42 L 101 35 M 118 39 L 118 31 M 130 42 L 135 35" stroke="var(--color-brand-600)" strokeWidth="2.5" strokeLinecap="round" />
          <Ball x={118} y={54} />
          <Foot x={88} y={118} label="L" />
          <Foot x={152} y={118} flip label="R" />
        </svg>
      );

    case 'cones':
      return (
        <svg viewBox="0 0 240 150" className="w-full h-full" role="img" aria-label="Diagram: strike low into the corner cone targets inside the posts">
          <Frame />
          {/* goal line + net hint */}
          <path d="M 48 30 V 120" stroke={INK} strokeWidth="5" opacity="0.35" strokeLinecap="round" />
          <path d="M 48 30 Q 34 75 48 120" stroke={INK} strokeWidth="2" opacity="0.2" fill="none" />
          {/* corner targets */}
          <Cone x={66} y={44} target />
          <Cone x={66} y={106} target />
          {/* strikes into both corners */}
          <path d="M 138 68 L 80 50" stroke="var(--color-brand-600)" strokeWidth="3.5" strokeLinecap="round" />
          <Head x={76} y={49} angle={197} color="var(--color-brand-600)" />
          <path d="M 138 82 L 80 100" stroke="var(--color-brand-600)" strokeWidth="3.5" strokeLinecap="round" />
          <Head x={76} y={101} angle={163} color="var(--color-brand-600)" />
          <Player x={158} y={92} />
          <Ball x={140} y={74} />
        </svg>
      );

    case 'stretch':
      return (
        <svg viewBox="0 0 240 150" className="w-full h-full" role="img" aria-label="Diagram: seated hamstring stretch — flat back, reach for the toes and hold">
          <Frame />
          {/* mat */}
          <rect x="36" y="112" width="168" height="12" rx="6" fill={INK} opacity="0.1" />
          {/* legs along the mat */}
          <path d="M 82 110 L 148 110" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
          {/* rounded back */}
          <path d="M 82 110 C 68 102, 68 84, 80 72" stroke={INK} strokeWidth="3.5" strokeLinecap="round" fill="none" />
          <circle cx="88" cy="64" r="8" fill={INK} />
          {/* arms reaching for the toes */}
          <path d="M 86 78 C 100 96, 116 104, 136 107" stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d="M 140 106 L 150 108" stroke="var(--color-brand-600)" strokeWidth="3" strokeLinecap="round" />
          <Head x={153} y={109} angle={11} color="var(--color-brand-600)" />
          {/* breathe cues */}
          <path d="M 58 52 Q 66 44 74 48" stroke="var(--color-success)" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M 52 62 Q 62 50 76 56" stroke="var(--color-success)" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );

    default:
      return null;
  }
}
