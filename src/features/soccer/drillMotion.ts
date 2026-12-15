import type { Drill } from './data';

export type Kind = Drill['diagram'];
// Metres in the athlete's frame: lateral, height above grass, forward.
export type V = [number, number, number];
export const add = ([a,b,c]: V, [x,y,z]: V): V => [a+x, b+y, c+z];
export const mul = ([x,y,z]: V, k: number): V => [x*k, y*k, z*k];
export const sub = (a: V, b: V) => add(a, mul(b, -1));
export const mix = (a: V, b: V, u: number) => add(a, mul(sub(b, a), u));
const dot = (a: V, b: V) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit = (a: V) => mul(a, 1 / (Math.hypot(...a) || 1));
const { sin, cos, PI } = Math;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => (1 - cos(PI * clamp(v))) / 2;
const pulse = (v: number) => Math.abs(v) < 1 ? .5 + .5 * cos(v * PI) : 0;
export const radius = .112;

// Intersect the two limb spheres in the bend plane. Planted ankles never
// drift when the hips shift over the supporting foot.
export function joint(start: V, end: V, bend: V, upper: number, lower: number) {
  const delta = sub(end, start);
  const d = Math.max(.001, Math.hypot(...delta));
  const axis = unit(delta);
  const pole = unit(sub(bend, mul(axis, dot(bend, axis))));
  const along = (d*d + upper*upper - lower*lower) / (2*d);
  return add(add(start, mul(axis, along)), mul(pole, Math.sqrt(Math.max(0, upper*upper - along*along))));
}

export interface Pose {
  hips: V;
  lean: number;
  tilt: number;
  twist: number;
  ankles: [V, V];
  yaw: [number, number];
  pitch: [number, number];
  hands: [V, V];
  ball: V | null;
  spin: number;
  cue: string;
  fade: number;
  hit: number;
  target: number;
}

export const demos: Record<Kind, { duration: number; still: number; description: string }> = {
  toeTaps: { duration: 5.6, still: .35, description: 'Alternate light sole taps, then pass the ball between the insides of both feet.' },
  cuts: { duration: 6.4, still: 1.5, description: 'Push outside, cut inside, drag the ball back under the sole and accelerate out of the V.' },
  wallPass: { duration: 2.8, still: 1.67, description: 'Plant beside the ball, pass to the wall, then give with the returning ball and stop it before the next pass.' },
  rapidFire: { duration: 3.2, still: .38, description: 'Meet each rebound with the inside of the opposite foot, without stopping the ball.' },
  juggle: { duration: 5.6, still: 1.02, description: 'Drop, bounce, lift with the laces and catch. Repeat, then alternate low touches before catching.' },
  cones: { duration: 5.2, still: 1.19, description: 'Plant, swing through the ball and land on your kicking foot. Aim low, alternating corners.' },
  stretch: { duration: 15, still: 7.5, description: 'Preview of a straight-leg calf stretch, a hamstring hinge and a hip flexor lunge. Hold each on both sides.' },
};

const sides = [-1, 1] as const;
const foot = (s: number) => s > 0 ? 1 : 0;
function balance(p: Pose, swing = 0) {
  for (const s of sides) {
    p.hands[foot(s)] = add(p.hips, [s*(.354 + Math.abs(swing)*.16),
      .04 + Math.abs(swing)*.16 - swing*s*.095, .21 - swing*s*.35]);
  }
}

function taps(p: Pose, t: number) {
  const step = .35;
  const n = Math.floor(t / step);
  const u = t / step - n;
  const direction = n % 2 ? 1 : -1;
  const sole = n < 8;
  p.cue = sole ? 'Tap the top' : 'Inside to inside';
  const shift = direction * cos(u * PI);
  p.hips = [-shift*.067, .824 + .044*sin(PI*u)**2, .015];
  p.tilt = shift*.055;
  p.lean = .19;
  const lateral = ease((t-2.8)/step) * (1-ease((t-5.25)/step));
  p.ball = [.16 * shift * lateral, radius, .285 - .09*lateral];
  p.spin = -p.ball[0] / radius;
  for (const s of sides) {
    const i = foot(s);
    const phase = s === direction ? u : 1-u;
    const touch = pulse(phase / .86);
    const onTop = n < 7 || n === 7 && s === direction || n === 15 && s !== direction;
    const wide = ease((t-2.45)/.35) * (1-ease((t-5.25)/.35));
    p.ankles[i] = [s*(.185 + .167*wide - (onTop ? .164 : .036)*touch),
      .08 + (onTop ? .224*touch + .078*pulse((phase-.42)/.38) : .033*touch),
      (onTop ? .164 : .102)*touch];
    p.yaw[i] = s*(.11 + wide*.47);
  }
  p.twist = .115 * sin(t*PI/step);
  balance(p, shift*.51);
}

