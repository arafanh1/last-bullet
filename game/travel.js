import {cityFather,trousers,freeSleeves} from './cityFather.js';
import {motorcycle} from './fleet.js';
import * as T from 'three';
import {glb} from './cast.js';

const V=T.Vector3, Q=T.Quaternion;
const {smoothstep:S,lerp,clamp}=T.MathUtils;
const {PI,sin,cos,abs}=Math;

// All joints use the scan's unit height. Local +Z is forward.
const facing={operative:-PI/2,civilian:-PI/2,rider:0,sedan:-PI};
function align(file,name){
 const yaw=facing[name];
 const root=new T.Group();root.add(file);file.rotation.y=yaw;
 const box=new T.Box3().setFromObject(root,true);
 file.position.set(-(box.min.x+box.max.x)/2,-box.min.y,-(box.min.z+box.max.z)/2);
  const dimension=name==='rider'||name==='sedan'?'z':'y';
 root.scale.setScalar(1/(box.max[dimension]-box.min[dimension]));
 root.updateMatrixWorld(true);return root;
}

export function pedestrian(file,kid,kit=null){
 const scan=align(file,kid?"civilian":"operative"),root=new T.Group(),bones=[];
 function joint(parent,x,y,z){
   const b=new T.Bone(); b.pin=new V(x,y,z);b.position.copy(b.pin);
   if(parent.pin)b.position.sub(parent.pin);
   b.slot=bones.length;bones.push(b);parent.add(b);return b;
 }
 const hip=joint(root,kid?-.032:0,kid?.37:.51,0);
 const torso=joint(hip,hip.pin.x,kid?.42:.57,0);
 const neck=joint(torso,hip.pin.x,kid?.69:.84,0);
 const carry=kit&&joint(torso,0,.765,0);
 const legs=[-1,1].map(s=>{
   const x=hip.pin.x;
   const thigh=joint(hip,x+s*(kid?.082:.061),hip.pin.y,0);
   const shin=joint(thigh,x+s*(kid?.135:.083),kid?.205:.285,0);
   const foot=joint(shin,x+s*(kid?.181:.095),kid?.075:.06,-.022);
   const arm=joint(torso,x+s*(kid?.102:.126),kid?.65:.784,0);
   const elbow=joint(arm,x+s*(kid?.182:.187),kid?.539:.632,kid?.035:-.021);
   return {s,thigh,shin,foot,arm,elbow,target:new V(),pitch:0};
 });
 root.updateMatrixWorld(true);
 const skeleton=new T.Skeleton(bones);
 function dress(part){part.traverse(m=>{
   if(!m.isMesh)return;
   const src=m.geometry,g=new T.BufferGeometry(),n=src.attributes.position.count;
   for(const key of ['position','normal']){
     const a=src.attributes[key],b=new T.Float32BufferAttribute(new Float32Array(n*3),3);
     for(let i=0;i<n;i++)b.setXYZ(i,a.getX(i),a.getY(i),a.getZ(i));
     g.setAttribute(key,b);
   }
   g.setIndex(src.index);g.setAttribute('uv',src.attributes.uv);g.applyMatrix4(m.matrixWorld);
   const ids=new Uint16Array(n*4),w=new Float32Array(n*4),p=new V();
   if(kit&&part===scan)(kit.free?freeSleeves:trousers)(g);
   if(part!==scan)kit.bind(g,part===kit.barrel,hip,torso,neck,carry,ids,w);
   else for(let i=0;i<n;i++){
     p.fromBufferAttribute(g.attributes.position,i);
     const {y,z}=p,x=abs(p.x-hip.pin.x),left=p.x>hip.pin.x;
     const {arm,elbow,thigh,shin,foot}=legs[+left];
     const edge=kid?Math.min(.187,.086+.451*Math.max(0,.66-y)):Math.min(.129,.075+.22*Math.max(0,.805-y));
     let a=hip,b=torso,k=S(y,hip.pin.y,torso.pin.y+.06);
     if(y<hip.pin.y+.035 && (x<=edge||y<.31)){
       if(y<foot.pin.y+.026){a=foot;b=shin;k=S(y,foot.pin.y-.017,foot.pin.y+.023)}
       else if(y<shin.pin.y+.046){a=shin;b=thigh;k=S(y,shin.pin.y-.035,shin.pin.y+.04)}
       else{b=thigh;k=1-S(y,hip.pin.y-(kid?.083:.068),hip.pin.y+.028)}
     }else if(kid&&!left&&p.x<-.137&&y>.46&&(z>.061||y<.691)){
       a=torso;b=arm;k=S(x+.45*z,.114,.17);
     }else if((!kid||left)&&x>edge&&y<arm.pin.y+.05&&y>.31){
       if(y<elbow.pin.y+.045){a=elbow;b=arm;k=S(y,elbow.pin.y-.034,elbow.pin.y+.043)}
       else{
         a=torso;b=arm;
         // At the cuff the whole cross section belongs to the arm.
         // Only the shoulder cap needs to blend back into the jacket.
         k=S(x,edge,edge+(kid?.035:.009+.041*S(y,.654,.799)));
         if(!kid)k*=1-S(y,.793,.834);
       }
     }else if(y>neck.pin.y-.045){a=torso;b=neck;k=S(y,neck.pin.y-.04,neck.pin.y+.03)}
     ids[4*i]=a.slot;ids[4*i+1]=b.slot;w[4*i]=1-k;w[4*i+1]=k;
   }
   g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));
   g.setAttribute('skinWeight',new T.Float32BufferAttribute(w,4));
   const mesh=new T.SkinnedMesh(g,m.material);mesh.frustumCulled=false;
   if(!kid&&m.material.isMeshStandardMaterial){
     mesh.material=m.material.clone();
     if(kit?.free&&part===scan){
       // Cool only the jacket; leave the rider's hands, boots and trousers intact.
       const color=new T.Float32BufferAttribute(new Float32Array(n*3),3);
       for(let i=0;i<n;i++){
         const f=S(g.attributes.position.getY(i),.52,.555);
         color.setXYZ(i,1-.58*f,1-.42*f,1-.15*f);
       }
       g.setAttribute('color',color);mesh.material.vertexColors=true;
     }
     mesh.material.onBeforeCompile=p=>{
       // Mask by height in the original scan so the reflection follows the jacket.
       const vary='varying float jacket;\n';
       p.vertexShader=vary+p.vertexShader.replace('#include <begin_vertex>',`
         #include <begin_vertex>
         jacket=smoothstep(.39,.52,position.y)*(1.-smoothstep(.806,.863,position.y));
       `);
       p.fragmentShader=vary+p.fragmentShader.replace('#include <opaque_fragment>',`
         float rim=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
         float sky=smoothstep(-.54,.55,normal.y);
         outgoingLight+=vec3(.077,.192,.32)*rim*rim*jacket*(.29+.71*sky);
         #include <opaque_fragment>
       `);
     };
   }
   root.add(mesh);mesh.bind(skeleton,new T.Matrix4());
 })}
 dress(scan);
 if(kit){dress(kit.portrait);dress(kit.barrel)}
 root.scale.setScalar(kid?1.29:1.83);
 // Solve the knee from the planted ankle, keeping sole pitch independent.
 const axis=new V(),knee=new V(),rest=new V(),upper=new Q(),lower=new Q();
 const socket=new V();
 function contact(leg,rise,reach,pitch){
   const {s,thigh,shin,foot,target}=leg;
   leg.pitch=pitch;
   // Pivot the sole about the ball of the foot, or heel on touchdown.
   const pivot=pitch>0?(kid?.126:.111):-.05;
   target.copy(foot.pin);
   target.y+=rise+pivot*sin(pitch)+foot.pin.y*(cos(pitch)-1);
   target.z+=reach+pivot*(1-cos(pitch))+foot.pin.y*sin(pitch);
   target.x-=s*(kid?.116:.043);
   // Set the pelvis height before solving either knee. Preserve a small bend
   // as the heel takes the weight, instead of lifting the foot out of reach.
   socket.copy(thigh.position).applyQuaternion(hip.quaternion).add(hip.position);
   const length=shin.position.length()+foot.position.length()-.002;
   const room=length*length-(target.x-socket.x)**2-(target.z-socket.z)**2;
   hip.position.y-=Math.max(0,socket.y-target.y-Math.sqrt(Math.max(0,room)));
 }
 function plant({s,thigh,shin,foot,target,pitch}){
   socket.copy(thigh.position).applyQuaternion(hip.quaternion).add(hip.position);
   axis.subVectors(target,socket);const d=axis.length();axis.normalize();
   const a=shin.position.lengthSq(),b=foot.position.lengthSq(),along=(a-b+d*d)/(2*d);
   knee.set(.18*s,0,1).addScaledVector(axis,-axis.z-.18*s*axis.x).setLength(Math.sqrt(Math.max(0,a-along*along))).addScaledVector(axis,along);
   upper.setFromUnitVectors(rest.copy(shin.position).normalize(),knee.normalize());
   lower.setFromUnitVectors(rest.copy(foot.position).normalize(),axis.multiplyScalar(d).addScaledVector(knee,-Math.sqrt(a)).normalize());
   thigh.quaternion.copy(hip.quaternion).invert().multiply(upper);
   shin.quaternion.copy(upper).invert().multiply(lower);foot.quaternion.copy(lower).invert();foot.rotateX(pitch);
 }
 root.ride=(t,speed,turn)=>{
   const lean=.9+.024*speed+.011*sin(4*t);
   torso.rotation.set(lean,0,.065*turn);
   neck.rotation.set(-.67*lean,-.3*turn,0);
   for(const {s,thigh,shin,foot,arm,elbow} of legs){
     thigh.rotation.set(-.81,0,.21*s,'ZXY');
     shin.rotation.x=1.49;
     foot.rotation.x=-.47;
     arm.rotation.set(-1.198,-.15*s,-.22*s,'ZXY');
     elbow.rotation.x=-.68;
   }
 };
 let phase=0,duck=0,motion=0;
 root.animate=(dt,t,speed,sneak,climb)=>{
   const v=abs(speed),run=S(v,1.78,4.72),blend=1-Math.exp(-15*dt);
   duck=lerp(duck,+sneak,blend);motion=lerp(motion,S(v,.02,1),blend);
   // Shorter stance time at speed lets each foot travel farther in recovery.
   // A support phase longer than half the walk cycle lets both soles
   // share weight. Sprinting trades that overlap for flight and heel lift.
   const stance=.574-.284*run;
   const step=lerp(.196,.404,run)-.033*duck-.049*(1-S(v,.32,1.56));
   phase+=dt*(climb?1.24:speed/(step*4*root.scale.x));
   const sweep=cos(2*PI*phase),sway=sin(2*PI*phase);
   // The support foot changes just before each half cycle at running speed.
   const load=sin(2*PI*phase+PI*(.5-stance))*motion;
   const twist=cos(2*PI*phase-.094)*motion;
   const lean=motion*(.009+.013*run)*sin(4*PI*phase+.31);
   hip.position.copy(hip.pin);hip.position.x+=(.015-.006*run)*load;
   const stridePhase=2*PI*(2*phase-stance);
   const push=cos(stridePhase);
   hip.position.y-=.014+.118*duck+.04*climb+motion*lerp(.012*(1-push),.017+.029*push,run);
   hip.rotation.set(0,-(.105+.055*run)*twist,.038*load);
   torso.rotation.set(.042+.237*run+.412*duck+lean+.011*sin(t*3),
     (.212+.131*run)*twist,-.068*load-.024*twist,'YXZ');
   neck.rotation.set(-.72*torso.rotation.x-.34*climb,.067*sin(t*1.85)-.154*twist,.085*load);
   if(kit){
     // The stock stays in the shoulder. The forearms damp the planted
     // foot's impact and the head counter-turns to watch the street.
     torso.rotation.y*=.81;
     torso.rotation.z*=.67;
     neck.rotation.y+=.082*twist;
     carry.rotation.set(-.048*run-.085*duck-.38*lean+.013*sin(t*3),-.044*twist,.044*load);
   }
   for(const leg of legs){
     const {s,arm,elbow}=leg,u=(phase+(s===1?0:.5)+10000)%1;
     const lift=Math.max(0,-sway*s);
     const recovery=clamp((u-stance)/(1-stance),0,1);
     const air=sin(PI*recovery),stride=step*2*stance;
     // Both endpoints match stance velocity so the leg decelerates before touchdown.
     const reach=u<stance?stride-4*step*u:
       -stride*cos(PI*recovery)-step*(1-stance)*2/PI*sin(2*PI*recovery)*(1-air*air)**3;
     const roll=S(u,.59*stance,stance+.086)*(1-S(recovery,.26,.85));
     const pitch=(roll*(.5+(kid?.42:.6)*run)-.135*(S(recovery,.77,.99)+1-S(u,0,.096)))*motion*(1-climb);
     const rise=air*air*(.052+.135*run)*(1+.58*run*cos(PI*recovery));
     // Reduce the trailing leg extension on the early recovery arc.
     const footReach=reach+.064*run*air*air*(1-recovery);
     contact(leg,lerp(rise*motion,.138+.091*sweep*s,climb),
       lerp(footReach*motion,.102-.06*lift,climb),pitch);
     const swing=s*cos(2*PI*phase+.09);
     if(kid&&s<0){arm.rotation.x=.048*swing*motion;continue}
     const carry=motion*sin(phase*2*PI-.36);
     arm.rotation.set(lerp(.127+(.443+.22*run)*motion*swing-.23*duck-.058*run,-1.62-.5*swing,climb),
       -.091*motion*swing,s*(kid?-.29:-.18)+.045*carry,'XZY');
     elbow.rotation.x=lerp(-.233-.89*run-.51*duck+.167*motion*swing-.052*carry*s,-.75+.19*swing,climb);
   }
   for(const leg of legs)plant(leg);
 };
 return root;
}

