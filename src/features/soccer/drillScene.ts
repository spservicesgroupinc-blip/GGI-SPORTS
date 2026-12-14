import { add, joint, mix, mul, poseAt, radius, sub, type Kind, type V } from './drillMotion';
import { logoPaths } from '../../clubLogo';

type Paint = string | CanvasGradient;
type Point = [number, number];
type Palette = [string, string, string];
type Camera = { angle: number; elevation: number; scale: number; base: number; center: number };
const { sin, cos, PI, atan2 } = Math;
const wallView = { angle: 1.27, elevation: .19, scale: 85, base: 143, center: 50 };
const front = { angle: .18, elevation: .24, scale: 89, base: 171, center: 174 };
const cameras: Record<Kind, Camera> = {
  toeTaps: front,
  juggle: { ...front, angle: .39 },
  cuts: { ...front, angle: -.13, elevation: .49, base: 150, scale: 87, center: 180 },
  cones: { angle: PI-.2, elevation: .206, scale: 78, base: 150, center: 135 },
  rapidFire: { ...wallView, angle: 1.145 },
  wallPass: wallView,
  stretch: { angle: 1.2, elevation: .21, scale: 100, base: 164, center: 166 },
};
const jersey: Palette = ['#ffb132','#ff6614','#bb2d0e'];
const dark: Palette = ['#344661','#172034','#080e20'];
const sock: Palette = ['#ffffff','#e5edf7','#8da9c4'];
const boot: Palette = ['#fff889','#c7f13c','#639b12'];
const skin: Palette = ['#de8a52','#ac572f','#552326'];

export const width = 360, height = 194;
const TAU = PI*2;

