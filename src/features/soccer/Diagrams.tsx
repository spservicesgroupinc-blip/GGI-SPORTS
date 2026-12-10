/**
 * Lightweight inline SVG diagrams for drill cards.
 * Each fills a square-ish media slot; brand colors come from CSS variables.
 * A drill's `mediaUrl` (GIF/MP4) replaces these when provided.
 */

interface DiagramProps {
  kind: string;
}

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export default function DrillDiagram({ kind }: DiagramProps) {
  switch (kind) {
    case 'toeTaps':
      return (
        <svg viewBox="0 0 200 120" className="w-full h-full" role="img" aria-label="Diagram: alternating sole taps on the ball">
          <circle cx="100" cy="60" r="18" fill="var(--color-brand-500)" />
          {[92, 108].map((x, i) => (
            <g key={i}>
              <line x1={x} y1="96" x2={x} y2="76" {...S} />
              <path d={`M ${x - 6} 82 L ${x} 74 L ${x + 6} 82`} {...S} />
            </g>
          ))}
          <text x="70" y="112" textAnchor="middle" fontSize="11" fill="currentColor" fontWeight="700">L</text>
          <text x="130" y="112" textAnchor="middle" fontSize="11" fill="currentColor" fontWeight="700">R</text>
        </svg>
      );
    case 'cuts':
      return (
        <svg viewBox="0 0 200 120" className="w-full h-full" role="img" aria-label="Diagram: zigzag cut path with the ball">
          <path d="M 30 90 L 70 55 L 110 90 L 150 55 L 185 80" {...S} strokeDasharray="2 8" />
          <circle cx="70" cy="55" r="12" fill="var(--color-brand-500)" />
          <circle cx="150" cy="55" r="12" fill="var(--color-brand-500)" />
          <path d="M 178 74 L 188 82 L 176 86" {...S} />
        </svg>
      );
    case 'wallPass':
      return (
        <svg viewBox="0 0 200 120" className="w-full h-full" role="img" aria-label="Diagram: pass to the wall and trap the return">
          <rect x="160" y="20" width="12" height="80" rx="3" fill="currentColor" opacity="0.5" />
          <circle cx="100" cy="60" r="12" fill="var(--color-brand-500)" />
          <path d="M 112 60 L 156 60" {...S} markerEnd="none" />
          <path d="M 146 54 L 158 60 L 146 66" {...S} />
          <path d="M 86 60 L 44 60" {...S} strokeDasharray="4 6" />
          <path d="M 56 54 L 44 60 L 56 66" {...S} />
          <text x="36" y="98" textAnchor="middle" fontSize="11" fill="currentColor" fontWeight="700">You</text>
          <text x="166" y="112" textAnchor="middle" fontSize="11" fill="currentColor" fontWeight="700">Wall</text>
        </svg>
      );
    case 'rapidFire':
      return (
        <svg viewBox="0 0 200 120" className="w-full h-full" role="img" aria-label="Diagram: rapid one-touch passes to the wall">
          <rect x="160" y="20" width="12" height="80" rx="3" fill="currentColor" opacity="0.5" />
          <circle cx="100" cy="40" r="10" fill="var(--color-brand-500)" />
          <circle cx="100" cy="80" r="10" fill="var(--color-brand-500)" />
          <path d="M 112 40 L 152 40 M 112 80 L 152 80" {...S} />
          <path d="M 142 34 L 154 40 L 142 46 M 142 74 L 154 80 L 142 86" {...S} />
          <path d="M 88 40 L 48 40 M 88 80 L 48 80" {...S} strokeDasharray="4 6" />
          <text x="30" y="64" textAnchor="middle" fontSize="11" fill="currentColor" fontWeight="700">You</text>
        </svg>
      );
    case 'juggle':
      return (
        <svg viewBox="0 0 200 120" className="w-full h-full" role="img" aria-label="Diagram: juggling with alternating feet">
          <circle cx="100" cy="52" r="14" fill="var(--color-brand-500)" />
          <path d="M 100 66 L 100 84" {...S} />
          <path d="M 92 78 L 100 88 L 108 78" {...S} />
          <path d="M 78 30 L 92 42 M 122 30 L 108 42" {...S} strokeDasharray="3 6" />
          <text x="100" y="110" textAnchor="middle" fontSize="11" fill="currentColor" fontWeight="700">lace touches</text>
        </svg>
      );
    case 'cones':
      return (
        <svg viewBox="0 0 200 120" className="w-full h-full" role="img" aria-label="Diagram: shooting at cone targets in the corners">
          <path d="M 40 20 L 40 100" stroke="currentColor" strokeWidth="5" opacity="0.4" />
          {[35, 85].map((y, i) => (
            <path key={i} d={`M 40 ${y} l 14 6 l -14 6 z`} fill="var(--color-brand-500)" />
          ))}
          <circle cx="120" cy="60" r="11" fill="var(--color-brand-500)" />
          <path d="M 132 60 L 158 44 M 132 60 L 158 76" {...S} />
          <text x="178" y="48" textAnchor="middle" fontSize="11" fill="currentColor" fontWeight="700">🎯</text>
          <text x="178" y="80" textAnchor="middle" fontSize="11" fill="currentColor" fontWeight="700">🎯</text>
        </svg>
      );
    case 'stretch':
      return (
        <svg viewBox="0 0 200 120" className="w-full h-full" role="img" aria-label="Diagram: hamstring stretch reach to toes">
          <circle cx="80" cy="34" r="9" fill="currentColor" />
          <path d="M 80 43 L 88 66 L 112 84" {...S} />
          <path d="M 84 50 L 106 42" {...S} />
          <path d="M 112 84 L 132 84" {...S} />
          <path d="M 96 72 Q 116 60 128 70" {...S} strokeDasharray="3 6" />
          <text x="150" y="90" textAnchor="middle" fontSize="11" fill="currentColor" fontWeight="700">reach & hold</text>
        </svg>
      );
    default:
      return null;
  }
}