function halo(){
 const c=document.createElement('canvas');c.width=c.height=128;
 const g=c.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64);
 for(const [v,a] of [[0,1],[.13,.79],[.46,.29],[1,0]])r.addColorStop(v,'rgba(255,255,255,'+a+')');
 g.fillStyle=r;g.fillRect(0,0,128,128);return new T.CanvasTexture(c);
}
function patch(root,map,x,z,w,h,color=0x020407,opacity=.96){
 const mat=new T.MeshBasicMaterial({map,color,opacity,transparent:true,depthWrite:false,
   blending:color===0x020407?T.NormalBlending:T.AdditiveBlending});
 const obj=new T.Mesh(new T.PlaneGeometry(w,h),mat);obj.rotation.x=-PI/2;
 obj.position.set(x,.044,z);root.add(obj);return obj;
}
// Separate the tyre and hub triangles of this fused Tripo scan in its
// original coordinates. Keep all vertex arrays shared with the chassis.
function separateWheels(file){
 const wheels=[];
 file.traverse(m=>{if(m.isMesh)wheels.push(m)});
 const car=wheels.pop(),g=car.geometry.index,xyz=car.geometry.attributes.position;
 const frame=[],bins=[[],[],[],[]],axles=[-.312,.268];
 for(let i=0;i<g.count;i+=3){
   const a=g.getX(i),b=g.getX(i+1),c=g.getX(i+2);
   const x=(xyz.getX(a)+xyz.getX(b)+xyz.getX(c))/3;
   const y=(xyz.getY(a)+xyz.getY(b)+xyz.getY(c))/3+.1124;
   const z=(xyz.getZ(a)+xyz.getZ(b)+xyz.getZ(c))/3;
   const axle=+(z>0),dz=z-axles[axle];
   const dest=abs(x)>.132&&dz*dz+y*y<(abs(x)>.139?.094:.087)**2?bins[2*axle+(x>0)]:frame;
   dest.push(a,b,c);
 }
 function subset(indices){
   const mesh=new T.BufferGeometry();
   for(const [key,value] of Object.entries(car.geometry.attributes))mesh.setAttribute(key,value);
   mesh.setIndex(indices);return mesh;
 }
 car.geometry=subset(frame);
 for(let i=0;i<4;i++){
   const pivot=new T.Group(),wheel=new T.Mesh(subset(bins[i]),car.material);
   pivot.position.set(i%2?.168:-.168,-.1124,axles[i>>1]);
   wheel.position.copy(pivot.position).negate();
   pivot.add(wheel);file.add(pivot);wheels.push(pivot);
 }
 return wheels;
}
function vehicle(file,bike,map,rider){
 const root=new T.Group(),body=new T.Group(),len=bike?2.26:4.67;
 body.scale.setScalar(len);body.add(align(file,bike?"rider":"sedan"));root.add(body);
 const wheels=bike?['wheel_F','wheel_R'].map(name=>file.getObjectByName(name)):separateWheels(file);
 const fork=file.getObjectByName('fork');
 if(bike){
   file.getObjectByName('kickstand').visible=false;
   rider.position.set(0,.061,-.197).divideScalar(len);
   rider.scale.divideScalar(len);
   body.add(rider);
 }
 // Keep the rainy sky visible on the upper edges of dark paint and fabric.
 // Only the vehicle and rider get this treatment, not other cast instances.
 let tail;
 body.traverse(o=>{
   if(!o.isMesh)return;
   const m=o.material=o.material.clone();
   if(bike&&m.name==='red'&&m.emissive){tail=m;m.emissive.setHex(0xff1104)}
   if(!m.isMeshStandardMaterial)return;
   m.onBeforeCompile=p=>{
     p.fragmentShader=p.fragmentShader.replace('#include <opaque_fragment>',`
       float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
       float sky=.16+.84*smoothstep(-.35,.66,normal.y);
       outgoingLight+=vec3(.12,.28,.48)*edge*edge*sky;
       #include <opaque_fragment>
     `);
   };
 });
 // Contact at individual tyres remains dark over reflective crosswalks.
 for(const side of bike?[0]:[-1,1]){
   for(const axle of [-1,1]){
     const track=bike?0:side*.79;
     patch(root,map,track,axle*(bike?.78:1.36),bike?.53:.92,bike?.91:1.24);
   }
 }
 const lamps=[];
 for(const s of [-1,1]){
   for(const front of [true,false]){
     if(!front&&bike&&s===1)continue;
     const color=front?0xffefce:0xff1908;
     const x=s*(bike?(front?.13:0):.77),z=bike?(front?1:-1.09):(front?2.19:-2.25);
     const glow=new T.Sprite(new T.SpriteMaterial({map,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
     glow.position.set(x,bike?(front?.87:1):(front?1.03:1.17),z);
     glow.scale.set(bike?(front?.53:.88):.87,bike?(front?.28:.42):.49,1);body.add(glow);
     glow.position.divideScalar(len);glow.scale.divideScalar(len);
     const smear=patch(root,map,x,z+(front?3:-.88),front?3:.83,front?10:3.18,color,front?(bike?.19:.29):.39);
     if(!front){
       lamps.push([glow.material,bike?.82:.52],[smear.material,bike?.56:.44]);
       // A faint lens streak remains on the lamp as the rider banks.
       if(bike){
         const streak=glow.clone();streak.material=glow.material.clone();
         streak.scale.set(1.34/len,.085/len,1);body.add(streak);
         lamps.push([streak.material,.52]);
       }
     }
   }
 }
 const n=84,p=new T.BufferAttribute(new Float32Array(3*n),3),geom=new T.BufferGeometry();
 geom.setAttribute('position',p);
 const mist=new T.Points(geom,new T.PointsMaterial({map,color:0xbde2fa,size:.33,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
 mist.frustumCulled=false;root.add(mist);
 let old=0,brake=0,primeSpray=true;
 root.animate=(dt,t,v,_,__,steer,brakeHeld)=>{
   const rush=S(abs(v),1,16),a=clamp((v-old)/(dt+.001),-23,15);
   for(let i=0;i<wheels.length;i++){
     const wheel=wheels[i];
     if(bike)wheel.rotateX(v*dt/(i?.355:.332));
     else{
       // The sedan faces local -Z. Steer the front axle before tyre spin.
       wheel.rotation.order='YXZ';
       if(i<2)wheel.rotation.y=-steer*(.4-.21*rush);
       wheel.rotation.x-=v*dt/.425;
     }
   }
   if(bike){
     fork.rotation.order='XZY';fork.rotation.y=-steer*(.21-rush*.136);
     rider.ride(t,rush,steer);
   }
   brake=Math.max(brake-dt,brakeHeld||a*Math.sign(old)<-12?.18:0);
   old=v;
   const braking=brake>0;
   for(const [m,rest] of lamps)m.opacity=braking?Math.min(1,rest*1.75):rest;
   if(tail)tail.emissiveIntensity=braking?6:2.2;
   body.rotation.z=lerp(body.rotation.z,steer*rush*(bike?.39:-.037),1-Math.exp(-9*dt));
   body.rotation.x=lerp(body.rotation.x,-a*(bike?.0022:.00145)+.0014*sin(t*39)*rush,1-Math.exp(-10*dt));
   // Submit one transparent pass at rest. The first accelerator input
   // should only move droplets, never compile a new points shader.
   mist.visible=primeSpray||rush>0;primeSpray=false;
   mist.material.opacity=.115*rush;
   if(!rush)return;
   for(let i=0;i<n;i++){
     const u=(t*2.6+i*.618)%1,s=i%2?1:-1;
     p.setXYZ(i,s*((bike?.047:.775)+u*(.4+.34*sin(i*77))),.02+u*(1-u)*(.97+.72*cos(i*53)),-Math.sign(v)*(len*.34+u*(2+2*rush)));
   }
   p.needsUpdate=true;
 };
 return root;
}

export async function travel(scene){
 // The campaign stays in a vehicle. Keep only the rider and live car
 // resident here. The opening's actors already live in the yard scene.
 const [dad,father,bike,car]=await Promise.all([glb('operative'),glb('father'),motorcycle?glb('sport'):null,glb('sedan')]);
 const map=halo();
 const modes={
   bike:bike&&vehicle(bike,true,map,pedestrian(dad,false,cityFather(father))),
   car:vehicle(car,false,map)
 };
 const root=new T.Group();root.visible=false;scene.add(root);
 for(const [name,obj] of Object.entries(modes)){
   if(!obj)continue;root.add(obj);obj.name='Travel / '+name;
 }
 const shadow=patch(root,map,0,0,1,1);
 let last=-1,active;
 return function show(mode,pos,yaw,speed,time,sneak=false,climb=0,steering=0,braking=false){
   const obj=modes[mode];
   root.visible=!!obj;if(!obj)return;
   const dt=clamp(time-last,0,.1);last=time;
   if(active!==obj){
     for(const m of Object.values(modes))if(m)m.visible=m===obj;
     active=obj;
     shadow.scale.set(mode==='car'?3.57:1.31,mode==='car'?6.77:mode==='bike'?3.33:1.03,1);
   }
   shadow.visible=!climb;root.position.copy(pos);root.rotation.y=yaw+PI;
   obj.animate(dt,time,speed,sneak,climb,steering,braking);
 };
}