function passing(p: Pose, time: number, quick: boolean) {
  const period = quick ? .8 : 2.8;
  const n = Math.floor(time / period);
  const u = time / period - n;
  const s = quick && n % 2 ? -1 : 1;
  const outgoing = quick ? .445 : .17;
  const back = quick ? .555 : .22;
  const travel = u < outgoing ? u/outgoing : 1-clamp((u-outgoing)/back);
  const roll = travel + (u < outgoing ? .05 : -.07)*travel*(1-travel);
  const receive = outgoing + back;
  const cushion = quick ? 0 : 1-ease((u-receive)/.112);
  const from = .37 + (u >= outgoing ? cushion*.18 : 0);
  const x = quick ? s*.19*cos(PI*u) : .205;
  p.ball = [x, radius, from + (3.12-radius-from)*roll];
  p.spin = (p.ball[2]-.37)/radius;
  p.hit = pulse((u-outgoing)/.052);
  p.cue = quick ? (s > 0 ? 'Meet it · left foot' : 'Meet it · right foot')
    : u < .28 ? 'Pass to the wall' : u < .56 ? 'Cushion the return' : u < .81 ? 'Set the ball' : 'Plant beside it';
  const weight = quick ? s*cos(PI*u) : 1;
  p.hips = [-.067*weight, .824 + (quick ? .027*sin(PI*u)**2 : 0), .026];
  p.lean = .17;
  p.twist = -.12 * weight;
  for (const side of sides) {
    const i = foot(side);
    if (!quick && side < 0) continue;
    // Wrap around contact so the backswing at the end of the loop
    // leads continuously into the follow-through at the start.
    const d = quick ? (s === side ? u : u-1) : (u > .71 ? u-1 : u);
    const swing = quick ? d : d*3.5;
    const lift = pulse(swing/.47);
    const kick = .128*lift + .34*pulse((swing-.19)/.25) - .34*pulse((swing+.25)/.24);
    const trap = !quick ? ease((u-.265)/.125)*(1-ease((u-.5)/.16)) : 0;
    const contact = Math.max(lift, trap);
    p.ankles[i] = [side*(.16-.022*contact), .08+.046*contact+.072*pulse((swing+.26)/.23),
      .075 + kick + trap*(.165+.18*cushion)];
    p.yaw[i] = side*(.1+1.03*contact);
  }
  balance(p, weight*(quick ? .54 : .36+.41*cos(2*PI*u)));
}

