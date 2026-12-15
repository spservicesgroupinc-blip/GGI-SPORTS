import * as T from 'three';
import { logoPaths } from '../../clubLogo';
import { joint } from './drillMotion';

const { cos, sin, PI } = Math;
const tau = 2*PI;
export const vec = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
export const group = parent => { const g = new T.Group(); parent.add(g); return g; };
export const mat = (color,options={}) => new T.MeshStandardMaterial({color, roughness:.78,...options});
export function mesh(parent, geo, material, x=0,y=0,z=0) {
  const o = new T.Mesh(geo,material);
  parent.add(o);
  o.position.set(x,y,z);
  o.castShadow = o.receiveShadow = true;
  return o;
}
const sphere = new T.SphereGeometry(1,24,16);
export function oval(parent,material,x,y,z,w,h,d) {
  const obj = mesh(parent,sphere,material,x,y,z);
  obj.scale.set(w,h,d);
  return obj;
}
export function texture(w,h,draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'),w,h);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
export function logo(ctx,x,y,w) {
  ctx.save();
  ctx.translate(x-w/2,y-w*29/152);
  ctx.scale(w/152,w/152);
  ctx.transform(1,0,-.225,1,14.5,0);
  for(const part of logoPaths) {
    ctx.fillStyle = part.color === 'currentColor' ? '#fff' : part.color;
    ctx.translate(part.x,0);
    ctx.fill(new Path2D(part.path));
    ctx.translate(-part.x,0);
  }
  ctx.restore();
}

// Each ring describes height, lateral radius, depth radius and forward offset.
// The angular seam runs down the side of the garment.
function form(parent,material,rings,folds=0) {
  const pos=[], uv=[], indices=[];
  const n=48;
  const length = rings.at(-1)[0]-rings[0][0];
  rings.forEach(([y,w,d=w,z=0],j)=>{
    const f=(y-rings[0][0])/length;
    for(let i=0;i<=n;i++) {
      const a = (i/n-.25)*tau;
      const ripple = folds*(.55*sin(9*a+4*f)+.32*cos(17*a-6*f)+.45*sin(27*f+3*cos(3*a)));
      pos.push(w*(1+ripple)*sin(a),y,z+d*(1+ripple)*cos(a));
      uv.push(i/n,f);
      const k=j*(n+1)+i;
      if(j && i) indices.push(k-n-2,k-n-1,k,k-n-2,k,k-1);
    }
  });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return mesh(parent,g,material);
}

const ink=mat(0x11182c), black=mat(0x101018), orange=mat(0xff5b09), ivory=mat(0xf8f7ef);
const skin=mat(0xa75636,{roughness:.58}), shadowSkin=mat(0x633021);
const shirt=(primary,shade,number=10)=>mat(0xffffff,{map:texture(1024,512,c=>{
  const dye=c.createLinearGradient(0,0,0,512);
  dye.addColorStop(0,primary || '#ff9420'); dye.addColorStop(.3,primary || '#ff6705'); dye.addColorStop(1,shade || '#ce3104');
  c.fillStyle=dye; c.fillRect(0,0,1024,512);
  for (let i=0;i<1024;i+=26) {
    c.fillStyle='rgba(115,30,0,.085)'; c.fillRect(i,0,10,512);
  }
  for(const x of [0,512,1024]){
    c.fillStyle='#141d30'; c.fillRect(x-34,0,68,512);
    c.fillStyle='#faab27'; c.fillRect(x-4,0,8,512);
  }
  c.fillStyle='#10172a'; c.fillRect(158,115,196,82);
  logo(c,256,156,156);
  c.textAlign='center'; c.font='1000 133px Impact, Arial'; c.fillText(String(number),256,322);
  c.font='bold 48px Arial'; c.fillText('GGI',768,118);
  c.font='1000 268px Impact, Arial'; c.fillText(String(number),768,356);
})});
const hair=mat(0x201513,{roughness:.94});
function headModel(parent) {
  const head=group(parent);
  form(head,skin,[[-.111,.011,.018,.045],[-.104,.037,.039,.038],[-.082,.059,.057,.024],
    [-.048,.074,.084,.009],[-.023,.08,.092,.003],[.01,.081,.097],[.067,.079,.095,-.005],
    [.09,.074,.082,-.01],[.12,.02,.03]]);
  oval(head,skin,0,-.025,.092,.013,.029,.014).rotation.x=-.28;
  oval(head,skin,0,-.044,.102,.017,.01,.01);
  oval(head,shadowSkin,0,-.069,.087,.023,.003,.005);
  for(const s of [-1,1]){
    oval(head,skin,s*.078,-.025,-.003,.014,.026,.016);
    oval(head,shadowSkin,s*.032,-.009,.088,.019,.009,.006);
    oval(head,black,s*.031,-.01,.092,.011,.005,.005);
    oval(head,hair,s*.033,.004,.089,.024,.004,.006).rotation.z=s*.14;
  }
  oval(head,hair,0,.052,-.014,.091,.092,.111);
  oval(head,hair,0,.009,-.061,.077,.084,.055);
  let seed=72;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const curlGeo = new T.IcosahedronGeometry(1,1);
  const curls=new T.InstancedMesh(curlGeo,hair,340);
  curls.castShadow=curls.receiveShadow=true;
  head.add(curls);
  for(let i=0;i<340;i++){
    const a=rand()*tau, t=rand()*1.48;
    const r=.009+rand()*.015;
    curls.setMatrixAt(i,new T.Matrix4().makeScale(r,r*1.1,r).setPosition(
      .088*cos(a)*sin(t),.049+.089*cos(t)+.009*rand(),.102*sin(a)*sin(t)-.01));
  }
  return head;
}
const lime=mat(0xd2f71f,{roughness:.36});
function shoe(parent, cleats){
  const g=group(parent);
  const upper=form(g,cleats || lime,[[-.071,.002],[-.057,.036,.03,.023],[-.015,.042,.042,.014],
    [.024,.041,.044,.011],[.065,.042,.034,.004],[.105,.052,.027,.002],
    [.155,.051,.023], [.183,.039,.018,-.003],[.197,.015,.012,-.005],[.201,.001]]);
  upper.rotation.x=PI/2; upper.position.y=-.045;
  oval(g,ink,0,-.064,.065,.051,.01,.135);
  for(const side of [-1,1]) {
    for(const z of [-.043,.083,.145]) mesh(g,new T.CylinderGeometry(.009,.006,.012,8),black,side*.026,-.074,z);
    for(let n=0;n<3;n++){
      const stripe=mesh(g,new T.BoxGeometry(.008,.045,.01),ink,side*.044,-.036,.062+.018*n);
      stripe.rotation.x=.59;
    }
  }
  for(let i=0;i<5;i++) oval(g,black,0,-.001-i*.006,.034+i*.014,.023,.003,.004);
  return g;
}

function leg(parent,s,cleats) {
  const thigh=group(parent),shin=group(parent), boot=shoe(parent,cleats);
  form(thigh,skin,[[0,.081],[.22,.079,.084],[.29,.068,.071],[.37,.052,.057],[.42,.049],[.46,.009]]);
  form(thigh,ink,[[-.081,.044],[-.045,.097],[.01,.105,.115],[.075,.108,.12],[.16,.096,.106],
    [.19,.101,.103],[.224,.098,.103],[.236,.101,.107],[.241,.072,.082]],.045);
  for(const offset of [-.012,.012]){
    mesh(thigh,new T.BoxGeometry(.009,.215,.012),offset>0?ivory:orange,-s*.103,.116,offset);
  }
  oval(shin,skin,0,0,.002,.052,.056,.057);
  form(shin,skin,[[0,.052,.055],[.056,.049,.056],[.105,.055,.058,-.005],[.16,.054,.051]]);
  form(shin,ivory,[[.082,.053,.059],[.087,.062,.063,-.005],[.116,.063,.069,-.009],
    [.165,.062,.068,-.01],[.21,.055,.057,-.01],[.28,.042,.044,-.007],
    [.35,.034],[.375,.036],[.39,.035],[.41,.038],[.43,.034],[.45,.022]],.023);
  for(const [y,color] of [[.093,ink],[.114,orange]]){
    form(shin,color,[[y-.007,.065,.071,-.008],[y+.007,.065,.071,-.008]]);
  }
  return {thigh,shin,boot};
}
function arm(parent,s,sleeves,keeper) {
  const upper=group(parent), lower=group(parent);
  form(upper,skin,[[0,.055],[.14,.052,.056],[.19,.051,.055],[.221,.046],[.276,.036],[.298,.036],[.32,.012]]);
  const sleeve=form(upper,sleeves,[[-.064,.008],[-.05,.044],[-.03,.062],[0,.074],[.06,.068],[.13,.064],[.156,.067],[.159,.05]],.045);
  sleeve.rotation.y=s*.11;
  form(upper,ink,[[.127,.069],[.154,.069]]);
  form(upper,ivory,[[.134,.07],[.14,.07]]);
  oval(lower,skin,0,0,0,.038,.041,.037);
  form(lower,skin,[[0,.036],[.054,.046],[.094,.044],[.16,.035],[.215,.027],[.232,.026],[.249,.03]]);
  if(s<0) form(lower,ivory,[[.193,.031],[.222,.029]],.02);
  oval(lower,skin,0,.266,0,.034,.051,.023);
  for(let f=0;f<4;f++) oval(lower,skin,.015*(f-1.5),.313-.005*Math.abs(f-1),.01,.009,.032,.011).rotation.x=.38;
  oval(lower,skin,-s*.026,.271,.019,.013,.031,.013).rotation.z=s*.5;
  if(keeper) {
    form(lower,sleeves,[[0,.043],[.056,.05],[.15,.041],[.218,.036]]);
    form(lower,ink,[[.20,.042],[.24,.046]]);
    oval(lower,ivory,0,.292,.011,.059,.09,.051);
    oval(lower,ivory,-s*.05,.279,.018,.022,.045,.03);
  }
  return {upper,lower};
}

// Orient the bone with its local Y axis along the limb. Preserve a forward
// vector so a bent knee does not flip the stripe around the thigh.
function bone(obj,a,b,length,direction) {
  const y=b.clone().sub(a);
  obj.position.copy(a);
  obj.scale.y=y.length()/length;
  y.normalize();
  const x=y.clone().cross(direction).normalize();
  obj.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)));
}
const bend=(a,b,pole,r1,r2)=>vec(...joint(a.toArray(),b.toArray(),pole,r1,r2));
export function player(parent,uniform){
  const kit=shirt(uniform?.color,uniform?.dark,uniform?.number);
  const sleeves=uniform ? mat(uniform.color) : orange;
  const trunk=group(parent);
  oval(trunk,ink,0,.005,0,.174,.126,.118);
  form(trunk,kit,[[.048,.177,.133],[.061,.185,.137],[.072,.169,.125],[.082,.158,.115],
    [.087,.17,.119],[.113,.154,.11],[.145,.157,.109],[.163,.152,.11],[.214,.149,.103],
    [.26,.159,.107],[.315,.17,.115],[.371,.182,.116],[.415,.194,.109],[.449,.185,.098],
    [.473,.151,.082],[.495,.084,.071],[.497,.055,.051]],.035);
  form(trunk,ink,[[.476,.1,.083],[.501,.081,.071],[.51,.055,.053]]);
  form(trunk,skin,[[.484,.061,.068],[.53,.054,.056,.008],[.597,.064,.06,.026]]);
  const head=headModel(trunk);
  head.position.set(0,.634,.056);
  const cleats=uniform?.boots && mat(uniform.boots,{roughness:.36});
  const sides=[-1,1].map(s=>({s,...leg(parent,s,cleats),...arm(parent,s,sleeves,!!uniform && !uniform.runner)}));
  return (p,t)=>{
    trunk.position.set(...p.hips);
    trunk.rotation.set(p.lean,p.twist,-p.tilt,'YXZ');
    const look=p.ball?.[0]||0;
    head.rotation.set((uniform ? -.04 : .315)-p.lean*.24+.024*sin(t*6),look*.34-p.twist*.52,p.tilt*.58);
    sides.forEach(({s,thigh,shin,boot,upper,lower},i)=>{
      const hip=vec(s*.09,0,0).applyAxisAngle(vec(0,1,0),p.twist*.4).add(trunk.position);
      const ankle=vec(...p.ankles[i]);
      const knee=bend(hip,ankle,[s*.15+.45*sin(p.yaw[i]),0,1],.416,.411);
      const forward=vec(.34*sin(p.yaw[i]),.22,1);
      bone(thigh,hip,knee,.416,forward);
      bone(shin,knee,ankle,.411,forward);
      boot.position.copy(ankle);
      boot.rotation.set(-p.pitch[i],p.yaw[i],0,'YXZ');
      const shoulder=vec(s*.176,.41,0).applyQuaternion(trunk.quaternion).add(trunk.position);
      const hand=vec(...p.hands[i]);
      const elbow=bend(shoulder,hand,[s*.56,-.18,-1],.296,.321);
      bone(upper,shoulder,elbow,.296,forward);
      bone(lower,elbow,hand,.305,vec(-s,0,.2));
    });
  };
}
