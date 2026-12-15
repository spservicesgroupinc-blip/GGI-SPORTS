import * as T from 'three';
import { group, logo, mat, mesh, oval, player, texture, vec } from '../soccer/athlete';
import type { rushEngine_ } from './rules';

export type Runner = ReturnType<typeof rushEngine_>['state'];
export const kits = [
  { name:'Blaze', color:'#ff7213', dark:'#c93505', hint:'' },
  { name:'Volt', color:'#f3fa30', dark:'#7db531', hint:'Run 75 m' },
  { name:'Ice', color:'#71faff', dark:'#0895d8', hint:'Run 200 m' },
  { name:'Orchid', color:'#ff86f9', dark:'#912dfe', hint:'Log Ball Mastery in Training' },
];
const {sin, cos, PI} = Math;
const TAU = 2*PI;

export type Gear = { boots:string; ball:string; stadium:string };
export const equipment = {
  boots: ['Volt','Ice white','Hot pink'],
  ball: ['Classic','Gold','Neon'],
  stadium: ['Club field','Night lights','Sunset arena']
};

function turf(stadium:string) {
  const map = texture(1024,1024,(c:CanvasRenderingContext2D)=>{
    for(let i=0;i<8;i++){
      const stripes=stadium==='Night lights'?['#086a69','#095957']:stadium==='Sunset arena'?['#669c42','#4a8739']:['#219566','#19835d'];
      c.fillStyle=stripes[i%2];
      c.fillRect(0,i*128,1024,128);
    }
    for(let i=0;i<70000;i++){
      c.fillStyle=i%2?'#e5ffb622':'#06142126';
      c.fillRect(Math.random()*1024,Math.random()*1024,1.1,3);
    }
    for(let i=0;i<5;i++){
      const lights=c.createRadialGradient(512,i*256,12,512,i*256,235);
      lights.addColorStop(0,stadium==='Night lights'?'#97efff50':stadium==='Sunset arena'?'#ffbf4529':'#eaffda0c');
      lights.addColorStop(1,'#ffffff00');
      c.fillStyle=lights;c.fillRect(0,0,1024,1024);
    }
    for (const sign of [-1,1]){
      const x=512+sign*127;
      c.fillStyle='#fffbe9df'; c.fillRect(x-2,0,4,1024);
      c.fillStyle='#e1f9e458';
      for(let y=0;y<1024;y+=64) c.fillRect(511+sign*40,y,2,22);
      c.fillStyle='#031f346b'; c.fillRect(x+sign*12,0,sign*380,1024);
      for(let y=0;y<1024;y+=512){
        c.save(); c.translate(x+sign*55,y+230); c.rotate(-sign*PI/2);
        logo(c,0,0,132); c.restore();
      }
    }
  });
  map.wrapT=T.RepeatWrapping;
  map.repeat.y=4;
  return map;
}

function makeBall(scene:T.Scene, trim:string, design:string) {
  // Assign pentagons by the nearest icosahedral vertex on the unit sphere.
  const g=(1+Math.sqrt(5))/2, normals:T.Vector3[]=[];
  for(const a of [-1,1]) for(const b of [-g,g])
    normals.push(vec(a,b,0).normalize(),vec(0,a,b).normalize(),vec(b,0,a).normalize());
  const map=texture(512,256,(c:CanvasRenderingContext2D)=>{
    const p=vec();
    for(let j=0;j<256;j++) for(let i=0;i<512;i++){
      const t=j*PI/256, a=i*TAU/512;
      p.set(-cos(a)*sin(t),cos(t),sin(a)*sin(t));
      let first=-2,second=-2;
      for(const n of normals){
        const d=n.dot(p);
        if(d>first){second=first;first=d;} else if(d>second) second=d;
      }
      const diff=first-second;
      c.fillStyle=diff>.29?'#0a1633':diff>.24?trim:diff<.014?'#778397':design==='Gold'?'#ffc234':design==='Neon'?'#c0ff33':'#fffdf7';
      c.fillRect(i,j,1,1);
    }
  });
  return mesh(scene,new T.SphereGeometry(.16,24,18),mat(0xffffff,{map}));
}