// Orthographic framing with a mild perspective falloff. The camera stays
// fixed during a rep so the feet, ball and targets share a ground plane.
export function createScene(canvas: HTMLCanvasElement, kind: Kind) {
  const ctx = canvas.getContext('2d')!;
  const { angle, elevation, scale, base, center } = cameras[kind];
  const ca = cos(angle), sa = sin(angle), ce = cos(elevation), se = sin(elevation);
  const depth = ([x,y,z]: V) => (z*ca-x*sa)*ce+y*se;
  const size = (v: V) => scale / (1-depth(v)/13);
  const screen = (v: V): Point => [center+size(v)*(v[0]*ca+v[2]*sa),
    base+size(v)*((v[2]*ca-v[0]*sa)*se-v[1]*ce)];
  const factor = canvas.width / width;
  ctx.setTransform(factor,0,0,factor,0,0);

  const badge = logoPaths.map(part => ({ ...part, shape: new Path2D(part.path) }));
  function drawBadge(x: number, y: number, w: number) {
    ctx.save();
    ctx.translate(x-w/2,y-w*29/152);
    ctx.scale(w/152,w/152);
    ctx.transform(1,0,-.225,1,14.5,0);
    for (const { x: offset, color, shape } of badge) {
      ctx.fillStyle = color === 'currentColor' ? '#fffaf0' : color;
      ctx.translate(offset,0);
      ctx.fill(shape);
      ctx.translate(-offset,0);
    }
    ctx.restore();
  }

  function oval([x,y]: Point, rx: number, ry: number, color: Paint, rotation = 0) {
    ctx.beginPath();
    ctx.ellipse(x,y,rx,ry,rotation,0,TAU);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function polygon(points: Point[], color: Paint) {
    ctx.beginPath();
    for (const [x,y] of points) ctx.lineTo(x,y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  function line(a: Point, b: Point, color: Paint, w: number) {
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  function gradient(a: Point, b: Point, ...colors: string[]) {
    const g = ctx.createLinearGradient(...a,...b);
    colors.forEach((c,i) => g.addColorStop(i/(colors.length-1), c));
    return g;
  }
  function disk(v: V, r: number, color: Paint) {
    const w = r*size(v);
    oval(screen(v),w,w,color);
  }
  function limb(a: V, b: V, r1: number, r2: number, colors: Palette) {
    const A = screen(a), B = screen(b);
    const w1 = size(a)*r1, w2 = size(b)*r2;
    const theta = atan2(B[1]-A[1],B[0]-A[0]);
    const nx = -sin(theta), ny = cos(theta);
    const offset = (p: Point,w: number): Point => [p[0]+nx*w,p[1]+ny*w];
    const sign = nx + .4*ny > 0 ? 1 : -1;
    const fill = gradient(offset(A,-w1*sign),offset(A,w1*sign),...colors);
    oval(A,w1,w1,fill);
    polygon([offset(A,w1),offset(B,w2),offset(B,-w2),offset(A,-w1)],fill);
    oval(B,w2,w2,fill);
  }
  function shadow(v: V, r: number, intensity: number) {
    const [x,y,z] = v;
    const at: V = [x,0,z];
    const w = r*size(at)*(1+y*.32);
    ctx.save();
    ctx.globalAlpha *= intensity/(1+y*2);
    oval(screen(at),w,w*.32,'#031b23');
    ctx.restore();
  }
  function cone(v: V) {
    const [x,y] = screen(v), s = size(v)*.12;
    shadow(v,.17,.43);
    oval([x,y],s,s*.26,'#b23b12');
    oval([x,y-s*.13],s,s*.23,'#ff9d19');
    polygon([[x-s*.76,y],[x-s*.16,y-1.51*s],[x+s*.16,y-1.51*s],[x+s*.76,y]],gradient([x-s,y],[x+s,y],'#ffdf4a','#ff7c00','#bc3105'));
    polygon([[x-s*.51,y-.63*s],[x-s*.39,y-.94*s],[x+s*.39,y-.94*s],[x+s*.51,y-.63*s]],'#fff4ca');
  }

  function stadium() {
    let seed = 45;
    function random() { seed = seed*16807%2147483647; return seed/2147483647; }
    const horizon = kind === 'cones' ? 46 : kind === 'cuts' ? 44 : 80;
    ctx.fillStyle = gradient([0,0],[0,horizon],'#71bce5','#e5f4fa','#fff8dd');
    ctx.fillRect(0,0,width,horizon);
    for(let i=0;i<42;i++) {
      const x = random()*width;
      const y = random()*horizon*.45;
      oval([x,y],random()*42,random()*3,'#ffffff33');
    }
    for(const x of [37,306]) {
      const y = horizon-62;
      line([x,horizon],[x,y],'#586a7e',2);
      ctx.fillStyle = '#354962';
      ctx.fillRect(x-14,y-5,28,12);
      for(let i=0;i<12;i++) oval([x-11+(i%6)*4.4,y-1.7+Math.floor(i/6)*5.2],1.65,1.65,'#fffde9');
    }
    for(let i=0;i<100;i++) {
      const x = random()*width;
      oval([x,horizon-14-random()*12],12,random()*13+5,i%2 ? '#517882' : '#649695');
    }
    // Shaded seating, roof fascia, railings and pitch-side club banners.
    for (const x of [-5,245]) {
      const sign = x < 0 ? 1 : -1;
      const edge = x+60+sign*60;
      polygon([[x,horizon-35-sign*5],[x+120,horizon-35+sign*5],[x+120,horizon],[x,horizon]],'#233447');
      line([x,horizon-35-sign*5],[x+120,horizon-35+sign*5],'#f5faf7',2.6);
      for (let i=0;i<440;i++) {
        const px = x+random()*120;
        oval([px,horizon-12-random()*14],1.05,1.1,['#eae6d485','#eb722fcb','#8bb1c38c'][i%3]);
      }
      line([edge,horizon],[edge,horizon-29],'#8294a0',1.4);
    }
    for (let x=0;x<width;x+=22) line([x,horizon-23],[x,horizon],'#273f4b78',.85);
    line([0,horizon-22],[width,horizon-22],'#243c5060',1);
    ctx.fillStyle = '#142236';
    ctx.fillRect(0,horizon-12,width,12);
    ctx.font = 'italic 900 8px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let x=-8;x<width;x+=72) {
      drawBadge(x+13,horizon-6,23);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('SPORTS',x+48,horizon-3);
    }
    ctx.fillStyle = gradient([0,horizon],[0,194],'#75af78','#409065','#206a51');
    ctx.fillRect(0,horizon,width,height-horizon);
    for (let i=-6;i<6;i+=2) polygon([[164+i*19,horizon],[183+i*19,horizon],[279+i*115,194],[164+i*115,194]],'#bbee9223');
    for (let i=0;i<6500;i++) {
      const x = random()*width, y = horizon+random()*(height-horizon);
      ctx.fillStyle = i%2 ? '#ecffa92c' : '#123f3429';
      ctx.fillRect(x,y,.25+random(),.25+random()*(y-horizon)*.012);
    }
    line([0,horizon+7],[360,horizon+7],'#ffffff94',1.4);
    if (kind !== 'cones') {
      line([0,145],[98,horizon+7],'#ffffff88',1.6);
      line([360,145],[262,horizon+7],'#ffffff88',1.6);
      for (let x=0;x<360;x+=21) line([x,189],[x+12,189],'#f6ffe27a',1.5);
    }
    if (kind === 'wallPass' || kind === 'rapidFire') {
      const a: V = [-.97,0,3.12], b: V = [.97,0,3.12], top: V = [0,1.44,0];
      const wall = [screen(a),screen(b),screen(add(b,top)),screen(add(a,top))];
      const side = [screen(add(a,[0,0,.12])),screen(add(a,[0,1.44,.12]))];
      polygon([wall[0],wall[3],side[1],side[0]],'#172137');
      polygon(wall,gradient(wall[3],wall[0],'#63778c','#364b66'));
      for(let i=0;i<=8;i++) {
        const offset: V = [0,.18*i,0];
        line(screen(add(a,offset)),screen(add(b,offset)),'#101c3355',.9);
      }
      for(const y of [.04,.44]) line(screen(add(a,[0,y,0])),screen(add(b,[0,y,0])),'#ff8a28',2.4);
      line(wall[0],wall[3],'#8598ad',1.5);
      line(wall[3],wall[2],'#e4edf1',2);
    } else if (kind === 'cones') {
      const net = (x: number,y: number,z=4.78) => screen([x,y,z]);
      polygon([net(-1.7,0),net(1.7,0),net(1.7,1.32),net(-1.7,1.32)],'#15394e64');
      for(let i=0;i<=24;i++) {
        const x=(i-12)*1.7/12;
        line(net(x,0,5.3),net(x,1.32,5.1),'#ffffff8e',.76);
      }
      for(let i=0;i<=10;i++) {
        const y=i*.132;
        line(net(-1.7,y,5.3-i*.02),net(1.7,y,5.3-i*.02),'#ffffff8e',.76);
      }
      line(net(-3.7,0),net(4,0),'#efffdfb0',2);
      for(const s of [-1,1]) {
        line(net(s*1.7,0),net(s*1.7,1.32),'#fffdf6',3.6);
        cone([s*1.62,0,4.68]);
      }
      line(net(-1.7,1.32),net(1.7,1.32),'white',4);
    } else if (kind === 'stretch') {
      polygon([screen([-.43,0,-1.15]),screen([.43,0,-1.15]),screen([.43,0,1.24]),screen([-.43,0,1.24])],'#16385e');
    } else {
      const x = kind === 'cuts' ? 1.03 : 1.14;
      for (const s of [-1,1]) cone([s*x,0,kind === 'cuts' ? .19 : -.22]);
    }
  }

  stadium();
  const background = document.createElement('canvas');
  background.width = canvas.width;
  background.height = canvas.height;
  background.getContext('2d')!.drawImage(canvas,0,0);

  function football(v: V, spin: number) {
    const [x,y] = screen(v), r = radius*size(v);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(spin*(sa < -.1 || kind === 'toeTaps' ? -1 : 1));
    oval([0,0],r,r,'#fff');
    ctx.clip();
    function panel(x: number,y: number,w: number, a: number) {
      const points = Array.from({length:5},(_,i): Point =>
        [x+w*cos(a+TAU*i/5),y+w*sin(a+TAU*i/5)]);
      polygon(points,'#152036');
      return points;
    }
    const middle = panel(0,0,.39*r,-PI/2);
    middle.forEach(([px,py],i) => {
      line([px,py],[px*2.26,py*2.26],'#22314d',.59);
      panel(px*2.61,py*2.61,.365*r,PI/2+TAU*i/5);
    });
    ctx.rotate(-spin*(sa < -.1 || kind === 'toeTaps' ? -1 : 1));
    const light = ctx.createRadialGradient(-r*.38,-r*.46,r*.03,0,0,r);
    light.addColorStop(0,'#ffffff50');
    light.addColorStop(.6,'#c6d8ff00');
    light.addColorStop(1,'#07234c7d');
    oval([0,0],r,r,light);
    ctx.restore();
  }

  return (seconds: number) => {
    const p = poseAt(kind, seconds);
    ctx.drawImage(background,0,0,width,height);
    ctx.save();
    ctx.globalAlpha = p.fade;
    ctx.lineCap = 'round';
    const parts: { z: number; paint: () => void }[] = [];
    const layer = (z: number,paint: () => void) => parts.push({z,paint});
    const body = p.hips;
    const across: V = [cos(p.twist),0,-sin(p.twist)];
    const up: V = [sin(p.tilt),cos(p.lean)*cos(p.tilt),sin(p.lean)];
    const chest = add(body,mul(up,.433));
    const neck = add(body,mul(up,.523));
    const head = add(neck,[0,.134,.067]);
    const facing = cos(angle+p.twist);
    const sideView = sin(angle+p.twist);
    const ground = screen([body[0],0,body[2]]);
    oval(ground,.48*scale,.097*scale,'#12302d55');
    oval([ground[0]+22,ground[1]-4],.62*scale,.072*scale,'#15372c42',-.12);
    if (p.ball) {
      const ball = p.ball;
      shadow(ball,.158,.8);
      layer(depth(ball),() => football(ball,p.spin));
      if (p.hit > 0) {
        const [x,y] = screen(ball);
        ctx.strokeStyle = 'rgba(255,235,130,'+p.hit+')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x,y,size(ball)*(.16+.12*(1-p.hit)),0,TAU);
        ctx.stroke();
      }
    }
    if (p.target) {
      const at = screen([1.35*p.target,.24,4.78]);
      ctx.strokeStyle = '#ffe460';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(...at,12+p.hit*3,0,TAU);
      ctx.stroke();
    }
    const trunk = depth(mix(body,chest,.5));
    layer(trunk, () => {
      limb(add(body,[0,-.023,0]),add(body,mul(up,.126)),.144,.138,dark);
      limb(add(body,mul(up,.109)),chest,.144,.172,jersey);
      const [x,y] = screen(mix(chest,body,.42));
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(atan2(screen(chest)[0]-screen(body)[0],screen(body)[1]-screen(chest)[1]));
      ctx.scale(Math.max(.28,Math.abs(facing)),1);
      ctx.textAlign = 'center';
      ctx.font = '900 '+Math.round(scale*(facing < 0 ? .195 : .134))+'px system-ui, sans-serif';
      ctx.fillStyle = '#122039';
      ctx.fillText('10',0,scale*.083);
      ctx.fillRect(-scale*.093,-scale*.136,scale*.186,scale*.08);
      drawBadge(0,-scale*.096,scale*.155);
      ctx.restore();
      disk(add(chest,mul(up,.062)),.087,'#172034');
      limb(neck,add(chest,mul(up,.075)),.064,.06,skin);
    });

    for (const s of [-1,1]) {
      const i = s < 0 ? 0 : 1;
      const hip = add(body,mul(across,s*.092));
      const ankle = p.ankles[i];
      const knee = joint(hip,ankle,[.19*s,0,1],.416,.411);
      const yaw = p.yaw[i], pitch = p.pitch[i];
      const toe = add(ankle,[sin(yaw)*.154,-.038+sin(pitch)*.155,cos(yaw)*.154*cos(pitch)]);
      const heel = add(ankle,[-.04*sin(yaw),-.037,-.04*cos(yaw)]);
      shadow(ankle,.137,.68);
      shadow(toe,.105,.53);
      layer(depth(mix(hip,knee,.55)), () => {
        limb(hip,knee,.093,.062,skin);
        const hem = mix(hip,knee,.555);
        limb(hip,hem,.101,.092,dark);
        const trim: V = [s*.065,.014,.052];
        line(screen(add(hip,trim)),screen(add(hem,trim)),'#f87b23',1.7);
      });
      layer(depth(mix(knee,ankle,.55)), () => {
        limb(knee,ankle,.059,.037,skin);
        const top = mix(knee,ankle,.237);
        limb(top,ankle,.064,.037,sock);
        for(const u of [.21,.29]) {
          const [x,y] = screen(mix(knee,ankle,u));
          const [kx,ky] = screen(knee), [ax,ay] = screen(ankle);
          const a = atan2(ay-ky,ax-kx);
          oval([x,y],size(top)*.064,1.48,u === .21 ? '#1b2a45' : '#ff6a1a',a+PI/2);
        }
      });
      layer(depth(mix(heel,toe,.54))+.014, () => {
        const sole: V = [0,-.021,0];
        limb(add(heel,sole),add(toe,sole),.042,.037,dark);
        limb(heel,toe,.051,.042,boot);
        line(screen(add(heel,[0,.01,0])),screen(mix(heel,toe,.6)),'#192440',1.9);
        const laces = mix(ankle,toe,.5);
        for(const offset of [-.023,.013]) {
          const middle = add(laces,[0,.031,offset]);
          line(screen(add(middle,[-.031,0,0])),screen(add(middle,[.031,0,0])),'#142135',1.2);
        }
      });
      const shoulder = add(chest,mul(across,s*.171));
      const hand = p.hands[i];
      const elbow = joint(shoulder, hand,[s*.52,-.24,-1],.296,.3);
      const near = -s*sideView;
      layer(trunk+near*.24, () => {
        limb(shoulder,elbow,.064,.046,skin);
        const cuff = mix(shoulder,elbow,.466);
        limb(shoulder,cuff,.081,.072,jersey);
        line(screen(add(shoulder,[0,.061,0])),screen(add(cuff,[s*.05,.032,0])),'#ffe1a6',1.85);
      });
      layer(Math.max(depth(elbow),depth(hand))+.025, () => {
        limb(elbow,hand,.051,.032,skin);
        disk(hand,.05,skin[1]);
        disk(add(hand,[s*-.027,.009,.027]),.024,skin[0]);
      });
    }
    layer(depth(head)+.023, () => {
      const [x,y] = screen(head), r = size(head)*.126;
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(-p.tilt + p.lean*.45*sideView);
      ctx.scale(r,r);
      oval([0,0],.98,1.15,gradient([-1,-.6],[1,.55],...skin));
      const hair = gradient([-.7,-1.3],[.25,.19],'#503129','#251b21','#141322');
      if (facing > -.22) {
        for (const s of [-1,1]) {
          const eye = sideView*.62+s*facing*.415;
          if (Math.abs(eye) > .95 || (facing < .4 && s*sideView>0)) continue;
          oval([eye,.146],.09,.12,'#1b1722');
          line([eye-.13,-.04],[eye+.126,-.06+s*.039],'#311c1d',.082);
        }
        oval([.908*sideView,.365],.154,.105,'#c27848');
        line([sideView*.73-.16,.65],[sideView*.73+.14,.65],'#60291f',.075);
      }
      oval([-.16*sideView,facing < -.22 ? -.112 : -.71],1.039,facing < -.22 ? 1.2 : .786,hair);
      for(let j=0;j<12;j++) {
        const a = PI*(j/11-.5);
        oval([.92*sin(a)-sideView*.11,-.52-.77*cos(a)],.24+.042*sin(j*3),.27,hair);
      }
      if(Math.abs(sideView)>.33) oval([-.42*sideView,.155],.186,.223,skin[1]);
      ctx.restore();
    });
    parts.sort((a,b) => a.z-b.z).forEach(part => part.paint());
    ctx.restore();
    return p.cue;
  };
}
