import * as T from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {MeshoptDecoder} from './vendor/meshopt_decoder.module.js';
import {biped} from './gait.js';
import {cores} from './flight.js';
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const models=new Map();
export async function glb(key) {
 if(!models.has(key))models.set(key,loader.loadAsync('./models/'+key+'.glb').then(file=>{
    file.scene.traverse(o=>{if(o.isMesh){o.material.map&&(o.material.map.anisotropy=4);o.frustumCulled=!o.isSkinnedMesh}});
    return file.scene;
 }));
 return (await models.get(key)).clone();
}
export function scaled(model,scale,yaw,x,y,z){
 const at=new T.Group();at.add(model);at.position.set(x,y,z);at.scale.setScalar(scale);at.rotation.y=yaw;return at;
}
// Keep the six coaches, contact shadows and markers in the same bays.
// The coach faces +X locally. The nearest bumper clears the flight lane at x=8.1.
export const motorPool=[
 // x, z, heading, length, paint, marker colour (zero means lights off)
 [15.2,-13.1,Math.PI+.14,11.9,0x788ba3,0xffb051],
 [17.3,-19.4,-.09,10.5,0x9c5442,0xff2813],
 [15.1,-30.9,Math.PI-.158,11.3,0xaca587,0],
 [16.8,-37.6,Math.PI+.04,10.6,0x4d8e92,0xffe7bc],
 [15.5,-48.7,.19,11.4,0x7889a0,0xff2910],
 [16.2,-55.2,Math.PI+.03,11.8,0x98704a,0xffae45]
].map(([x,z,yaw,length,paint,marker])=>({x,z,yaw,length,paint,marker}));

export async function loadCast(scene){
 const [original,coach]=await Promise.all([glb('sentry'),glb('coach')]);
 for(const {x,z,yaw,length,paint} of motorPool){
   const bus=scaled(coach.clone(),length,yaw,x,0,z);
   bus.traverse(m=>{if(m.isMesh){
     m.frustumCulled=true;m.material=m.material.clone();
     m.material.color.setHex(paint);
   }});
   bus.name="Evacuation";scene.add(bus);
 }

 const sentries=cores.map((v,i)=>{
   const rig=biped(original.clone()),actor=rig.root;
   actor.userData.awake=1;
   actor.scale.setScalar(4.22);
   // Stagger the starting depth so the later patrols have room to walk
   // towards the existing shot line while the round covers the distance.
   actor.position.set(v.x+.031,0,v.z-[2.48,2.87,3.24][i]);
   const surface=[],charge={value:1};
   let body;
   actor.traverse(o=>{
     if(!o.isSkinnedMesh)return;
     body=o;surface.push(o.material);bindElbows(o,rig);
     o.material.onBeforeCompile=s=>{
       s.uniforms.charge=charge;
       s.fragmentShader='uniform float charge;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',
       `#include <emissivemap_fragment>
        float glow=smoothstep(.012,.085,diffuseColor.b-diffuseColor.r)*smoothstep(.055,.29,diffuseColor.g);
        totalEmissiveRadiance+=glow*vec3(.03,1.65,3.1)*charge;`);
     };
   });
   scene.add(actor);
   return {actor,rig,surface,charge,body,baseX:actor.position.x,steps:0,delay:0,struck:null,contacts:soleProbes(body)};
 });
 return {sentries,update(t,dt,hits,p,realDt=dt,shooting=false){
   for(let i=0;i<sentries.length;i++){
     const a=sentries[i],hit=i<hits;
     if(hit&&a.struck?.settled)continue;
     // During the opening use absolute audio time, including skips and retries.
     // The shot continues the exact stance at trigger-down on its own clock.
     if(!hit||!a.struck){
       if(shooting)a.steps+=dt*cadence[i];
       else a.steps=watch(t,i);
     }
     if(!hit){a.struck=null;a.delay=0}
     else{
       if(!a.struck)a.struck={time:t,point:p.clone()};
       a.delay+=realDt;
     }
     const {actor,rig,surface,charge}=a,awake=actor.userData.awake;
     pose(rig,i,a.struck?.time??t,a.struck?.point??p,awake,a.steps);
     if(shooting&&a.delay<.27){
       const gap=(a.struck?.point??p).z-actor.position.z-rig.hips.position.z*actor.scale.z;
       defend(rig,i,gap,1-ease(a.delay,.015,.27));
     }
     actor.position.x=a.baseX;actor.rotation.z=0;actor.position.y=0;
     if(hit)collapse(a,i);
     // Same transform as the luminous disc vertices, even during the knockdown.
     const chest=rig.chest;
     cores[i].set(-.007,.803,.067).sub(chest.userData.bind);
     chest.localToWorld(cores[i]);
     const flash=hit?Math.max(0,1-a.delay*6):0;
     for(const m of surface){
       m.color.setScalar(hit?.23+.77*flash:1);
       m.emissive.setRGB(.003*flash,.025*flash,.047*flash);
     }
     charge.value=hit?2*flash:awake*(1+.15*Math.sin(t*4+i));
   }
 }};
}

