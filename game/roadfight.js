import {kit,unlock} from './loadout.js';
import {alarm,engage,equip,prepareUnit,rank,signal,stopCharge,strike,track} from './fireteam.js';
import * as T from 'three';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

const V=T.Vector3,{damp,clamp,smoothstep}=T.MathUtils,turn=a=>Math.atan2(Math.sin(a),Math.cos(a));
const $=id=>document.getElementById(id);
const range=148;

// One draw per carbine. The receiver, magazine, heat shield, optics and
// muzzle brake share vertex colours. The same weapon fits the vehicle mount.
function carbine(){
 const parts=[];
 function part(x,y,z,w,h,d,color,round=false,tilt=0){
   const g=round?new T.CylinderGeometry(w,w,d,12).rotateX(Math.PI/2):new T.BoxGeometry(w,h,d);
   g.rotateX(tilt).translate(x,y,z);
   const c=new T.Color(color),a=new Float32Array(g.attributes.position.count*3);
   for(let i=0;i<a.length;i+=3)c.toArray(a,i);
   g.setAttribute('color',new T.BufferAttribute(a,3));parts.push(g)
 }
 const shell=0x4e6274,rail=0x182231,edge=0x95a7ac;
 part(0,.06,-.18,.124,.14,.25,rail);
 part(0,.059,.12,.16,.19,.43,shell);
 part(0,-.083,.144,.106,.21,.124,rail,false,-.24);
 part(0,.046,.48,.086,0,.52,edge,true);
 part(0,.046,.78,.045,0,.35,rail,true);
 part(0,.046,.97,.074,0,.17,shell,true);
 part(0,.046,1.06,.061,0,.021,rail,true);
 part(0,.15,.1,.079,.068,.17,rail);
 part(0,.212,.08,.052,0,.32,rail,true);
 part(0,.212,.236,.043,0,.022,0xff7437,true);
 for(let i=0;i<6;i++)part(0,.046,.295+i*.065,.093,0,.032,rail,true);
 return new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.48,metalness:.46,emissive:0x090f18}))
}

// Bounded pool of world-space traces and hot fragments. Depth testing keeps
// the impact behind its cover even as the chase camera swings around a turn.
function ballistics(scene){
 const pool=[],unit=new T.BoxGeometry(1,1,1),dir=new V();
 let i=0;
 for(let k=0;k<96;k++){
   const mesh=new T.Mesh(unit,new T.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false,fog:false}));
   mesh.visible=false;scene.add(mesh);pool.push({mesh,vel:new V(),life:0})
 }
 function pulse(pos,color,width,len,duration){
   const fx=pool[i++%pool.length],m=fx.mesh;
   m.visible=true;m.material.color.setHex(color);m.material.opacity=1;
   m.position.copy(pos);m.scale.set(width,width,len);fx.vel.set(0,0,0);
   fx.life=fx.duration=duration;return fx
 }
 function fire(a,b,enemy,impact,rail=false){
   const color=rail?0xff9751:enemy?0xff5631:0xffeab5,len=a.distanceTo(b);
   const beam=pulse(a,color,rail?.104:enemy?.038:.031,len,rail?.24:.145);
   beam.mesh.lookAt(b);beam.mesh.position.lerp(b,.5);
   pulse(a,color,.19,.27,.072).mesh.lookAt(b);
   if(!impact)return;
   for(let j=0;j<10;j++){
     dir.set(Math.random()-.5,Math.random()-.22,Math.random()-.5).normalize();
     const p=pulse(b,j%2?color:0xffac42,.034,.22,.14+Math.random()*.2);
     p.vel.copy(dir).multiplyScalar(3+Math.random()*7);p.mesh.lookAt(dir.add(b))
   }
 }
 function update(dt){
   for(const p of pool){
     if(!p.mesh.visible)continue;
     if((p.life-=dt)<=0){p.mesh.visible=false;continue}
     if(p.vel.lengthSq()){p.mesh.position.addScaledVector(p.vel,dt);p.vel.y-=dt*15}
     p.mesh.material.opacity=Math.min(1,p.life*1.7/p.duration)
   }
 }
 return {fire,update}
}