// Low-detail articulated opponents keep distant rows cheap on phones.
function opponent(scene:T.Scene, ghost=false) {
  const body=group(scene);
  const fabric=(color:number)=>ghost?new T.MeshBasicMaterial({color:0x6fffff,transparent:true,opacity:.44,depthWrite:false}):mat(color);
  const kit=fabric(0x215bff), ink=fabric(0x121833), white=fabric(0xffffff), skin=fabric(0xb46439);
  const jointGeo=new T.CapsuleGeometry(.069,.29,3,8);
  const trunk=mesh(body,new T.CylinderGeometry(.215,.155,.54,9),kit,0,1.06);
  trunk.rotation.x=.19;
  oval(body,ink,0,.79,0,.21,.15,.15);
  oval(body,skin,0,1.46,.1,.12,.15,.13);
  oval(body,ink,0,1.55,.095,.133,.09,.14);
  const limbs=[-1,1].map(sign=>{
    const arm=mesh(body,jointGeo,kit,sign*.31,1.17);
    const hand=mesh(body,jointGeo,skin,sign*.49,.98,.08);
    arm.rotation.z=sign*.8;hand.rotation.z=sign*1.1;hand.scale.set(.7,.8,.7);
    const thigh=mesh(body,jointGeo,ink,sign*.16,.61,.07);
    const leg=mesh(body,jointGeo,white,sign*.24,.27,.04);
    oval(body,ink,sign*.25,.068,.08,.09,.063,.16);
    thigh.rotation.z=sign*.35; thigh.rotation.x=-.4;
    leg.rotation.z=sign*.15;leg.rotation.x=.45;leg.scale.x=.79;
    return {arm,hand,thigh,leg,sign};
  });
  return {body, pose(time:number,shift:number){
    const f=sin(time*10);
    trunk.rotation.z=-shift*.2+.06*f;
    for(const {arm,hand,thigh,leg,sign} of limbs){
      arm.rotation.x=hand.rotation.x=f*sign*.32;
      thigh.position.z=.07+sign*f*.065;
      leg.rotation.x=.43+sign*f*.2;
    }
  }};
}

function pose(s:Runner) {
  const phase=PI*s.steps, lean=s.dx/.142;
  const sides=[-1,1];
  const feint=s.boost ? sin(PI*s.boost/52) : 0;
  const kick=s.boost && s.skill===1 ? feint : 0;
  const ankles=sides.map((sign,i)=>{
    const a=phase+i*PI;
    // Heel rises during recovery. The foot travels backwards through stance.
    const lift=Math.max(0,-sin(a));
    return [sign*.105+.05*cos(a), .086+.39*lift*lift+.12*kick, .334*cos(a)-.1*lift];
  });
  return {
    hips:[0,.784+.055*cos(2*phase)-.06*Math.abs(lean),0],
    lean:.18+(s.boost?.15:0), twist:.25*sin(phase), tilt:lean*.29,
    ankles, pitch:sides.map(sign=>Math.max(0,sign*sin(phase))*.92),
    yaw:sides.map(sign=>sign*.085+lean*.25),
    hands:sides.map(sign=>[sign*(.28+Math.abs(lean)*.15),1+.19*sign*cos(phase),.15+sign*.3*cos(phase)]),
    ball:[s.ballX-s.x,.15,s.lead]
  };
}

