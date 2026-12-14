/**
 * Soccer Habit Tracker — starter content config.
 * Add new drills / habits / badges here; UI components render purely from data.
 */

export type HabitId = 'mastery' | 'wall' | 'juggle' | 'weakfoot' | 'stretch';

export type DrillCategory = 'Ball Mastery' | 'Wall Passing' | 'Juggling' | 'Finishing' | 'Recovery';

export interface Habit {
  id: HabitId;
  title: string;
  /** One-line kid-friendly description of what "done" means. */
  detail: string;
  /** Drills that teach this habit (opened by the How-To button). */
  drillIds: string[];
}

export interface Drill {
  id: string;
  title: string;
  category: DrillCategory;
  /** One-line setup: what you need / space required. */
  setup: string;
  /** Exactly 3 punchy coaching cues (under 6 words each). */
  cues: string[];
  rookie: string;
  pro: string;
  /** Which animated training demonstration to draw. */
  diagram: 'toeTaps' | 'cuts' | 'wallPass' | 'rapidFire' | 'juggle' | 'cones' | 'stretch';
  /** Optional looping GIF / MP4 URL — when set, replaces the SVG in the media slot. */
  mediaUrl?: string;
  /** Habit(s) the "Mark Habit Done" CTA checks off. */
  habitIds: HabitId[];
}

export interface BadgeDef {
  id: string;
  title: string;
  hint: string;
}

export const HABITS: Habit[] = [
  {
    id: 'mastery',
    title: '5-Minute Ball Mastery',
    detail: '100+ quick touches in a small square',
    drillIds: ['toe-taps', 'outside-inside'],
  },
  {
    id: 'wall',
    title: 'Wall Pass & Trap',
    detail: '50 clean passes and first-touch controls',
    drillIds: ['pass-trap', 'rapid-fire', 'corner-cones'],
  },
  {
    id: 'juggle',
    title: 'Juggling Practice',
    detail: '5 minutes chasing your PB',
    drillIds: ['bounce-juggle'],
  },
  {
    id: 'weakfoot',
    title: 'Weak-Foot Reps',
    detail: '3 minutes using only your non-dominant foot',
    drillIds: ['toe-taps', 'pass-trap'],
  },
  {
    id: 'stretch',
    title: 'Stretch & Recover',
    detail: '5 minutes of calves, hamstrings, and hip stretches',
    drillIds: ['stretch-flow'],
  },
];

export const DRILLS: Drill[] = [
  {
    id: 'toe-taps',
    title: 'Toe Taps & Tic-Tocs',
    category: 'Ball Mastery',
    setup: 'One ball, one small square. 30–60 seconds per round.',
    cues: ['Knees slightly bent', 'Tap fast, stay light', 'Use sole and inside'],
    rookie: 'Look down at the ball',
    pro: 'Keep eyes up while tapping',
    diagram: 'toeTaps',
    habitIds: ['mastery', 'weakfoot'],
  },
  {
    id: 'outside-inside',
    title: 'Outside-Inside Cuts & V-Turns',
    category: 'Ball Mastery',
    setup: 'One ball and about 5 yards of space.',
    cues: ['Drop your shoulder first', 'Push into open space', 'Accelerate out of the turn'],
    rookie: 'Walk through the pattern cleanly',
    pro: 'Full speed with both feet',
    diagram: 'cuts',
    habitIds: ['mastery'],
  },
  {
    id: 'pass-trap',
    title: '2-Touch Pass & Trap',
    category: 'Wall Passing',
    setup: 'A wall and 3–5 yards of space.',
    cues: ['Lock ankle on contact', 'Cushion the ball softly', 'Plant foot points at target'],
    rookie: 'Stop the ball dead first',
    pro: 'Directional touch across your body',
    diagram: 'wallPass',
    habitIds: ['wall', 'weakfoot'],
  },
  {
    id: 'rapid-fire',
    title: '1-Touch Rapid Fire',
    category: 'Wall Passing',
    setup: 'A wall and 3 yards of space. Fast feet!',
    cues: ['Stay on your toes', 'Meet the ball early', 'Keep hips facing the wall'],
    rookie: 'Stand 3 yards back, slow pace',
    pro: 'Alternate left and right feet',
    diagram: 'rapidFire',
    habitIds: ['wall'],
  },
  {
    id: 'bounce-juggle',
    title: 'Bounce-Kick-Catch → Alternating Feet',
    category: 'Juggling',
    setup: 'One ball. Start with the ball in your hands.',
    cues: ['Keep spin off the ball', 'Contact with shoelaces', 'Keep kicks below waist'],
    rookie: 'Allow 1 bounce between kicks',
    pro: 'No bounces, alternating feet',
    diagram: 'juggle',
    habitIds: ['juggle'],
  },
  {
    id: 'corner-cones',
    title: 'Corner Cone Targets',
    category: 'Finishing',
    setup: 'Two cones (or bags) as corner targets + a ball.',
    cues: ['Head down at contact', 'Land on shooting foot', 'Aim for the side netting'],
    rookie: 'Strike from a stationary ball',
    pro: 'Roll ahead, cut inside, shoot',
    diagram: 'cones',
    // Finishing reps pair naturally with wall/target practice for the daily checklist.
    habitIds: ['wall'],
  },
  {
    id: 'stretch-flow',
    title: 'Full Reset Stretch Flow',
    category: 'Recovery',
    setup: 'No gear. A patch of grass or a mat.',
    cues: ['Calves, hamstrings, hips', 'Hold each stretch 30 seconds', 'Breathe slow, never bounce'],
    rookie: 'Hold 20 seconds, easy reach',
    pro: 'Add ankle circles and hip openers',
    diagram: 'stretch',
    habitIds: ['stretch'],
  },
];

export const BADGES: BadgeDef[] = [
  { id: 'first-session', title: 'First Session', hint: 'Complete 1 habit' },
  { id: 'two-footed', title: 'Two-Footed', hint: 'Log Weak-Foot Reps 5 times' },
  { id: 'juggle-club', title: '10-Juggle Club', hint: 'Reach a Juggling PB of 10+' },
  { id: 'four-weeks', title: '4-Week Streak', hint: 'Complete four 4-of-7 weeks' },
];

export const CATEGORIES: Array<'All' | DrillCategory> = [
  'All',
  'Ball Mastery',
  'Wall Passing',
  'Juggling',
  'Finishing',
  'Recovery',
];

export const drillById = (id: string): Drill | undefined => DRILLS.find(d => d.id === id);
export const habitById = (id: HabitId): Habit | undefined => HABITS.find(h => h.id === id);
