import {settleLegs,exitFloor} from './gait.js';
import * as T from 'three';

const S=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
const {PI,sin,cos,acos,atan2,hypot}=Math;

// The scan welds the free arm to the jacket along its inner edge. Split the
// two sides under the shoulder. Close both exposed seams using their own
// adjacent fabric and joint weights, leaving the fingers bound to the cuff.
const sleeveEdge=y=>.107-.016*S(.498,.589,y)-.011*S(.59,.685,y);
const isSleeve=(x,y)=>x>sleeveEdge(y)&&y>.403&&y<.774;

function releaseSleeve(g){
 const p=g.attributes.position,src=g.index.array;
 const isArm=i=>isSleeve(p.getX(i),p.getY(i));
 const strip=[],ids=[],caps=new Map();
 const cap=i=>{
   if(!caps.has(i)){caps.set(i,p.count+ids.length);ids.push(i)}
   return caps.get(i);
 };
 for(let i=0;i<src.length;i+=3){
   const a=src[i],b=src[i+1],c=src[i+2];
   if(Math.min(p.getY(a),p.getY(b),p.getY(c))>.715||
        isArm(a)===isArm(b)&&isArm(b)===isArm(c)){
     strip.push(a,b,c);continue;
   }
   const [u,v]=isArm(a)===isArm(b)?[a,b]:isArm(b)===isArm(c)?[b,c]:[c,a];
   strip.push(u,v,cap(v),u,cap(v),cap(u));
 }
 for(const [key,attr] of Object.entries(g.attributes)){
   const n=attr.itemSize,buf=new attr.array.constructor((attr.count+ids.length)*n);
   buf.set(attr.array);
   for(const i of ids){
     const j=caps.get(i);
     for(let k=0;k<n;k++)buf[j*n+k]=attr.array[i*n+k];
     if(key==='position'){
       const y=p.getY(i),q=1-S(.635,.717,y);
       buf[j*3]=sleeveEdge(y)+(isArm(i)?.003:-.002);
       buf[j*3+2]=p.getZ(i)*(1-q)-.016*q;
     }
     if(key==='normal'){buf[j*3]=isArm(i)?-1:1;buf[j*3+1]=0;buf[j*3+2]=0}
   }
   g.setAttribute(key,new T.BufferAttribute(buf,n,attr.normalized))
 }
 g.setIndex(strip);
}