export function buildPitch(canvas:HTMLCanvasElement,kit:number,number:number,reduce:boolean,gear:Gear) {
  const renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(76,1,.1,96);
  const sun=new T.DirectionalLight(0xffecd7,2.05);
  sun.position.set(-4,6,4);
  const rim=new T.DirectionalLight(0x8bcaff,3.1);
  rim.position.set(3,3,-6);
  scene.add(new T.HemisphereLight(0xf0faff,0x99baae,1.74),sun,rim);
  scene.fog=new T.Fog(0x96dbdf,18,63);
  const map=turf(gear.stadium);
  if(gear.stadium==='Sunset arena') sun.color.set(0xffb455);
  if(gear.stadium==='Night lights') rim.intensity=5;
  const floor=mesh(scene,new T.PlaneGeometry(20,80),new T.MeshBasicMaterial({map}),0,0,-32);
  floor.rotation.x=-PI/2;
  const outfield=mesh(scene,new T.PlaneGeometry(110,80),new T.MeshBasicMaterial({color:0x094b43}),0,-.012,-32);
  outfield.rotation.x=-PI/2;
  const runner=group(scene);
  const boots=gear.boots==='Ice white'?'#fffdf7':gear.boots==='Hot pink'?'#ff1680':'#d2f71f';
  const animate=player(runner,{...kits[kit],number,runner:true,boots});
  const ball=makeBall(scene,kits[kit].color,gear.ball);
  const shade=texture(64,64,(c:CanvasRenderingContext2D)=>{
    const g=c.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#031021cb');g.addColorStop(.48,'#0310218c');g.addColorStop(1,'#03102100');
    c.fillStyle=g;c.fillRect(0,0,64,64);
  });
  const shadowMat=new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false});
  function shadow(w:number,h:number) {
    const o=mesh(scene,new T.PlaneGeometry(w,h),shadowMat);
    o.rotation.x=-PI/2;
    return o;
  }
  const feet=shadow(1.14,1.53), spot=shadow(.52,.5);
  const coneBase=new T.BoxGeometry(.6,.075,.6);
  const orange=mat(0xff5009), white=mat(0xfffcda);
  const cones=Array.from({length:14},()=>{
    const base=group(scene);
    mesh(base,coneBase,orange,0,.046);
    mesh(base,new T.CylinderGeometry(.05,.252,.72,14),orange,0,.44);
    mesh(base,new T.CylinderGeometry(.124,.16,.124,14),white,0,.49);
    return base;
  });
  const rivals=Array.from({length:5},()=>opponent(scene));
  const ghost=opponent(scene,true);
  const marks=cones.map(()=>shadow(1.1,.93));
  const ring=mesh(scene,new T.RingGeometry(.45,.49,40),new T.MeshBasicMaterial({color:0xffdb56}));
  ring.rotation.x=-PI/2;
  function resize() {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h) return;
    const scale=Math.min(window.devicePixelRatio,1.75,960/w,1600/h);
    renderer.setSize(w*scale,h*scale,false);
    camera.aspect=w/h;
    camera.fov=Math.max(70,Math.min(87,76*.47/camera.aspect));
    camera.updateProjectionMatrix();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);resize();

  function render(s:Runner, rival?:Runner){
    const t=s.tick/60;
    const turn=s.dx/.142, action=1-s.boost/52;
    const wave=s.boost?sin(PI*action):0;
    const jump=s.skill===1?wave:0;
    const spin=s.skill===2?TAU*action:0;
    const cut=s.skill===3?sin(action*TAU)*wave:wave;
    camera.position.set(s.x*.46,5.15,1.88+(reduce?0:wave*.25));
    camera.rotation.x=-.853;
    map.offset.y=(s.distance%20)/20;
    runner.position.set(s.x+cut*.36,jump*.46,0);
    runner.rotation.y=PI-turn*.29+spin;
    animate(pose(s),t);
    feet.position.set(runner.position.x+.085,.014,-.09);
    const bounce=Math.abs(sin(PI*s.steps/3));
    ball.position.set(s.ballX,.165+.064*bounce+jump*1.84,-s.lead);
    ball.rotation.set(-(s.distance+s.lead)/.16,turn*.34,0);
    spot.position.set(ball.position.x,.016,-s.lead);
    ring.visible=!!s.boost;
    ring.position.set(s.x,.023,0);
    ghost.body.visible=!!rival&&!rival.hit&&Math.abs(rival.distance-s.distance)<30;
    if (ghost.body.visible && rival) {
      ghost.body.position.set(rival.x,0,s.distance-rival.distance);
      ghost.body.rotation.y=PI;
      ghost.pose(t,rival.dx);
    }
    let ci=0,di=0,mi=0;
    for (const ob of s.obstacles){
      const z=s.distance-ob.z;
      if(z < -35 || z>3) continue;
      let obj;
      if(ob.defender){
        const d=rivals[di++];
        d.pose(t,ob.slide);
        const lunge=Math.max(0,1-Math.abs(z+.6)/2);
        d.body.rotation.x=.22*lunge;
        obj=d.body;
      } else obj=cones[ci++];
      obj.position.set(ob.x,0,z);
      obj.rotation.z=ob.beaten?Math.min(1.45,Math.max(0,z+1.2)):0;
      marks[mi++].position.set(ob.x+.08,.012,z);
    }
    cones.forEach((o,i)=>o.visible=i<ci);
    rivals.forEach((d,i)=>d.body.visible=i<di);
    marks.forEach((o,i)=>o.visible=i<mi);
    renderer.render(scene,camera);
  }
  return {render,dispose(){
    observer.disconnect();
    const used=new Set<T.Material>();
    scene.traverse(o=>{
      if(!(o instanceof T.Mesh)) return;
      o.geometry.dispose();
      if(o instanceof T.InstancedMesh) o.dispose();
      if(!used.has(o.material)){
        o.material.map?.dispose();o.material.dispose();used.add(o.material);
      }
    });
    renderer.dispose();
  }};
}
