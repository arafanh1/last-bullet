import * as T from 'three';

// The two special units commit to a firing lane. Evading the red beam or
// interrupting the Warden with a precision round beats trading armor.
const sentry={kind:'sentry',title:'SENTRY',hp:100,lead:0,color:0xff7546,scale:2.72};
const gunner={kind:'gunner',title:'GUNNER',hp:164,lead:.52,color:0xff9c43,scale:2.82};
const warden={kind:'warden',title:'WARDEN',hp:238,lead:.89,color:0xfa7764,scale:3.06};
const units={sentry,gunner,warden};
const marks=[
 {at:0,mark:'I',reload:1.72,power:1,repair:7,delay:5,perk:''},
 {at:3,mark:'II',reload:1.12,power:1,repair:7,delay:5,perk:'Quick reload'},
 {at:6,mark:'III',reload:1.12,power:1.24,repair:7,delay:5,perk:'Damage +24%'},
 {at:10,mark:'IV',reload:1.12,power:1.24,repair:12,delay:3.6,perk:'Fast repair'}
];
export const rank=kills=>marks[kills>=10?3:kills>=6?2:kills>=3?1:0];

// Both the near skin and the VAT mesh share a bind-space paint mask.
// The role is a uniform, so dispatch can change the same unit in place.
export function prepareUnit(p,i,scene){
 p.start={x:p.x,z:p.z,kind:[3,12,14].includes(i)?'warden':[1,6,10,13].includes(i)?'gunner':'sentry'};
 p.lockPoint=new T.Vector3();p.lastSeen=new T.Vector3();p.fireLane=new T.Vector3();
 const ink=p.ink={value:new T.Vector3()};
 for(const o of p.rig.root.children){
   if(!o.isMesh||o===p.gun||!o.material.emissive)continue;
   const mat=o.material,compile=mat.onBeforeCompile;
   mat.customProgramCacheKey=()=>o.isSkinnedMesh?'watch-armor-skin':'watch-armor-vat';
   mat.onBeforeCompile=shader=>{
     compile.call(mat,shader);
     shader.uniforms.plate=ink;
     shader.vertexShader='varying vec3 rfPart;\n'+shader.vertexShader.replace('#include <begin_vertex>',
       '#include <begin_vertex>\nrfPart=position;');
     shader.fragmentShader='varying vec3 rfPart;\nuniform vec3 plate;\n'+shader.fragmentShader
       .replace('#include <color_fragment>',`#include <color_fragment>
         float heavy = step(1.5,plate.x);
         vec3 paint = mix(vec3(1.,.275,.022),vec3(.55,.71,.87),heavy);
         float shoulder = smoothstep(.105,.138,abs(rfPart.x))*step(.715,rfPart.y);
         float panel = max(shoulder,step(.262,rfPart.y)*step(rfPart.y,.388));
         float stripe = step(.783,rfPart.y)*step(rfPart.y,.804);
         float masking = max(max(panel,stripe),heavy*.6)*step(.5,plate.x);
         diffuseColor.rgb=mix(diffuseColor.rgb,paint*(.23+diffuseColor.g*.83),masking*.83);
       `)
       .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
         vec3 power=mix(vec3(1.,.105,.014),vec3(.035,1.,.85),plate.z);
         float core=1.-smoothstep(.039,.055,length(rfPart.xy-vec2(-.007,.803)));
         float lines=step(.5,plate.x)*shoulder*stripe;
         totalEmissiveRadiance += power*(core*step(.03,rfPart.z)+lines*.66)*(.38+plate.y*2.5);
       `);
   };
 }
 const ray=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({transparent:true,depthWrite:false,fog:false,toneMapped:false}));
 ray.visible=false;ray.frustumCulled=false;scene.add(ray);p.ray=ray;
}
export function equip(p,x=p.start.x,z=p.start.z,kind=p.start.kind){
 const kit=Object.hasOwn(units,kind)?units[kind]:sentry;
 Object.assign(p,{x,z,kit,hp:kit.hp,dead:false,alert:0,disabled:false,wait:0,burst:0,recoil:0,impact:0,fall:0,
   heading:p.sign>0?0:Math.PI,reinforcement:false,vent:0,lockedOn:false,search:0,braced:false,repeat:0,pressure:0});
 p.rig.root.scale.setScalar(kit.scale);
 p.rig.root.position.set(x,0,z);p.rig.root.rotation.set(0,p.heading,0,'YXZ');
 p.gun.scale.setScalar(kit===warden?.54:kit===gunner?.5:.47);
 p.ray.visible=false;p.ray.material.color.setHex(kit.color);
 p.ink.value.set(kit===warden?2:kit===gunner?1:0,0,0);
 p.tag.dataset.role=kit.kind;p.tag.hidden=true;
 p.surface.forEach(([m,c])=>m.emissive.copy(c));
}
export function alarm(p,shot){
 if(p.alert<=0)p.wait=p.kit.lead+(shot?.35:.8);
 p.alert=shot?7:Math.max(p.alert,4)
}
export function stopCharge(p){
 if(p.lockedOn){p.lockedOn=false;p.burst=0;p.wait=Math.max(p.wait,p.kit.lead+.18)}
 p.ray.visible=false;
}
function vent(p,secs){
 p.burst=0;p.vent=secs;p.wait=secs+p.kit.lead+.19;p.lockedOn=false;p.ray.visible=false;
}
// Return false while tracking, winding up or cooling down. A completed shot
// returns hit damage (zero on a miss), with its world endpoint in 'to'.
// An elite can angle its plates against repeated shots from the same lane.
// Changing position, taking cover or using a scope defeats this adaptation.
export function track(p,pos,dt,chasing,scope,speed){
 if(chasing){p.lastSeen.copy(pos);p.search=3.2}
 else p.search=Math.max(0,p.search-dt);
 p.pressure=Math.max(0,p.pressure-dt);
 if(!chasing||scope||Math.abs(speed)>3||p.pressure===0||pos.distanceToSquared(p.fireLane)>2.25){
   p.repeat=0;p.braced=false
 }
}
export function engage(p,dt,pos,speed,car,from,to){
 const kit=p.kit;
 p.wait-=dt;
 if(kit!==sentry&&p.wait<kit.lead){
   if(!p.lockedOn){
     p.lockedOn=true;p.lockPoint.copy(pos);p.lockPoint.y=1;
   }
   const ray=p.ray,len=from.distanceTo(p.lockPoint);
   const charge=p.burst?1:1-p.wait/kit.lead;
   p.ink.value.y=.45+1.2*charge;
   ray.visible=true;ray.position.copy(from);ray.lookAt(p.lockPoint);ray.position.lerp(p.lockPoint,.5);
   ray.material.opacity=.62+.36*charge;
   const width=(.021+.019*charge)*Math.max(1,p.d/40);
   ray.scale.set(width,width,len)
 }
 if(p.wait>0)return false;
 p.recoil=1;
 if(kit===sentry){
   p.wait=++p.burst%2===1?.21:1.15;
   const lands=Math.random()<T.MathUtils.clamp(.98-p.d*.003-Math.abs(speed)*.023,.24,.95);
   to.copy(pos);to.y=1;
   if(!lands){to.x+=Math.random()<.5?-2.95:2.95;to.y=.16}
   return lands?(p.reinforcement?6:car?7:9):0
 }
 to.copy(p.lockPoint);
 const missed=Math.hypot(pos.x-to.x,pos.z-to.z)>(car?2.4:1.45);
 if(missed)to.y=.18;
 if(kit===gunner){
   if(++p.burst<(p.braced?4:3))p.wait=.165;else vent(p,1.22);
   return missed?0:p.reinforcement?5:car?7:8
 }
 vent(p,1.72);
 return missed?0:(car?26:29)+(p.braced?10:0)
}

export function strike(p,scope,power,pos,speed){
 if(p.kit.lead&&!scope&&Math.abs(speed)<3&&p.vent<=0){
   if(!p.repeat)p.fireLane.copy(pos);
   p.braced=++p.repeat>=2;
   p.pressure=1.12;
 }
 const heavy=p.kit===warden;
 const pierce=scope&&heavy&&p.lockedOn;
 if(pierce)vent(p,1.35);
 const raw=scope?65:p.d>48?21:34;
 const factor=p.vent>0?(heavy?1.85:1.35):heavy?(scope?.86:.41):1;
 const block=p.braced&&!scope&&p.vent<=0;
 const damage=Math.round(raw*power*factor*(block?.46:1));
 p.hp=Math.max(0,p.hp-damage);p.impact=1;
 return (pierce?'INTERRUPT ':block?'BLOCK ':p.vent>0?'CRIT ':heavy&&!scope?'PLATE ':'')+damage
}
export function signal(p,touch){
 if(p.braced&&p.vent<=0&&p.kit===gunner)return touch?'MOVE / AIM':'MOVE / Q';
 if(p.braced&&!p.lockedOn&&p.vent<=0)return touch?'MOVE / AIM':'MOVE / Q';
 if(p.kit===warden){
   if(p.lockedOn)return touch?'MOVE / AIM+FIRE':'DODGE / Q + F';
   return p.vent>0?'CORE OPEN':touch?'AIM TO PIERCE':'Q TO PIERCE'
 }
 if(p.kit===gunner)return p.lockedOn?'DODGE BURST':p.vent>0?'RELOADING':'';
 return ''
}
