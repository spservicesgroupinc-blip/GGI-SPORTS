import * as T from 'three';
import { group, mat, mesh, player, texture, vec } from '../soccer/athlete';
import { ballAt, clamp, flightTime, goal, kits, type Turn } from './rules';

const { PI, sin, cos } = Math;
const white = 0xf9fbff;
const fieldWidth = 8.42;
const at = (x:number,y:number,z:number) => {
  const depth=13.6/(13.6-z);
  return [.5+x*depth/fieldWidth,.36+(1.22-y)*depth*.8/fieldWidth,depth/fieldWidth];
};

// Set the body at the reach point just before the ball crosses the line.
// The hands extend towards the target while the feet trail the leading hip.
function movement(turn: Turn | null, time: number, clock: number) {
  const t = turn ? time / flightTime(turn.shot) : 0;
  const side = turn && turn.dive >= 0 ? turn.dive-1 : 0;
  const active = !!turn && turn.dive >= 0;
  const high = (turn?.shot?.[0] ?? 0) < 3;
  const launch = Math.max(.18, (turn?.reactionAt ?? 0)/flightTime(turn?.shot ?? null));
  const leap = active ? clamp((t-launch)/(.99-launch)) : 0;
  const reach = leap*leap*(3-2*leap);
  const fall = clamp((t-1)*1.51);
  const wave = 1-reach;
  const crouch = t < .3 ? sin(PI*t/.3)*.10 : 0;
  const x = side * (1.46*reach + .21*fall) + .055*sin(clock*3)*wave;
  const peak = side ? high ? 1.42 : .52 : high ? .99 : .46;
  const y = Math.max(side ? .19 : .43, .737*wave+peak*reach - crouch + .17*sin(PI*leap)
    + .022*sin(clock*5)*wave - (side ? 1.34 : .32)*fall*fall);
  const angle = -side*((high ? 1.12 : 1.56)*reach+(high ? .48 : .06)*fall);
  return {x,y,angle,side,reach,fall,wave,high};
}

function disposeTree(obj:T.Object3D) {
  const used = new Set<T.Material>();
  obj.traverse(child => {
    if (!(child instanceof T.Mesh)) return;
    child.geometry.dispose();
    if (child instanceof T.InstancedMesh) child.dispose();
    const material = child.material;
    if (!used.has(material)) {
      material.map?.dispose();
      material.dispose();
      used.add(material);
    }
  });
}

