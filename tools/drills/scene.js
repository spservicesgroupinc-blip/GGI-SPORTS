import * as T from 'three';
import { vec, group, mesh, oval, mat, texture, logo, player } from '../../src/features/soccer/athlete';
import { poseAt, demos, radius } from '../../src/features/soccer/drillMotion';
import field from './stadium.webp';

const {cos,sin,PI}=Math;
const W=960,H=540;
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setSize(W,H);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
const camera=new T.PerspectiveCamera(19,W/H,.15,40);
const scene=new T.Scene();
const sun=new T.DirectionalLight(0xffda98,6.2);
sun.castShadow=true;
sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{top:4,bottom:-4,left:-4,right:4,near:.1,far:27});
sun.shadow.normalBias=.004;
sun.shadow.bias=-.00017;
const fill=new T.DirectionalLight(0xfff3df,1.86);
scene.add(new T.HemisphereLight(0xd8e7ff,0xedc686,1.31),sun,fill);
const receiver = mesh(scene,new T.PlaneGeometry(30,30),new T.ShadowMaterial({opacity:.51,color:0x001630}));
receiver.rotation.x=-PI/2;
receiver.castShadow=false;
const surface=group(scene);
const actor=group(scene);
const animate=player(actor);
const output=document.createElement('canvas');
output.width=W; output.height=H;
const ctx=output.getContext('2d');
const box=(parent,m,x,y,z,w,h,d)=>mesh(parent,new T.BoxGeometry(w,h,d),m,x,y,z);
const orange=mat(0xff5d03),white=mat(0xfff9ea),navy=mat(0x17253b);

function contact(parent,w,d){
  const map=texture(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#081202ef'); g.addColorStop(.43,'#06160aa9'); g.addColorStop(1,'#02021700');
    c.fillStyle=g; c.fillRect(0,0,128,128);
  });
  const m=new T.MeshBasicMaterial({transparent:true,map,depthWrite:false});
  const plane=mesh(parent,new T.PlaneGeometry(w,d),m);
  plane.rotation.x=-PI/2; plane.castShadow=false;
  return (x,y,z,yaw=0)=>{
    plane.position.set(x,.004,z); plane.rotation.z=yaw;
    m.opacity=.82/(1+Math.max(0,y)*7);
  };
}
const sole=[contact(actor,.24,.43),contact(actor,.24,.43)];
const shade=contact(actor,.37,.33);
const ambient=contact(actor,1.18,.62);

// Nearest vertices of an icosahedron define twelve pentagons, the
// interleaving white panels and seams on a continuous spherical surface.
function football() {
  const g=(1+Math.sqrt(5))/2, pts=[];
  for(const a of [-1,1]) for(const b of [-g,g]){
    pts.push(vec(a,b,0).normalize(),vec(0,a,b).normalize(),vec(b,0,a).normalize());
  }
  const map=texture(768,384,(c,w,h)=>{
    const pixels=c.createImageData(w,h);
    for(let j=0;j<h;j++) for(let i=0;i<w;i++){
      const phi=PI*j/h, theta=2*PI*i/w;
      const p=vec(-cos(theta)*sin(phi),cos(phi),sin(theta)*sin(phi));
      const dots=pts.map(v=>v.dot(p)).sort((a,b)=>b-a);
      const ratio=dots[0]-dots[1];
      const dark=ratio>.264 || ratio<.009;
      const color=dark ? [10,21,39] : ratio>.24 ? [252,87,15] : [255,255,255];
      pixels.data.set([...color,255],4*(i+j*w));
    }
    c.putImageData(pixels,0,0);
  });
  return mesh(actor,new T.SphereGeometry(radius,48,32),mat(0xffffff,{map,roughness:.45}));
}
const ball=football();
function cone(x,z) {
  const cone=group(surface);
  cone.position.set(x,0,z);
  contact(cone,.38,.36)(0,0,0);
  for(const [top,bottom,h,y,m] of [[.14,.146,.014,.009,orange],[.073,.118,.067,.047,orange],
    [.054,.073,.03,.095,white],[.031,.054,.041,.13,orange]]) {
    mesh(cone,new T.CylinderGeometry(top,bottom,h,40),m,0,y,0);
  }
  mesh(cone,new T.CylinderGeometry(.022,.022,.003,24),navy,0,.151,0);
}