// Ease in and out of a burst of footfalls without slowing between the two feet.
const ease=(t,a,b)=>T.MathUtils.smoothstep(t,a,b);
function burst(t,start,steps,period){
 const f=T.MathUtils.clamp((t-start)/period,0,steps);
 const ramp=.24;
 const x=f<ramp?f*f/(2*ramp):f>steps-ramp?steps-ramp-(steps-f)**2/(2*ramp):f-ramp/2;
 return x*steps/(steps-ramp);
}
const cadence=[2.83,2.52,2.39],stride=[.146,.153,.14];
function watch(t,i){
 const clock=t-.28*i;
 return burst(clock,.05,2,.88)+burst(clock,15.34,i===1?1:2,.91);
}
function pose(rig,i,t,p,awake,beats){
 const {chest,head,legs}=rig;
 const advance=rig.walk(beats,stride[i]);
 const phase=t*1.3+i*2.08,search=Math.sin(phase*.76)*Math.cos(phase*.31);
 const eyeX=i===1?5:0,eyeZ=rig.root.position.z+advance*rig.root.scale.z;
 const distance=Math.max(3,p.z-eyeZ);
 const follow=T.MathUtils.clamp(Math.atan2(p.x-eyeX,distance),-.52,.52);
 const lift=T.MathUtils.clamp(Math.atan2(3.8-p.y,distance),-.37,.34);
 const alert=ease(t,14.2,15.65)*awake,scan=search*(.33-.26*alert);
 chest.rotation.y+=.27*follow+.27*scan;
 chest.rotation.x+=.016*Math.sin(phase*1.26)+.049*(1-awake);
 head.rotation.y+=.73*follow+.73*scan;
 head.rotation.x+=lift*alert+.035*Math.sin(phase*.91)+.145*(1-awake);
 for(const leg of legs){
   leg.upper.rotation.x+=.046*Math.sin(phase*1.32+leg.s);
   leg.forearm.rotation.x-=.1*alert+.044*Math.cos(phase);
   leg.hand.rotation.z+=.034*Math.sin(phase*1.86+leg.s);
 }
}

// The inside edge of the sentry elbow plate narrows above the forearm.
// Bind the entire plate to the arm, blending back at the shoulder seam.
function bindElbows(body,rig){
 const {position,skinIndex,skinWeight}=body.geometry.attributes;
 const bones=body.skeleton.bones;
 for(let j=0;j<position.count;j++){
   const x=position.getX(j),y=position.getY(j);
   if(y<.61||y>.786||Math.abs(x)<.12+.39*Math.max(0,.69-y))continue;
   const {forearm,upper}=x>0?rig.left:rig.right;
   const elbow=ease(y,.664,.691);
   const seam=1-ease(y,.736,.786)*(1-ease(Math.abs(x),.12,.135));
   skinIndex.setXYZW(j,bones.indexOf(forearm),bones.indexOf(upper),bones.indexOf(rig.chest),0);
   skinWeight.setXYZW(j,1-elbow,elbow*seam,elbow*(1-seam),0);
 }
}

// Read the incoming round in depth. Anticipation leads the reaching hand,
// so slowing the shot also slows the response without changing its timing.
function defend({chest,head,legs},i,gap,weight){
 const ready=1-ease(gap,i===0?9:12,i===0?14:21);
 if(!ready)return;
 const reach=1-ease(gap,1.2,i===0?9.8:12.5),wind=ready*(1-reach);
 const side=i===0?-1:1;
 chest.rotation.z+=side*weight*(.031*wind-.021*reach);
 chest.rotation.x+=weight*(-.047*wind+.046*reach);
 head.rotation.z-=side*weight*(.18*wind+.086*reach);
 head.rotation.y+=side*weight*(.24*wind-.13*reach);
 head.rotation.x+=weight*(.201*reach-.11*wind);
 for(const {s,upper,forearm,hand} of legs){
   const lead=s===side,both=i===2;
   const guard=weight*(lead?ready:both?1-ease(gap,6,15):.65*ready);
   // First intercepts palm out, second throws an elbow up by the visor,
   // third closes a two-handed guard. Keep the chest lane open between them.
   const high=i===1&&lead,active=lead||both;
   const thrust=both&&!lead?1-ease(gap,1.5,8):reach;
   const pitch=active?-.32-(high?.58:1.05)*thrust:.56-.34*thrust;
   const flare=active?.64-(high?.35:.56)*thrust:.38+.27*thrust;
   const elbow=active?-1.12+(high?-.57:.73)*thrust:-.95;
   upper.rotation.x+=(pitch-upper.rotation.x)*guard;
   upper.rotation.z+=(s*flare-upper.rotation.z)*guard;
   upper.rotation.y+=s*(high?-.17:both?-.065:.06)*guard;
   forearm.rotation.x+=(elbow-forearm.rotation.x)*guard;
   forearm.rotation.z+=s*(high?-.34:-.11)*guard;
   hand.rotation.x-=guard*(.27+.52*thrust);
   hand.rotation.z+=s*.18*guard;
 }
}