export type Draw = (turn: Turn|null, time:number, clock:number, kit:number, emptyNet:boolean) => void;
export function stadium(canvas: HTMLCanvasElement, fallback=false) {
  if (fallback) return canvasStadium(canvas);
  const gl = canvas.getContext('webgl2', { antialias:true,alpha:true });
  if (!gl) return canvasStadium(canvas);
  const renderer = new T.WebGLRenderer({ canvas, context:gl, alpha:true, antialias:true });
  renderer.setSize(720,900,false);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(2*Math.atan(fieldWidth/.8/27.2)*180/PI,.8,.1,30);
  camera.position.set(0,1.22,13.6);
  camera.projectionMatrix.elements[9]=-.28;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  const key = new T.DirectionalLight(0xfff4e4,2.35);
  key.position.set(-4,6,4);
  const rim = new T.DirectionalLight(0x8adfff,5);
  rim.position.set(3,4,-3);
  scene.add(new T.HemisphereLight(0xe4f4ff,0x92ac9f,1.69),key,rim);

  const posts = mat(white);
  const pole = (x:number,y:number,length:number,across=false)=>{
    const tube = mesh(scene,new T.CylinderGeometry(.055,.055,length,12),posts,x,y,0);
    if (across) tube.rotation.z=PI/2;
  };
  pole(-3.66,1.22,2.44); pole(3.66,1.22,2.44); pole(0,2.44,7.43,true);
  const paint=new T.MeshBasicMaterial({color:white,transparent:true,opacity:.73});
  function marking(w:number,d:number,z:number) {
    mesh(scene,new T.PlaneGeometry(w,d),paint,0,.003,z).rotation.x=-PI/2;
  }
  marking(13,.1,0); marking(16,.1,5.5);
  mesh(scene,new T.CircleGeometry(.18,32),paint,0,.003,10.6).rotation.x=-PI/2;
  const netTex=texture(1024,512,(c:CanvasRenderingContext2D)=>{
    c.fillStyle='#ffffffd8';
    for(let i=0;i<=1024;i+=24) {c.fillRect(i,0,2.8,512); c.fillRect(0,i,1024,3.7);}
  });
  const net=new T.MeshBasicMaterial({map:netTex,transparent:true,side:T.DoubleSide,opacity:.69,depthWrite:false});
  const netGeo=new T.PlaneGeometry(7.32,2.44,30,12);
  const back=mesh(scene,netGeo,net,0,1.22,-.76);
  const corners = new T.MeshBasicMaterial({map:netTex.clone(),transparent:true,opacity:.6,side:T.DoubleSide});
  corners.map!.repeat.x=.11;
  corners.map!.needsUpdate=true;
  for(const side of [-1,1]) mesh(scene,new T.PlaneGeometry(.76,2.44),corners,side*3.66,1.22,-.38).rotation.y=PI/2;
  const shadeMap=texture(128,128,(c:CanvasRenderingContext2D)=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#000d1eff');g.addColorStop(.5,'#00102086');g.addColorStop(1,'#00102000');
    c.fillStyle=g; c.fillRect(0,0,128,128);
  });
  function shadow(w:number,d:number) {
    const sm = new T.MeshBasicMaterial({map:shadeMap,transparent:true,depthWrite:false});
    const shape=mesh(scene,new T.PlaneGeometry(w,d),sm);
    shape.rotation.x=-PI/2;
    return (x:number,z:number,height:number)=>{
      shape.position.set(x,.012,z);
      sm.opacity=.86/(1+height*1.75);
    };
  }
  const feet=shadow(1.74,.83), spot=shadow(.51,.42);
  const orb=group(scene);
  const ballMaterial = mat(white,{roughness:.44});
  mesh(orb,new T.SphereGeometry(.126,36,24),ballMaterial);
  // The twelve icosahedral directions carry the dark pentagonal panels.
  const patch=mat(0x0b1729);
  const trim=mat(0xff6611);
  const g=(1+Math.sqrt(5))/2;
  for(const a of [-1,1]) for(const b of [-g,g]) {
    for(const axis of [vec(a,b,0),vec(0,a,b),vec(b,0,a)]) {
      axis.normalize();
      const panel=group(orb);
      panel.quaternion.setFromUnitVectors(vec(0,0,1),axis);
      for(const [size,color] of [[.058,trim],[.05,patch]] as const) {
        const geometry=new T.CircleGeometry(size,5);
        const pos=geometry.attributes.position;
        for(let i=0;i<pos.count;i++){
          const x=pos.getX(i),y=pos.getY(i);
          pos.setZ(i,Math.sqrt(.131**2-x*x-y*y)+(color===patch?.001:0));
        }
        mesh(panel,geometry,color);
      }
    }
  }
  // Reuse rigs through the whole shootout, including slow-motion replays.
  const rigs = new Map<number,{goalie:T.Group;animate:ReturnType<typeof player>}>();
  const draw: Draw = (turn,time,clock,kit,emptyNet)=>{
    let rig=rigs.get(kit);
    if (!rig) {
      const goalie=group(scene);
      rig={goalie,animate:player(goalie,kits[kit])};
      rigs.set(kit,rig);
    }
    rigs.forEach(item=>{item.goalie.visible=!emptyNet&&item===rig;});
    const {goalie,animate}=rig;
    const {x,y,angle,reach,side,wave,high}=movement(turn,time,clock);
    goalie.position.set(x,y,.27);
    goalie.rotation.z=angle;
    const arms=[-1,1].map(s=>[s*(.5*wave+.127*reach),.02*wave+(side||high?1.0:.09)*reach+.045*sin(clock*4)*wave,
      .22+.115*reach]);
    const ankles=[-1,1].map(s=>[s*(.34*wave+.125*reach),(.08-y)*wave-(.747+.048*s)*reach,-.07-.21*reach]);
    animate({hips:[0,0,0],tilt:0,lean:.22*wave+.04,twist:0,ankles,hands:arms,yaw:[-.24,.24],pitch:[0,0]},clock);
    feet(x,.27,emptyNet?1e6:Math.max(0,y-.71));
    const shot=turn?.shot;
    const saved=!!turn && !goal(turn);
    const {x:bx,y:by,z:bz}=shot ? ballAt(shot,saved,time) : {x:0,y:.126,z:10.6};
    orb.position.set(bx,by,bz);
    orb.rotation.set(.2-(10.6-bz)*3.8,.5+(shot ? time*(shot[1]-2)*6 : 0),.25-bx*2);
    spot(bx,bz,by-.125);
    const ripple=shot && !saved ? .38*sin(PI*clamp((time-flightTime(shot))/.41)) : 0;
    const position=back.geometry.attributes.position;
    if (ripple>0 || back.userData.moved) {
      for(let i=0;i<position.count;i++){
        const dist=(position.getX(i)-bx)**2+(position.getY(i)+1.22-by)**2;
        position.setZ(i,-ripple*Math.exp(-dist*2));
      }
      position.needsUpdate=true;
      back.userData.moved=ripple>0;
    }
    renderer.render(scene,camera);
  };
  return { draw, dispose(){disposeTree(scene);renderer.dispose();} };
}

