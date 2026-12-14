// Shared 152 × 58 artwork for the app, drill kit and exported icons.
// The two stripes and the letter stems lean at the same angle.
const g = 'M20 0C34 0 39 6 39 18V21H24V17Q24 12 19.5 12T15 17V41Q15 46 19.5 46T24 41V36H19V25H39V57H29L28 53Q24 58 15 58Q0 58 0 41V18Q0 0 20 0Z';

export const logoPaths = [
  { x: 0, color: '#ffad21', path: 'M0 1H8V57H0Z' },
  { x: 13, color: '#ff6219', path: 'M0 1H12V57H0Z' },
  { x: 31, color: 'currentColor', path: g },
  { x: 75, color: 'currentColor', path: g },
  { x: 120, color: 'currentColor', path: 'M0 1H16V57H0Z' },
];

export const logoSlant = 'matrix(1 0 -.225 1 14.5 0)';