// Sample extremal vertices per plate once. During the roll, estimate the support
// plane from these skinned vertices rather than letting the shoulder cross the floor.
function soleProbes(body){
 const {position,skinIndex,skinWeight}=body.geometry.attributes;
 // Include diagonal extrema so rotated elbows and foot edges are probed.
 const dirs=[];
 for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)if(x||y||z)dirs.push([x,y,z]);
 const best=new Float32Array(dirs.length*body.skeleton.bones.length).fill(-Infinity);
 const probes=new Int32Array(best.length).fill(-1);
 for(let i=0;i<position.count;i++){
   const bone=skinWeight.getX(i)>.5?skinIndex.getX(i):skinIndex.getY(i);
   const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
   for(let k=0;k<dirs.length;k++){
     const d=dirs[k],key=bone*dirs.length+k,v=x*d[0]+y*d[1]+z*d[2];
     if(v>best[key]){best[key]=v;probes[key]=i}
   }
 }
 return [...new Set(probes)].filter(i=>i>=0).map(index=>({index,torso:position.getY(index)>.5,x:0,y:0}));
}
const probe=new T.Vector3();
function collapse(a,i){
 const {hips,chest,head,legs}=a.rig,side=i===1?-1:1,t=a.delay;
 const kick=ease(t,0,.14)*(1-ease(t,.17,.6));
 // The first buckling knee opens a path for the chase camera. The shoulder
 // follows under the body's weight and rebounds once on the pavement.
 const buckle=ease(t,.035,.44),drop=.64*buckle+.36*ease(t,.24,.91);
 const recoil=ease(t,.91,1.035)*(1-ease(t,1.035,1.26));
 const roll=drop-.052*recoil;
 hips.rotation.z+=side*1.39*roll;
 hips.rotation.x-=.24*drop;
 hips.position.z-=.119*drop+.055*kick;
 chest.rotation.x-=.49*kick+.22*drop;
 chest.rotation.z+=side*(.19*kick+.169*roll);
 head.rotation.x+=.35*drop-.24*kick;
 for(const leg of legs){
   const near=leg.s===-side;
   leg.thigh.rotation.x-=(near?.84:.48)*buckle;
   leg.thigh.rotation.z-=leg.s*(.19*drop+(near?0:.302)*ease(t,.63,1.36));
   leg.shin.rotation.x+=(near?1.32:.81)*buckle;
   leg.foot.rotation.x-=.2*drop;
   leg.upper.rotation.z+=leg.s*(.29*kick+(near?-.46:-.42)*drop);
   leg.upper.rotation.x+=.31*kick-(near?.86:.32)*drop;
   leg.forearm.rotation.x-=.43*drop;
   if(!near){
     const down=ease(t,.47,1.26);
     leg.upper.rotation.z-=leg.s*.28*down;
     leg.forearm.rotation.z-=leg.s*.42*down;
   }
 }
 a.actor.updateMatrixWorld(true);
 // Solve a single support line through the low points of the upper and
 // lower armour. One low toe alone cannot balance a horizontal sentry.
 const settle=ease(t,.38,.97);
 for(const p of a.contacts){
   a.body.getVertexPosition(p.index,probe);p.x=probe.x;p.y=probe.y;
 }
 let slope=0;
 if(t>=1.36){
   // Check the final rigid pose once. Store only the lowest vertex per
   // horizontal bin, then sleep this actor until a restart.
   const pos=a.body.geometry.attributes.position;
   const supports=new Map();
   for(let j=0;j<pos.count;j++){
     a.body.getVertexPosition(j,probe);
     const torso=pos.getY(j)>.5,k=Math.floor(probe.x*400)+(torso?2048:0);
     if(!supports.has(k)||probe.y<supports.get(k).y)supports.set(k,{x:probe.x,y:probe.y,torso});
   }
   a.struck.rest=Array.from(supports.values());a.struck.settled=true;
 }
 const points=a.struck.rest||a.contacts;
 if(settle>0){
   for(let iteration=0;iteration<4;iteration++){
     let top,bottom,high=Infinity,low=Infinity;
     for(const p of points){
       const y=p.y+p.x*slope;
       if(p.torso){if(y<high){top=p;high=y}}
       else if(y<low){bottom=p;low=y}
     }
     const span=top.x-bottom.x;
     if(Math.abs(span)<.07)break;
     slope=T.MathUtils.clamp((bottom.y-top.y)/span,-.48,.48);
   }
 }
 const angle=settle*Math.atan(slope),sin=Math.sin(angle),cos=Math.cos(angle);
 let min=Infinity;
 for(const p of points)min=Math.min(min,p.y*cos+p.x*sin);
 a.actor.rotation.z=angle;
 a.actor.position.x=a.baseX+sin*hips.position.y*a.actor.scale.y;
 a.actor.position.y=-a.actor.scale.y*min;
}