// Keep rules, trajectory and timing identical on phones without WebGL.
function canvasStadium(canvas: HTMLCanvasElement) {
  const c=canvas.getContext('2d')!;
  canvas.width=720; canvas.height=900;
  const draw: Draw=(turn,t,clock,kit,emptyNet)=>{
    c.clearRect(0,0,720,900);
    c.strokeStyle='rgba(255,255,255,.45)'; c.lineWidth=1;
    c.beginPath();
    for(let x=47;x<=674;x+=14){c.moveTo(x,220); c.lineTo(x,428);}
    for(let y=220;y<=428;y+=13){c.moveTo(47,y); c.lineTo(673,y);}
    c.stroke(); c.strokeStyle='white'; c.lineWidth=8; c.strokeRect(47,220,626,208);
    const m=movement(turn,t,clock);
    c.save(); if(emptyNet)c.globalAlpha=0;
    c.translate(360+m.x*86,428-m.y*86); c.rotate(m.angle);
    c.lineCap='round';
    for(const side of [-1,1]){
      c.beginPath(); c.moveTo(side*9,0); c.lineTo(side*25,55); c.lineWidth=15;c.strokeStyle='#122542';c.stroke();
      c.beginPath(); c.moveTo(side*12,-31); c.lineTo(side*(45-34*m.reach),-5-82*m.reach);
      c.lineWidth=11;c.strokeStyle=kits[kit].color;c.stroke();
      c.fillStyle='white';c.beginPath();c.arc(side*(45-34*m.reach),-5-82*m.reach,7,0,PI*2);c.fill();
    }
    c.fillStyle=kits[kit].color;c.fillRect(-17,-40,34,44);
    c.fillStyle='#a55d37'; c.beginPath(); c.arc(0,-53,12,0,PI*2);c.fill();
    c.restore();
    const {x,y,z}=turn?.shot?ballAt(turn.shot,!goal(turn),t):{x:0,y:.126,z:10.6};
    const [px,py,scale]=at(x,y,z);
    c.font=scale*180+'px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('⚽',px*720,py*900);
  };
  return {draw, dispose(){}};
}