function juggling(p: Pose, t: number) {
  const first = t < 2.05;
  const u = first ? t : t-2.05;
  const drop = .27, bounce = .7, strike = 1.02;
  const touches = first ? 1 : 4;
  const last = strike + (touches-1)*.5;
  const heldHeight = 1.018;
  let x = .105, height = heldHeight, z = .394;
  p.cue = 'Drop the ball';
  if (u >= drop && u < bounce) {
    height -= (heldHeight-radius)*((u-drop)/(bounce-drop))**2;
    p.cue = 'One bounce';
  } else if (u >= bounce && u < strike) {
    const dt = u-bounce;
    height = radius + 2.18*dt - 4.905*dt*dt;
    p.cue = 'Lift with the laces';
  } else if (u >= strike && u < last) {
    const cycle = (u-strike)/.5;
    const f = cycle % 1;
    x = .105*(1-2*f)*(Math.floor(cycle)%2 ? -1 : 1);
    height = .307 + 1.226*f*(1-f);
    p.cue = 'Alternate feet';
  } else if (u >= last) {
    const dt = Math.min(.41,u-last);
    x = (first ? .105 : -.105)*(1-ease(dt/.41));
    height = .307+3.744*dt-4.905*dt*dt;
    p.cue = 'Soft catch';
  }
  const held = Math.max(1-ease((u-drop)/.27),ease((u-last-.17)/.24));
  x *= 1-held;
  if (u > last+.41) height = heldHeight;
  p.ball = [x,height,z];
  p.spin = .16*sin(u*6)*(1-held);
  let weight = 0;
  for (let j=0; j<touches; j++) {
    const side = j%2 ? -1 : 1;
    const d = u-strike-.5*j;
    const lift = pulse((d-.035)/.31);
    const i = foot(side);
    weight += side*lift;
    p.ankles[i] = [.17*side-.063*side*lift, .08+.091*lift, .055+.211*lift];
    p.pitch[i] = lift*.15;
  }
  p.hips = [-.066*weight,.845-.024*Math.abs(weight),0];
  p.lean = .116;
  balance(p, weight*.32);
  for (const s of sides) {
    const i = foot(s);
    p.hands[i] = mix(p.hands[i], [s*.118,heldHeight-.027,z],held);
  }
}

// Touch points in a V. The foot draws the ball back, then pivots to
// push it onto the second diagonal. Reverse the stance on the next rep.
function cuts(p: Pose, t: number) {
  const s = t < 3.2 ? 1 : -1;
  const u = t % 3.2;
  const keys: [number, number, number][] = [
    [0,0,.31],[.55,.58,.58],[1.15,.12,.77],[1.76,-.04,.24],[2.51,-.68,.72],[3.2,0,.31],
  ];
  const k = keys.findIndex(([at]) => at > u)-1;
  const [start,x,z] = keys[k];
  const [end,nx,nz] = keys[k+1];
  const f = (u-start)/(end-start);
  const a = k === 2 ? ease(f) : f+.18*f*(1-f);
  p.ball = [s*(x+(nx-x)*a),radius,z+(nz-z)*a];
  p.spin = (p.ball[0]+p.ball[2]*.5)/radius;
  p.cue = ['Outside push','Cut inside','Pull back','Push out of the V','Bring it back'][k];
  const shift = .32*pulse((u-.68)/.65) - .39*pulse((u-2.59)/.61);
  p.hips = [s*shift,.79+.035*sin(PI*f)**2,.09+.22*pulse((u-1.13)/.77)+.13*pulse((u-2.51)/.58)];
  p.tilt = s*(.19*sin(PI*u/1.6));
  p.lean = .24;
  // Each planted step is fixed between lifts. Contact controls the
  // moving ankle, including the sole roll through the middle segment.
  const steps: [number,V,V][] = [
    [0,[-.18,.08,.03],[-.15,.102,.2]],
    [.55,[.11,.08,.15],[.74,.1,.46]],
    [1.15,[-.03,.08,.29],[.12,.303,.65]],
    [1.76,[-.23,.08,.19],[-.03,.303,.12]],
    [1.93,[-.27,.08,.19],[.208,.1,.23]],
    [2.51,[-.839,.1,.61],[-.14,.08,.22]],
    [3.2,[.15,.102,.2],[.18,.08,.03]],
  ];
  const j = steps.findIndex(([at]) => at > u)-1;
  const b = (u-steps[j][0])/(steps[j+1][0]-steps[j][0]);
  for (const side of sides) {
    const leg = foot(side);
    const here = steps[j][leg+1] as V, next = steps[j+1][leg+1] as V;
    const at = mix(here,next,ease(b));
    at[0] *= s;
    if (!(j === 2 && side === 1)) at[1] += (.026+.09*Math.abs(here[0]-next[0]))*sin(PI*b)**2;
    p.ankles[foot(side*s)] = at;
  }
  p.twist = s*(.34*sin(PI*u/1.6) - .18*sin(PI*u/.8));
  balance(p,-s*shift*1.6 + .22*s*sin(PI*u/.8));
}