function setupWall() {
  const face=mat(0xffffff,{map:texture(900,500,c=>{
    c.fillStyle='#152435'; c.fillRect(0,0,900,500);
    for(let i=0;i<500;i+=50) {
      c.fillStyle='#344051'; c.fillRect(0,i,900,4);
      c.fillStyle='#060a17'; c.fillRect(0,i+4,900,3);
    }
    logo(c,450,137,329);
    c.strokeStyle='#ff7817'; c.lineWidth=17;c.strokeRect(136,279,628,178);
    c.fillStyle='#fff';c.fillRect(373,360,154,14); c.fillRect(443,310,14,114);
  })});
  box(surface,navy,0,.71,3.21,2.57,1.42,.16);
  const board=mesh(surface,new T.PlaneGeometry(2.56,1.41),face,0,.71,3.122);
  board.rotation.y=PI;
  for(const s of [-1,1]) box(surface,white,s*1.285,.71,3.16,.035,1.42,.11);
}

function setupGoal() {
  const net=mat(0xffffff,{transparent:true,side:T.DoubleSide,alphaTest:.04,map:texture(1024,512,c=>{
    c.fillStyle='#ffffffce';
    for(let j=0;j<=1024;j+=32){ c.fillRect(j,0,3,512); c.fillRect(0,j,1024,3); }
  })});
  mesh(surface,new T.PlaneGeometry(3.4,1.32),net,0,.66,5.31);
  box(surface,white,0,1.32,4.78,3.45,.055,.055);
  for (const s of [-1,1]) {
    const x=s*1.7;
    box(surface,orange,s*1.408,.49,4.81,.545,.038,.037);
    box(surface,orange,s*1.15,.247,4.81,.038,.493,.037);
    box(surface,white,x,.66,4.78,.054,1.32,.054);
    box(surface,white,x,.66,5.31,.028,1.32,.028);
    box(surface,white,x,1.32,5.04,.036,.036,.53);
    cone(s*1.55,4.66);
  }
  box(surface,white,0,.002,4.78,11,.002,.048);
}

const view={
  // yaw, camera height, distance, aim height, aim depth, vertical FOV
  cuts:[-.35,1.54,5.27,.768,.28,21.5], toeTaps:[.38,1.35,5.4,.78,.1,20.6],
  juggle:[.49,1.19,5.52,.8,.1,20.2], stretch:[1.16,1.17,5.27,.717,0,20.6],
  wallPass:[2.14,1.32,6.48,.74,1.58,21.8], rapidFire:[2.28,1.53,6.48,.71,1.53,21.7],
  cones:[PI-.49,1.52,7.43,.655,1.49,22.9],
};
let kind;
window.setup=async()=>{
  const plate=await new T.TextureLoader().loadAsync(field);
  plate.colorSpace=T.SRGBColorSpace;
  scene.background=texture(1600,900,c=>{
    c.drawImage(plate.image,0,0,1600,900);
    c.globalAlpha=.61;
    for(const x of [170,475,780,1085,1390]) logo(c,x,277,87);
  });
  return demos;
};
window.setDrill=key=>{
  kind=key;surface.clear();
  const [a,y,d,aim,z,fov]=view[kind];
  camera.fov=fov; camera.updateProjectionMatrix();
  camera.position.set(-sin(a)*d,y,cos(a)*d+z);
  camera.lookAt(0,aim,z);
  sun.position.set(-5*cos(a)+6*sin(a),5.6,-5*sin(a)-6*cos(a));
  fill.position.set(2*cos(a)-4*sin(a),3,2*sin(a)+4*cos(a));
  if(kind==='wallPass'||kind==='rapidFire') setupWall();
  else if(kind==='cones') setupGoal();
  else if(kind!=='stretch') {
    for(const s of [-1,1]) cone(s*1.09,kind==='cuts'?.14:.02);
  }
  actor.visible=false;
  renderer.render(scene,camera);
  backdrop.getContext('2d').drawImage(renderer.domElement,0,0);
  actor.visible=true;
};
const backdrop=output.cloneNode();
window.paint=(t,quality=.93)=>{
  const p=poseAt(kind,t);
  animate(p,t);
  ball.visible=!!p.ball;
  if(p.ball){
    ball.position.set(...p.ball);
    if(kind==='juggle') ball.rotation.set(p.spin,.45,p.spin*.3);
    else ball.rotation.set((p.ball[2]-.285)/radius,.45,-p.ball[0]/radius,'ZXY');
    shade(p.ball[0],p.ball[1]-radius,p.ball[2]);
  } else shade(0,1e5,0);
  p.ankles.forEach(([x,y,z],i)=>sole[i](x+.065*sin(p.yaw[i]),y-.08,z+.065*cos(p.yaw[i]),p.yaw[i]));
  ambient(p.hips[0],.24,p.hips[2]);
  renderer.render(scene,camera);
  ctx.drawImage(renderer.domElement,0,0);
  if(p.fade<1){
    ctx.globalAlpha=1-p.fade;
    ctx.drawImage(backdrop,0,0);
    ctx.globalAlpha=1;
  }
  return output.toDataURL('image/jpeg',quality).split(',')[1];
};
