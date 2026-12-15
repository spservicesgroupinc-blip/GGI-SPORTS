// Shared with Code.gs. Run node scripts/sync-rush.mjs after editing.
// Metres, 60 fixed ticks per second. Replays contain only [tick, move] pairs.
/** @param {string} day */
export function rushEngine_(day) {
  let seed = Number(day.replace(/-/g, '')) + 319;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const lanes = [-1, 0, 1];
  const width = 1.55;
  /** @type {{row:number,z:number,lane:number,x:number,defender:boolean,slide:number,beaten:boolean}[]} */
  const obstacles = [];
  let row = 0, next = 13, safe = 0;
  function generate() {
    const level = Math.min(5, Math.floor(next / 85));
    const options = lanes.filter(l => Math.abs(safe-l) <= 1 && l !== safe);
    safe = options[Math.floor(random()*options.length)];
    const blocked = lanes.filter(l => l !== safe);
    if (random() < .5) blocked.reverse();
    const double = row > 1 && random() < .28 + level*.12;
    for (const lane of double ? blocked : [row === 0 ? 0 : blocked[0]]) {
      const defender = level >= 2 && lane === blocked[0] && random() < .3 + .12*level;
      obstacles.push({beaten:false, row, z:next, lane, x:lane*width, defender, slide:defender && level >= 3 ? safe-lane : 0});
    }
    // Adjacent safe gaps and a guaranteed reaction window even at top speed.
    next += 10.5 - .34*level + random()*1.3;
    row++;
  }
  const state = {
    tick:0, distance:0, lane:0, x:0, dx:0, speed:5, steps:0, ballX:0, lead:.6,
    level:0, clears:0, charge:3, boost:0, brake:0, cooldown:0, skill:0, tricks:0,
    passed:-1, hit:'', obstacles
  };
  while (next < 60) generate();

  // -1/1 steer, 2 burst, -2 pull back. Only one command per tick.
  function step(move = 0) {
    const s = state;
    if (s.hit) return;
    s.tick++;
    if (move === 1 || move === -1) s.lane = Math.max(-1, Math.min(1, s.lane + move));
    if (s.boost) s.boost--;
    if (s.brake) s.brake--;
    if (s.cooldown) s.cooldown--;
    if (move === 2 && s.charge === 3 && !s.brake && !s.boost) {
      s.boost = 52;
      s.charge = 0;
      s.skill = s.tricks++ % 4;
    }
    if (move === -2 && !s.cooldown && !s.boost) {
      s.brake = 52;
      s.cooldown = 240;
    }
    const delta = s.lane * width - s.x;
    s.dx = Math.sign(delta)*Math.min(Math.abs(delta), .142);
    s.x += s.dx;
    s.level = Math.min(5, Math.floor(s.distance/85));
    const pace = 5 + Math.min(6, s.distance/75);
    s.speed = pace * (s.boost ? 1.31 : s.brake ? .48 : 1);
    s.distance += s.speed/60;
    s.steps += Math.min(4.9, s.speed/(1.24 + s.speed*.062))/60;
    // A touch every three strides alternates the striking foot and lets the ball roll ahead.
    const swing = Math.sin(Math.PI * ((s.steps/3)%1));
    s.ballX = s.x + .17 * Math.cos(Math.PI*s.steps/3);
    s.lead = .60 + swing*(s.boost ? 1.24 : s.brake ? .49 : 1.02);
    while (next < s.distance+60) generate();
    while (obstacles.length && obstacles[0].z < s.distance-6) obstacles.shift();
    for (const o of obstacles) {
      const gap = o.z - s.distance;
      const slide = Math.max(0, Math.min(1,(gap-4.5)/5));
      o.x = width*(o.lane + o.slide*slide*slide*(3-2*slide));
      if (o.row <= s.passed) continue;
      const radius = o.defender ? .6 : .47;
      const body = Math.abs(gap) < .35 && Math.abs(s.x-o.x) < radius;
      const ball = Math.abs(gap-s.lead) < .28 && Math.abs(s.ballX-o.x) < radius-.1;
      if (!o.beaten && (body || ball)) {
        if (!s.boost) {
          s.hit = o.defender ? 'Tackled' : ball ? 'Ball hit a cone' : 'Clipped a cone';
          break;
        }
        // A skill that reaches the obstacle protects the entire follow-through.
        o.beaten = true;
      }
      if (gap < -.36) {
        s.passed = o.row;
        s.clears++;
        s.charge = Math.min(3, s.charge+1);
      }
    }
  }
  return { state, step };
}