// An uninterrupted, full-length Tripo scan. Bind in the scan's own coordinates.
// The shoulder seam, hood, handheld radio and boot soles each have a rigid core.
export function walkingLina(file,rig){
 const {root,bones}=rig(file,-PI/2,[
   ['hip',0,.501,-.018],['chest',0,.55,-.018],['head',.005,.799,-.021,1],
   ['rightLeg',-.055,.501,-.018],['rightShin',-.062,.275,-.014,3],['rightBoot',-.069,.058,-.023,4],
   ['leftLeg',.055,.501,-.018],['leftShin',.062,.275,-.014,6],['leftBoot',.069,.058,-.023,7],
   ['freeArm',.097,.746,-.016,1],['elbow',.129,.611,-.01,9],
   ['radioArm',-.098,.735,-.008,1],['transmitter',-.107,.633,.04,11],
   ['jaw',.004,.875,-.004,2]
 ],(x,y,z)=>{
   if(isSleeve(x,y)){
     const k=1-S(.668,.777,y),e=1-S(.573,.635,y);
     return [[10,k*e],[9,k*(1-e)],[1,1]]
   }
   const radio=(1-S(-.084,-.047,x))*S(.005,.056,z)*S(.608,.675,y);
   if(x<-.045&&y>.548&&y<.86){
     const arm=(1-S(-.125,-.075,x))*S(.552,.64,y)*(1-S(.72,.80,y));
     if(arm+radio>.001)return [[12,radio],[11,arm],[1,1]]
   }
   if(y>.74)return [[13,S(.013,.04,z)*(1-S(.839,.875,y))*(1-S(.028,.054,Math.abs(x-.004)))*S(.797,.825,y)],[2,S(.758,.838,y)],[1,1]];
   if(y>=.51)return [[1,S(.512,.63,y)]];
   const side=x>-.003?6:3;
   return [[side+2,1-S(.066,.111,y)],[side+1,1-S(.23,.316,y)],[side,1-S(.435,.507,y)]]
 });
 root.scale.setScalar(1.54);root.name='Lina / complete raincoat scan';
 const [hip,torso,neck,r,k,b,l,j,f,arm,elbow,shoulder,radio,jaw]=bones;
 const face={value:new T.Vector3()};
 root.traverse(o=>{
   if(!o.isSkinnedMesh)return;
   releaseSleeve(o.geometry);
   o.material.side=T.DoubleSide;
   o.material.onBeforeCompile=sh=>{
     sh.uniforms.expression=face;
     sh.vertexShader='uniform vec3 expression;varying vec3 scanPos;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
       #include <begin_vertex>
       scanPos=position;
       float front=smoothstep(.014,.032,position.z);
       float x=abs(position.x-.004);
       float y=position.y;
       float lips=front*(1.-smoothstep(.009,.021,x))*(1.-smoothstep(.002,.013,abs(y-.863)));
       transformed.y-=expression.x*lips*(.0045-.006*smoothstep(.862,.865,y));
       float eye=front*(1.-smoothstep(.008,.016,abs(x-.020)))*(1.-smoothstep(.004,.014,abs(y-.905)));
       transformed.y-=expression.y*eye*.005;
       transformed.y+=front*.003*expression.z*(1.-smoothstep(.011,.029,x))*(1.-smoothstep(.003,.018,abs(y-.92)));
     `);
     sh.fragmentShader='uniform vec3 expression;varying vec3 scanPos;\n'+sh.fragmentShader.replace('#include <roughnessmap_fragment>',`
       #include <roughnessmap_fragment>
       float frontL=smoothstep(.012,.033,scanPos.z);
       float faceL=frontL*(1.-smoothstep(.044,.069,abs(scanPos.x-.004)))*smoothstep(.807,.851,scanPos.y);
       roughnessFactor=mix(clamp(roughnessFactor,.36,.79),.65,faceL);
       float rainShell=smoothstep(.446,.498,scanPos.y)*smoothstep(.057,.27,diffuseColor.g-diffuseColor.b);
       vec3 q=floor(scanPos*361.);
       float rainBead=fract(sin(dot(q,vec3(11.373,63.87,23.21)))*913.933);
       roughnessFactor=mix(roughnessFactor,.15+.22*(1.-smoothstep(.84,.99,rainBead)),rainShell);
       diffuseColor.rgb*=1.-rainShell*.06*rainBead;
       float lip=1.-smoothstep(.0005,.00125,abs(scanPos.y-.8625)-expression.x*.001);
       diffuseColor.rgb*=1.-.87*expression.x*lip*faceL*(1.-smoothstep(.008,.017,abs(scanPos.x-.004)));
       float eyelid=1.-smoothstep(.0035,.006,abs(scanPos.y-.904));
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.35,.174,.119),expression.y*faceL*eyelid*(1.-smoothstep(.008,.014,abs(abs(scanPos.x-.004)-.020))));
     `);
   }
 });
 // The same scan runs in the yard and in the player's records-office leg.
 const legs=[[r,k,b],[l,j,f]].map(([thigh,shin,foot],i)=>({
   thigh,shin,foot,s:2*i-1,socket:new T.Vector3(),ankle:new T.Vector3(),
   femur:shin.position.length(),calf:foot.position.length(),pitch:0,poleBias:.034
 }));
 const feet=[new T.Vector3(),new T.Vector3()];
 const stepTime=.47,scale=root.scale.x,stepLength=stepTime*1.001;
 const {clamp,lerp,damp}=T.MathUtils;
 function target(i,distance,side,rise,pitch,ground){
   const leg=legs[i],pivot=pitch>0?.114:-.045;
   leg.pitch=pitch;
   const y=.058*Math.cos(pitch)+pivot*sin(pitch)+rise+ground;
   const z=-.023+distance+pivot*(1-cos(pitch))+.058*sin(pitch);
   leg.ankle.set(side,y,z);
   feet[i].set(side,rise,z+.041);
 }
 function walk(t,clock,stop){
   const steps=(t-.35)/stepTime,move=1-stop,cycle=PI*steps;
   const look=S(5.02,6.17,t)-S(7.97,9.45,t);
   const breath=sin(clock*2.77),turn=S(11.37,12.05,t)-S(12.32,13.07,t);
   const sway=-move*sin(cycle+.07),wait=S(7.36,8.22,t);
   const settle=S(7.23,7.51,t)-S(7.51,8.05,t);
   hip.position.y=.493-move*(.025*cos(cycle-.12)**2+.003)-.009*settle;
   hip.position.x=.026*sway+.014*wait;
   hip.rotation.set(0,-.094*move*cos(cycle),.054*sway);
   torso.rotation.set(.022+.013*move*sin(2*cycle)+.005*breath+.032*settle,
     .169*move*cos(cycle-.095)-.134*look-.204*wait,-.094*sway);
   // A boot holds the same world point from heel strike until toe release.
   // Last two imprints are shorter. The pelvis settles between them.
   const imprint=n=>3.94+.35*1.001+stepLength*(Math.min(n,15)+(n>=15?.02:.5));
   for(let i=0;i<2;i++){
     const u=steps-i;
     const last=Math.min(14+i,i+2*Math.floor(u*.5));
     const elapsed=steps-last;
     const advance=last<14;
     const air=advance?S(1.04,1.99,elapsed):0;
     const dz=lerp(imprint(last),imprint(last+2),air);
     const pitch=(advance?.37*S(.93,1.35,elapsed)*(1-S(1.36,1.75,elapsed)):0)
         -.138*(1-S(0,.126,elapsed))-(advance?.138*S(1.65,1.96,elapsed):0);
     const height=(.066+.012*cos(PI*air))*sin(PI*air);
     const floor=(exitFloor(dz-.092)-root.position.y)/scale;
     target(i,(dz-root.position.z)/scale,(2*i-1)*(.046+.004*sin(PI*air)),height,pitch,floor);
   }
   settleLegs(hip,legs);
   neck.rotation.set(-.085-.456*look-.061*turn+.012*breath+.012*move*sin(2*cycle),
     -.59*look-.26*turn+.146*S(7.96,9.88,t),-.075*look-.027*turn+.033*sway);
   const pendulum=(1-S(7.08,7.88,t))*cos(cycle-.37);
   arm.rotation.set(-.37*pendulum-.1*look,0,.058+.04*look);
   elbow.rotation.x=-.138-.077*look+.113*pendulum;
   shoulder.rotation.x=.039*pendulum-.068*look-.03*settle;
   radio.rotation.x=.017*breath-.143*S(9.76,10.42,t)+.045*turn+.042*settle;
 }
 let cadence=0,duck=0,motion=0;
 root.animate=(dt,t,speed,crouch)=>{
   const run=S(1.38,3.5,Math.abs(speed)),stride=.141+.115*run;
   cadence+=dt*speed/(4*stride*scale);
   duck=damp(duck,+crouch,11,dt);motion=damp(motion,S(.05,1,Math.abs(speed)),18,dt);
   const cycle=2*PI*cadence,sway=-motion*sin(cycle),twist=motion*cos(cycle-.08);
   const stance=.5-.126*run;
   hip.position.set((.024-.01*run)*sway,.489-.081*duck-.027*motion*cos(cycle)**2-.021*run,-.018);
   hip.rotation.set(0,-.141*twist,.048*sway);
   torso.rotation.set(.065+.19*run+.39*duck+.011*sin(t*2.8),.32*twist,-.116*sway);
   for(let i=0;i<2;i++){
     const u=(cadence+i*.5+10000)%1;
     const air=clamp((u-stance)/(1-stance),0,1),wave=sin(PI*air);
     const d=2*stride*stance;
     const z=u<stance?d-4*stride*u:-d*cos(PI*air)-2*stride*(1-stance)/PI*sin(2*PI*air)*(1-wave*wave)**3;
     const pitch=motion*((.42+.47*run)*S(stance*.72,stance+.13,u)*(1-S(.34,.82,air))-.11*(1-S(0,.09,u)+S(.81,.98,air)));
     target(i,z*motion,(2*i-1)*(.059-.015*motion+.004*wave),motion*(.043+.09*run)*wave*(1+.41*cos(PI*air)),pitch,0);
   }
   settleLegs(hip,legs);
   neck.rotation.set(-torso.rotation.x*.74+.026*sin(t*2.13),-.19*twist+.051*sin(t),.052*sway);
   arm.rotation.set(.07-(.46+.22*run)*twist,.026*sway,.081+.037*run);
   elbow.rotation.x=-.21-.67*run-.38*duck-.125*twist;
   shoulder.rotation.x=.051*twist-.033*duck;
   radio.rotation.x=.016*sin(t*2.9)-.065*run;
 };
 function speak(t,talk,blink,plead,insist){
   face.value.set(talk,blink,.42*plead+.54*insist);
   jaw.rotation.x=.067*talk;
   radio.rotation.x-=.046*plead+.041*insist;
 }
 return {root,walk,speak,feet,neck};
}