export function roadFight({scene,cam,patrols,sound,legal,direct,mode}){
 const world=$('world'),city=$('city'),orders=$('orders');
 const deck=document.createElement('div'),status=document.createElement('div');
 deck.id='roadFight';status.id='roadShield';deck.hidden=status.hidden=true;
 deck.innerHTML='<div id="rfHurt"></div><div id="rfSight"><i></i><b></b></div><button id="rfAim" aria-pressed="false">Aim</button><button id="rfFire">Fire</button>';
 status.innerHTML='<span>ARMOR</span><i><b></b></i><strong>100</strong><em>9/9</em><span id="rfRank"></span><small>F Fire · Q Scope</small>';
 city.append(deck);orders.append(status);
 const sight=$('rfSight'),trigger=$('rfFire'),scope=$('rfAim'),notice=sight.lastChild;
 const normalFog=scene.fog?.density;
 const gun=carbine(),fx=ballistics(scene),lights=patrols.map(p=>p.lamp).filter(Boolean);
 scene.add(gun);
 const mount=new T.Mesh(new T.CylinderGeometry(.1,.16,.24,12),gun.material.clone());
 mount.material.vertexColors=false;mount.material.color.setHex(0x263845);scene.add(mount);
 const bracket=new T.Mesh(new T.BoxGeometry(.48,.09,.16),mount.material);scene.add(bracket);
 for(const [i,p] of patrols.entries()){
   p.gun=gun.clone();p.rig.root.add(p.gun);p.gun.scale.setScalar(.47);
   p.tag=document.createElement('i');p.tag.className='rfTag';p.tag.innerHTML='<b></b>';deck.append(p.tag);
   p.target=new V();p.screen=new V();
   p.surface=p.rig.root.children.filter(o=>o.isMesh&&o!==p.gun&&o.material.emissive).map(o=>[o.material,o.material.emissive.clone()]);
   prepareUnit(p,i,scene);
 }
 let rounds=9,hp,kills,rest,cool,hit,hurt,toast,zoom,focus,assault,enabled=false;
 const mark=$('rfRank'),perk=document.createElement('div');
 perk.id='rfPerk';status.append(perk);
 let level,upgrade=0,shotCall='',lastKill='';
 let down=false,queued=false,right=false,aimToggle=false,manual=false,mx=0,my=0,touchFire=false;
 const muzzle=new V(),endpoint=new V(),aim=new V(),axis=new V(),normal=new T.Quaternion();

 world.addEventListener('mousedown',e=>{
   if(!enabled||mode()!=='desk'||(e.button!==0&&e.button!==2))return;
   e.preventDefault();
   if(e.button===2)right=true;
   else down=queued=true
 });
 world.addEventListener('contextmenu',e=>{if(enabled)e.preventDefault()});
 window.addEventListener('mouseup',e=>{
   if(e.button===0)down=false;
   if(e.button===2)right=false
 });
 function stop(){down=right=manual=queued=false;focus=null}
 document.addEventListener('pointerlockchange',stop);
 window.addEventListener('blur',stop);
 world.addEventListener('lb-aim-tap',e=>{
   if(!enabled)return;
   mx=e.detail.x;my=e.detail.y;manual=queued=true
 });
 trigger.onpointerdown=e=>{e.preventDefault();trigger.setPointerCapture(e.pointerId);touchFire=queued=true;manual=false};
 trigger.onlostpointercapture=()=>touchFire=false;
 scope.onclick=()=>{aimToggle=!aimToggle;manual=false;scope.setAttribute('aria-pressed',String(aimToggle))};
 function release(){
   enabled=down=queued=right=aimToggle=manual=touchFire=false;focus=null;zoom=0;
   deck.hidden=status.hidden=true;gun.visible=mount.visible=bracket.visible=false;
   city.classList.remove('rfZoom','rfLock');world.classList.remove('rfReady','rfPrecision');
   scope.setAttribute('aria-pressed','false');fx.update(1);
   if(normalFog)scene.fog.density=normalFog;
   for(const p of patrols)stopCharge(p)
 }
 function reset(defeated=0,score=0){
   release();rounds=9;hp=100;kills=score;rest=cool=hit=hurt=toast=assault=0;
   level=rank(kills);unlock(kills);upgrade=0;perk.hidden=true;perk.textContent='';
   mark.textContent='Mk '+level.mark;
   patrols.forEach((p,i)=>{
     equip(p);p.step=i;
     if((defeated>>i)&1){p.dead=true;p.hp=0;p.fall=1;p.rig.root.visible=false}
   })
 }
 function reward(){
   hp=100;rounds=9;cool=hurt=0;
 }
 // Job ambushes reuse existing rigs and restore the original roster on reset.
 function deploy(index,x,z,kind='gunner'){
   const p=patrols[index];
   if(!p||!Number.isFinite(x)||!Number.isFinite(z))return false;
   if(focus===p)focus=null;
   equip(p,x,z,kind);p.rig.root.visible=true;
   return true
 }
 function barrage(index,to){
   const p=patrols[index];
   if(!enabled||!p||p.dead||p.disabled||!to)return false;
   p.gun.localToWorld(muzzle.set(0,.046,1.07));
   const dist=muzzle.distanceTo(to);
   fx.fire(muzzle,to,true,true);
   report(true,dist,false,0);
   p.recoil=1;
   return true
 }
 reset();
 function report(enemy,dist,impact,pan){
   const c=sound.ctx;if(!c)return;
   const t=c.currentTime,s=c.createBufferSource(),g=c.createGain(),level=enemy?.42/(1+dist*.032):.58;
   s.buffer=sound.report;s.playbackRate.value=enemy?1.56:1.02;g.gain.value=level;
   s.connect(g).connect(sound.output);s.start(t);
   if(impact)sound._strike(null,t+.045,enemy?460:1890,enemy?110:560,.18,.23,1.2,.002,pan)
 }
 function pose(p,d,dt){
   const {rig,gun}=p,root=rig.root;
   p.ink.value.y=p.dead?0:p.vent>0?1.5:p.recoil;
   p.ink.value.z=p.vent>0?1:0;
   rig.distancePose(.5+.49*Math.sin(p.step*Math.PI),d);
   // Remove root motion from the full walking clip. Keep the barrel on the
   // wrist while the shoulder absorbs recoil and the other arm swings.
   const near=rig.root.children.some(o=>o.isSkinnedMesh&&o.visible);
   if(near){
     const travel=rig.walk(2+p.step%2,.189);rig.hips.position.z-=travel;
     const arm=rig.right;
     arm.upper.rotation.set(-.4-p.recoil*.26,0,.045);
     arm.forearm.rotation.set(-1.03,0,0);
     rig.chest.rotation.y*=.3;rig.chest.rotation.x-=p.impact*.32;
     for(const joint of [rig.hips,rig.chest,arm.upper,arm.forearm,arm.hand])joint.updateMatrix();
     gun.position.copy(arm.hand.position).applyMatrix4(arm.forearm.matrix).applyMatrix4(arm.upper.matrix).applyMatrix4(rig.chest.matrix).applyMatrix4(rig.hips.matrix);
   }else gun.position.set(-.21,.68,.136);
   gun.rotation.x=(p.alert?Math.atan2(.94,Math.max(2,d)):.33)-p.recoil*.23;
   if(p.dead){
     p.fall=Math.min(1,p.fall+dt*1.9);
     root.rotation.x=-1.46*p.fall*p.fall;root.position.y=.31*p.fall;
     root.visible=p.fall<1
   }
   for(const [m,c] of p.surface)m.emissive.copy(c).addScalar(p.impact*1.33)
 }
 // Reuse the distant non-gate sentries for the two Freight approaches.
 // Keep the encounter state through a cancelled upload so retries never
 // resurrect an enemy or stack several waves at one terminal.
 function defend(dt,pos){
   const local=patrols[10];
   function reinforce(p,x,z){
     if(!p)return;
     if(x!=null){
       equip(p,x,z);
       p.heading=Math.atan2(pos.x-x,pos.z-z);p.rig.root.rotation.set(0,p.heading,0,'YXZ');
     }
     p.reinforcement=true;p.alert=7;p.wait=1.22+p.kit.lead
   }
   if(!assault){
     if(local&&!local.dead&&local.rig.root.position.distanceTo(pos)<53)reinforce(local);
     else reinforce(patrols[6],89,180)
   }
   if(assault<2.4&&assault+dt>=2.4)reinforce(patrols[8],36,125);
   assault+=dt
 }
 function tick(dt,{pos,yaw,viewYaw=yaw,speed,body,n,time,keys,active,uploading=false,protectedZone=false}){
   if(!active&&enabled)release();
   if(active&&!enabled){enabled=true;deck.hidden=status.hidden=false;world.classList.add('rfReady')}
   const secs=active?dt:0,bike=body==='bike',car=body==='car',touch=mode()==='touch';
   const assist=keys.has('KeyF')||touchFire,scoping=right||aimToggle||keys.has('KeyQ');
   const W=innerWidth,H=innerHeight,live=[],points=[pos.x,pos.z];
   const guard=patrols[({2:13,7:14,14:12})[n]];
   if(uploading&&active)defend(dt,pos);
   const centered=!touch&&!manual&&!assist&&!keys.has('KeyQ');
   const useMouse=manual||centered;
   const tx=manual?mx:W*.5,ty=manual?my:H*(useMouse?.5:.43);
   world.classList.toggle('rfPrecision',!!scoping);
   cool-=secs;if(!rounds&&cool<=0)rounds=9;hit-=secs;hurt-=secs;toast-=secs;rest+=secs;
   if(rest>level.delay)hp=Math.min(100,hp+secs*level.repair);
   upgrade-=secs;perk.hidden=upgrade<=0;
   fx.update(secs);
   for(const p of patrols){
     const root=p.rig.root,r=root.position;
     p.tag.hidden=true;p.ray.visible=false;
     p.vent=Math.max(0,p.vent-secs);
     if(p.disabled||p.dead&&p.fall>=1){root.visible=false;continue}
     p.impact=Math.max(0,p.impact-6*secs);p.recoil=Math.max(0,p.recoil-secs*5);
     if(p.dead){pose(p,0,secs);continue}
     let dx=pos.x-r.x,dz=pos.z-r.z,d=Math.hypot(dx,dz);
     const forward=(dx*Math.sin(p.heading)+dz*Math.cos(p.heading))/Math.max(.01,d);
     const clear=d<range&&direct([r.x,r.z],points);
     if(!protectedZone&&active&&clear&&(d<16||d<(p.kit.lead?62:47)&&forward>.47||d<61&&Math.abs(speed)>12))alarm(p,false);
     else p.alert=Math.max(0,p.alert-secs);
     const chasing=p.alert>0&&clear&&!protectedZone;
     const armored=p.kit.kind==='warden';
     if(!chasing)stopCharge(p);
     track(p,pos,secs,chasing,scoping,speed);
     // Once sight breaks, hunt the last visible position, never the hidden player.
     const searching=!clear&&active&&!protectedZone&&p.alert>0&&p.search>0;
     const following=chasing||searching;
     const horizontal=Math.abs(p.x-(Math.round((p.x+180)/72)*72-180))>9;
     const posted=p===guard||p===patrols[12]||p===patrols[13]||p===patrols[14];
     const wave=Math.sin(time*.24+p.step*.03+p.x+p.z)*(posted?.44:1);
     const pursuit=p.lockedOn?p.lockPoint:searching?p.lastSeen:pos;
     const gx=following?pursuit.x:p.x+(horizontal?wave*7:0),gz=following?pursuit.z:p.z+(horizontal?0:wave*7);
     const span=Math.hypot(gx-r.x,gz-r.z);
     const goal=span>.21?Math.atan2(gx-r.x,gz-r.z):p.heading+Math.sin(time+p.x)*.36;
     const angle=turn(goal-p.heading);
     p.heading+=clamp(angle,-secs*(following?6:3),secs*(following?6:3));
     const standOff=armored?15:p.kit.kind==='gunner'?22:9;
     const step=p.lockedOn||p.vent>0?0:Math.min(span,secs*(following?(armored?1.92:3.12):1.21))*Math.max(0,Math.cos(angle))*(chasing?smoothstep(span,standOff,standOff+7):1);
     const x=r.x+Math.sin(p.heading)*step,z=r.z+Math.cos(p.heading)*step;
     if(legal(x,z,1.75)&&(!posted||Math.hypot(x-p.x,z-p.z)<3.7||!following)){
       r.set(x,0,z);p.step+=step/.514
     }
     root.rotation.y=p.heading;root.visible=d<range&&(clear||d<26);
     if(root.visible)pose(p,d,secs);
     if(!clear||!active)continue;
     p.d=d;p.target.set(r.x,p.rig.root.scale.y*.78,r.z);live.push(p);
     if(!chasing||Math.abs(angle)>.31)continue;
     if(p.kit.lead||p.wait<=dt)p.gun.localToWorld(muzzle.set(0,.046,1.07));
     const damage=engage(p,dt,pos,speed,car,muzzle,endpoint);
     if(damage===false)continue;
     if(damage){hp=Math.max(0,hp-damage*kit().damage);rest=0;hurt=.43}
     fx.fire(muzzle,endpoint,true,true,armored);report(true,d,!!damage,clamp((dz*Math.sin(viewYaw)-dx*Math.cos(viewYaw))/Math.max(1,d),-.9,.9))
   }
   live.sort((a,b)=>a.d-b.d);
   lights.forEach((lamp,i)=>{
     const p=live[i];lamp.intensity=p&&p.d<52?(p.alert?93:62):0;
     if(lamp.intensity){
       const r=p.rig.root.position;
       lamp.color.setHex(p.vent>0?0x28ffdc:p.kit.color);
       lamp.position.set(r.x,2.24,r.z);lamp.target.position.set(r.x+Math.sin(p.heading)*10,0,r.z+Math.cos(p.heading)*10)
     }
   });
   if(!active)return false;
   function labelUnit(p,showInfo){
     p.tag.classList.toggle('hot',!!p.alert);
     p.tag.classList.toggle('guard',p===guard||p.dispatch);
     p.tag.classList.toggle('charged',p.lockedOn||p.braced&&p.vent<=0);
     p.tag.classList.toggle('vent',p.vent>0);
     p.tag.classList.toggle('elite',showInfo);
     const info=showInfo?(p===guard||p.dispatch?'◆ ':'')+p.kit.title+' '+p.hp:'';
     const hint=showInfo?signal(p,touch):'';
     if(p.tag.dataset.info!==info)p.tag.dataset.info=info;
     if(p.tag.dataset.hint!==hint)p.tag.dataset.hint=hint;
     p.tag.firstChild.style.transform='scaleX('+p.hp/p.kit.hp+')'
   }
   function pick(show){
     let choice=null,best=Infinity;
     for(const p of live){
       const v=p.screen.copy(p.target).project(cam);
       if(v.z>1||v.z< -1||Math.abs(v.x)>.99||Math.abs(v.y)>.99)continue;
       const x=p.sx=(v.x+1)*W*.5,y=p.sy=(1-v.y)*H*.5;
       const h=H/(Math.tan(cam.fov*Math.PI/360)*Math.max(3,cam.position.distanceTo(p.target)));
       if(show){
         const special=!!p.kit.lead;
         const showInfo=p===guard||p.dispatch||special&&(p.d<58||p.alert>0||scoping);
         p.tag.hidden=false;
         const anchor=clamp(x,showInfo?62:18,W-(showInfo?62:18));
         const ty=Math.max(showInfo?42:10,Math.round(y-h*.48-12));
         p.tag.style.transform='translate('+Math.round(anchor)+'px,'+ty+'px)';
         labelUnit(p,showInfo)
       }
       const diff=Math.hypot(x-tx,(y-ty)*.72);
       const radius=useMouse?Math.max(touch?47:scoping?16:23,h*.52):Math.max(64,W*(scoping?.3:touch?.29:.22));
       const score=diff*.6+p.d*.31-(p===guard&&!useMouse?W*.23:0);
       if(diff<=radius&&score<best){choice=p;best=score}
     }
     return choice
   }
   if(!scoping||centered)focus=null;
   else if(!live.includes(focus))focus=pick(false);
   zoom=damp(zoom,+scoping,15,dt);
   if(zoom>.001){
     if(!centered){
       normal.copy(cam.quaternion);
       if(focus)aim.copy(focus.target);
       else aim.set(pos.x-60*Math.sin(viewYaw),1.9,pos.z-60*Math.cos(viewYaw));
       cam.lookAt(aim);cam.quaternion.slerp(normal,1-zoom)
     }
     cam.fov*=1-.65*zoom;cam.updateProjectionMatrix();cam.updateMatrixWorld()
   }
   if(normalFog)scene.fog.density=normalFog*(1-.42*zoom);
   const candidate=pick(true);
   // A roof mount can traverse behind us. Close pursuers still need to
   // be in clear sight of the vehicle, even when outside the camera frame.
   const flank=live.find(p=>p===guard&&p.d<24)||live.find(p=>p.alert&&(p.d<15||p.reinforcement&&p.d<70||p.lockedOn&&p.d<36));
   const priority=!useMouse&&flank&&(flank===guard||!candidate||candidate.d>30||uploading);
   const picked=focus&&!focus.tag.hidden?focus:priority?flank:candidate;
   const target=picked&&!picked.disabled&&!picked.dead?picked:null;
   const behind=target&&target.tag.hidden;
   let x=target&&!centered?target.sx:tx,y=target&&!centered?target.sy:ty;
   if(behind){
     const dx=target.target.x-pos.x,dz=target.target.z-pos.z;
     x=W*(dx*Math.cos(viewYaw)-dz*Math.sin(viewYaw)>0?.83:.17);y=H*.53
   }
   gun.visible=mount.visible=(car||bike)&&zoom<.48;
   gun.scale.setScalar(car?1.04:.73);
   const side=bike?.4:car?.39:.35;
   gun.position.set(pos.x+side*Math.cos(yaw),car?2.13:bike?.89:1.43,pos.z-side*Math.sin(yaw));
   mount.position.copy(gun.position);mount.position.y-=.115;
   bracket.visible=bike&&zoom<.48;
   if(bike){
     bracket.position.copy(gun.position).lerp(pos,.45);bracket.position.y=.706;
     bracket.rotation.y=yaw
   }
   if(target)endpoint.copy(target.target);
   else {
     axis.set(x*2/W-1,1-y*2/H,.8).unproject(cam).sub(cam.position).normalize();
     endpoint.copy(gun.position);
     for(let k=1;k<=range;k++){
       endpoint.add(axis);
       if(!legal(endpoint.x,endpoint.z,0)||endpoint.y<.04)break
     }
   }
   gun.lookAt(endpoint);
   if((down||queued||assist)&&cool<=0){
     queued=false;rounds--;cool=!rounds?level.reload:(scoping?.59:.235)*kit().interval;
     if(car||bike)gun.localToWorld(muzzle.set(0,.046,1.07));else muzzle.copy(gun.position);
     fx.fire(muzzle,endpoint,false,!!target||endpoint.y<.1);report(false,0,!!target,0);
     for(const p of live)if(p===target||p.d<53||p.target.distanceTo(endpoint)<8)alarm(p,true);
     if(target){
       hit=scoping?.51:.22;shotCall=strike(target,scoping,level.power*(scoping?kit().aim:kit().normal),pos,speed);
       if(!target.tag.hidden)labelUnit(target,target.tag.classList.contains('elite'));
       if(!target.hp){
         target.dead=true;target.alert=0;target.tag.hidden=true;kills++;toast=.88;
         stopCharge(target);lastKill=target.kit.title+' DOWN';
         const next=rank(kills),earned=unlock(kills);
         if(next!==level){
           level=next;upgrade=3.5;
           mark.textContent='Mk '+level.mark;
           perk.textContent=earned?earned+(touch?'  /  Pause':'  /  L'):'↑ Mk '+level.mark+'  /  '+level.perk;
           perk.hidden=false;
           if(sound.ctx)sound._strike(null,sound.ctx.currentTime+.24,492,984,.13,.34,.73)
         }
         if(focus===target)focus=null;
         if(sound.ctx)sound._strike(null,sound.ctx.currentTime+.062,197,33,.33,.46,.46)
       }
     }
     if(manual)manual=false
   }
   sight.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)';
   sight.classList.toggle('lock',!!target);sight.classList.toggle('hit',hit>0);
   const flankThreat=live.find(p=>p.lockedOn&&p.tag.hidden);
   const label=flankThreat?'DODGE  /  '+flankThreat.kit.title:!rounds?'RELOADING':toast>0&&(!target||hit<=0)?lastKill:target?(behind?(x<W*.5?'◀ ':'▶ '):'')+(hit>0?shotCall:Math.round(target.d)+' m'):scoping?'3×':'';
   sight.classList.toggle('warning',!!flankThreat);
   if(notice.textContent!==label)notice.textContent=label;
   notice.style.left=Math.round(clamp(x,65,W-65)-x)+'px';
   $('rfHurt').style.opacity=Math.max(0,hurt*2);
   city.classList.toggle('rfZoom',scoping);
   city.classList.toggle('rfLock',!!target&&Math.abs(x-W/2)<W*.1);
   status.classList.toggle('danger',hp<=30);
   status.querySelector('b').style.transform='scaleX('+clamp(hp*.01,0,1)+')';
   const shown=String(Math.max(0,Math.ceil(hp)));
   if(status.querySelector('strong').textContent!==shown)status.querySelector('strong').textContent=shown;
   const ammo=status.querySelector('em'),labelAmmo=rounds?rounds+'/9':'LOAD';
   if(ammo.textContent!==labelAmmo)ammo.textContent=labelAmmo;
   ammo.style.color=rounds>2?'#f0e9d7':'#ffc263';
   return hp<=0
 }
 return {tick,release,reset,reward,deploy,barrage,get firing(){return down||queued||touchFire},get defeated(){return patrols.reduce((mask,p,i)=>p.dead?mask|(1<<i):mask,0)},get kills(){return kills},get hp(){return hp}}
}