function finish(p: Pose, t: number) {
  const u = t % 2.6;
  const s = t < 2.6 ? 1 : -1;
  const d = u-1.12;
  const run = ease(u/1.1);
  const landing = ease((d-.1)/.48);
  p.fade = Math.min(ease(u/.18),ease((2.6-u)/.24));
  p.target = s;
  p.cue = u < .85 ? 'Step in' : d < .02 ? 'Plant beside it' : d < .48 ? 'Strike low' : 'Land on the kicking foot';
  p.hips = [-s*(.37-.29*run),.845-.065*pulse(d/.26)+.068*pulse((d-.3)/.22),-1.03+run*.99+landing*.68];
  p.lean = .16+.18*pulse((d-.055)/.36);
  p.tilt = -.14*s*pulse(d/.34);
  p.twist = s*(.35*pulse((d+.2)/.25)-.38*pulse((d-.2)/.33));
  const strike = foot(s), plant = foot(-s);
  const swing = ease((d+.15)/.35);
  p.ankles[plant] = [-s*.22, .08+.17*pulse((u-.75)/.29)+.24*pulse((d-.43)/.3),
    -1.04+1.19*ease((u-.47)/.56)+.29*ease((d-.19)/.48)];
  p.ankles[strike] = [s*(.16-.085*swing), .08+.13*pulse((u-.39)/.28)+.28*pulse((d+.21)/.2)+.38*pulse((d-.158)/.174),
    -1.14+.87*ease((u-.13)/.5)-.185*pulse((d+.2)/.21)+1.1*swing+.28*landing];
  p.pitch[strike] = -.39*pulse(d/.2);
  balance(p,s*(.4+.62*pulse((d-.05)/.4)));
  const flight = clamp(d/.51);
  const settle = clamp((d-.51)/.43);
  p.ball = [s*(.115+1.24*flight-.09*settle), radius+.58*flight*(1-flight)+.14*settle*(1-settle),
    .415+4.68*flight-.36*settle];
  p.spin = 41*flight-3*settle;
  p.hit = pulse((d-.51)/.145);
}

function recovery(p: Pose, t: number) {
  const part = Math.floor(t/5);
  const local = t%5;
  const sink = ease(local/1.15);
  p.fade = Math.min(ease(local/.28),ease((5-local)/.32));
  p.ball = null;
  p.cue = ['Calf · heel down','Hamstring · hinge','Hips · low lunge'][part];
  const inhale = .012*sin(PI*local/2.5);
  if (part === 0) {
    p.ankles = [[-.12,.08,-.56],[.12,.08,.54]];
    const shift = .067*sink;
    p.hips = [0,.077 + Math.sqrt(.827**2-(.56+shift)**2),shift];
    p.lean = .14+.23*sink+inhale;
  } else if (part === 1) {
    p.ankles = [[-.11,.08,-.2],[.11,.098,.49]];
    p.pitch[1] = .72;
    p.hips = [0,.769-.057*sink,-.011-.06*sink];
    p.lean = .31+.69*sink+inhale;
  } else {
    p.ankles = [[-.12,.129,-.436],[.12,.08,.505]];
    p.pitch[0] = -.25;
    p.hips = [0,.57-.103*sink,.058*sink];
    p.lean = .087+inhale;
  }
  for (const s of sides) {
    const i = foot(s);
    p.hands[i] = part === 1 ? [s*.16,.7-.32*sink,.39] :
      add(p.hips,[s*.15,.012,.394]);
  }
}

// The facing side determines which visible boot makes the next contact.
export function poseAt(kind: Kind, seconds: number): Pose {
  const t = seconds % demos[kind].duration;
  const p: Pose = {
    hips: [0,.83,0], lean: .15, tilt: 0, twist: 0,
    ankles: [[-.16,.08,.075],[.16,.08,.075]],
    yaw: [-.08,.08], pitch: [0,0], hands: [[0,0,0],[0,0,0]],
    ball: [0,radius,0], spin: 0, cue: '', fade: 1, hit: 0, target: 0,
  };
  switch (kind) {
    case 'toeTaps': taps(p,t); break;
    case 'cuts': cuts(p,t); break;
    case 'wallPass': passing(p,t,false); break;
    case 'rapidFire': passing(p,t,true); break;
    case 'juggle': juggling(p,t); break;
    case 'cones': finish(p,t); break;
    case 'stretch': recovery(p,t); break;
  }
  return p;
}
