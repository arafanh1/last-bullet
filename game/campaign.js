import {chooseRide} from './ridePicker.js';
import {dispatch} from './dispatch.js';
import {board,decoder} from './dispatchPanel.js';
import {roadSignals} from './roadSignals.js';
import {evacuees} from './evacuees.js';
import {workbench} from './chip.js';
import {steerVehicle} from './drive.js';
import {roadFight} from './roadfight.js';
import {makeRadar} from './radar.js';
import {terminal} from './records.js';
import {patrolLod} from './patrol.js';
import {motorcycle} from './fleet.js';
import * as T from 'three';
import {weather,castLocal} from './weather.js';
import {streets} from './streets.js';
import {travel} from './travel.js';
import {glb} from './cast.js';
import {biped} from './gait.js';
const $=id=>document.getElementById(id),V=T.Vector3,{clamp,damp,smoothstep}=T.MathUtils;
// Each checkpoint restores the last road junction and the actor in control.
// 0–3 ferry, 4–7 rescue records, 8–14 the last round.
// The passengers need a car. All other jobs accept either vehicle.
const route=[
 [-108,108,'any','Find your spent bullet','The chip inside steers your shots. Brake at the blue signal and inspect the casing.',0,'Inspect'],
 [-36,108,'car','Rescue three survivors','Hold Fire to clear the road. Park beside the three people at Shelter Six.',1,'Board'],
 [108,36,'car','Protect your passengers','Shoot the marked guard to open the route to the ferry. Drive through the crossing.',2,'Cross'],
 [180,-108,'car','Get them to the pier','Park beside the east bank. Help Noor, Anya and Ravi out of the car.',24,'Unload'],
 [180,-108,'any','Prove they survived','The shuttle crew refused boarding. Use Lina’s call to challenge the death records.',3,'Open radio'],
 [180,-108,'any','Restore the missing names','Compare the three wristbands with Six’s list of rescues.',null,'Compare'],
 [180,-108,'any','Call the ferry crew','Tune the radio. Transmit Lina’s evidence to get your passengers aboard.',26,'Transmit'],
 [-108,-36,'any','Take the tram depot','The other shelters are still sealed. Eliminate the guard to reach the power supply.',8,'Rebuild'],
 [-108,-36,'any','Fit the chip','Power up your last round with the steering chip you salvaged.',28,'Rebuild'],
 [-108,-36,'any','Break the shield','You need two codes before lockdown. Start the run when ready.',38,'Start scan'],
 [-108,108,'any','Copy the first code','Drive through the light gate at 40 km/h or more. It turns green at speed.',29,'40 km/h'],
 [36,180,'any','Defend the transmitter','Stop at Freight. Start the second download and fight off the patrols for six seconds.',30,'Download'],
 [36,180,'any','Check the signal','Review the power connection.',31,'Check'],
 [36,180,'any','Can you save Six?','The robot that saved Lina shares power with the locks. Check for a backup before you shoot.',10,'Test backup'],
 [108,-180,'any','Open every shelter','Clear the guard. Fire through both shields to destroy ARGUS. Six will lose power.',39,'Take aim']
];
const relay=[[-180,108],[36,36],[36,-180]];
const grid=[-180,-108,-36,36,108,180];
function nearest(x){return clamp(Math.round((x+180)/72),0,5)*72-180}
function legal(x,z,r=0){return Math.max(Math.abs(x),Math.abs(z))<189-r&&(Math.abs(x-nearest(x))<9.8-r||Math.abs(z-nearest(z))<9.8-r)}
// Recompute from the current street, even halfway between intersections.
// Favor the road ahead when two L-shaped routes have similar lengths.
const length2=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
function direct(a,b,margin=1.7){
 const steps=Math.ceil(length2(a,b)/2);
 for(let i=1;i<steps;i++)if(!legal(a[0]+(b[0]-a[0])*i/steps,a[1]+(b[1]-a[1])*i/steps,margin))return false;
 return true
}
// Reverse breadth-first search across the 36 road junctions. One shared
// cost field per destination, reused between turns by all navigation queries.
const junctions=grid.flatMap(z=>grid.map(x=>[x,z]));
const adjacent=junctions.map(p=>junctions.map((q,j)=>length2(p,q)===72?j:-1).filter(i=>i>=0));
const fields=new Map();
function node(p){return grid.indexOf(nearest(p[0]))+6*grid.indexOf(nearest(p[1]))}
function field(goal){
 if(fields.has(goal))return fields.get(goal);
 const cost=new Uint8Array(36).fill(255),queue=[goal];cost[goal]=0;
 for(let k=0;k<queue.length;k++)for(const j of adjacent[queue[k]]){
   if(cost[j]!==255)continue;
   cost[j]=cost[queue[k]]+1;queue.push(j)
 }
 const steps=adjacent.map((ids,i)=>ids.filter(j=>cost[j]<cost[i]));
 steps.cost=cost;fields.set(goal,steps);return steps
}
function path(a,b,yaw){
 // The steering margin is for cutting across junctions. A car already
 // travelling along the outside lane may continue along its own street.
 // Otherwise a route can tell the driver to go back to a junction they
 // just passed and then drive up the same road in the original direction.
 const vertical=Math.abs(Math.cos(yaw))>=Math.abs(Math.sin(yaw));
 const axis=vertical?0:1;
 const steerable=(from,to)=>(from===a&&Math.abs(from[axis]-to[axis])<8.6)||direct(from,to,4.9);

 if(steerable(a,b))return [a,b];
 const goal=node(b),flow=field(goal);
 let id=node(a),hx=-Math.sin(yaw),hz=-Math.cos(yaw);
 // Either end of this street can lead to the goal. Compare the distance
 // left to walk plus the precomputed cost beyond the first junction.
 let best=length2(a,junctions[id])+72*flow.cost[id],align=-2;
 for(const j of [id,...adjacent[id]]){
   const q=junctions[j],span=length2(a,q),cost=span+72*flow.cost[j];
   if(cost>best+.001||!steerable(a,q))continue;
   const forward=span>1 ? (hx*(q[0]-a[0])+hz*(q[1]-a[1]))/span : 1;
   if(cost<best-.001||forward>align){id=j;best=cost;align=forward}
 }
 const route=[a,junctions[id]];
 while(id!==goal){
   const here=junctions[id];let next,score=-Infinity;
   for(const j of flow[id]){
     const [x,z]=junctions[j],dot=hx*(x-here[0])+hz*(z-here[1]);
     if(dot>score){score=dot;next=j}
   }
   id=next;const q=junctions[id];hx=q[0]-here[0];hz=q[1]-here[1];route.push(q)
 }
 if(length2(route.at(-1),b)>.01)route.push(b);
 for(let i=route.length-2;i>0;i--)if(steerable(route[i-1],route[i+1]))route.splice(i,1);
 while(route.length>2&&length2(a,route[1])<3)route.splice(1,1);
 return route
}
export async function campaign(renderer,cam,small,sound,radio,save,shot,mode,look){
 const scene=new T.Scene(),rain=weather(scene,renderer,small,true);
 const blocks=new T.Group();scene.add(blocks);
 const [paint,show,robot]=await Promise.all([streets(blocks,small),travel(scene),glb('sentry')]);
 const pos=new V(),aim=new V(),eye=new V(),stick={x:0,z:0},touch=new Set();
 let n=0,yaw=0,speed=0,body='car',time=0,hold=0,climbing=0,timer=0,alert=0,flags=0,startYaw=0,turn=0,boom=5,camYaw=0,checkpointTime=0,free=0;
 let home=[-108,150],nearby=-1,mapTime=0,run=0,beep=0;
 const hud=$('city'),map=$('map'),c=map.getContext('2d'),radar=$('radar');
 const ring=new T.Mesh(new T.RingGeometry(2.7,2.85,64),new T.MeshBasicMaterial({color:0xffbc5a,transparent:true,opacity:.93,side:T.DoubleSide}));
 ring.rotation.x=-Math.PI/2;scene.add(ring);
 const patrols=[[108,-121,1],[36,-23,0],[-36,-49,1],[108,-22,0],[-63,108,0],[55,36,0],[156,-108,1],[-148,-108,0],[-180,7,1],[-108,72,0],[15,180,0],[108,81,1],[108,-164,1],[108,29,1],[-108,-46,1]].map(([x,z,flip],i)=>{
  const rig=biped(robot.clone());rig.root.scale.setScalar(2.72);scene.add(rig.root);
  // Patrols only walk. Allow either camera (road and reflected view)
  // to omit their skinned meshes independently with room for a full stride.
  for(const mesh of rig.root.children)if(mesh.isSkinnedMesh){
    mesh.boundingSphere=new T.Sphere(new V(0,.5,0),1.15);
    mesh.frustumCulled=true;
  }
  const lamp=i<4?new T.SpotLight(0xff2321,0,22,.43,.49,1.4):null;if(lamp)scene.add(lamp,lamp.target);
  return {rig,lamp,x,z,sign:flip?1:-1}
 });
 patrolLod(patrols.map(p=>p.rig));

 const dist=([x,z])=>Math.hypot(x-pos.x,z-pos.z);
 castLocal(scene);
 const [people,bench,block,spent]=await Promise.all([evacuees(scene),workbench(renderer,sound),glb('barricade'),glb('copper')]);

 block.rotation.y=-Math.PI/2;block.scale.set(5.2,5.3,16);block.position.set(108,0,23);
 spent.scale.setScalar(.58);spent.rotation.z=1.42;spent.position.set(-108.3,.115,108);
 const beacon=new T.Mesh(new T.CylinderGeometry(.045,.21,1.68,12),new T.MeshBasicMaterial({color:0x67edff,transparent:true,opacity:.62,blending:T.AdditiveBlending,depthWrite:false}));
 beacon.position.set(-108,.9,108);
 scene.add(block,spent,beacon);block.visible=spent.visible=beacon.visible=false;
 const manifest=document.createElement('div');manifest.id='passengerCount';$('orders').append(manifest);
 const strip=document.createElement('div');strip.id='rideCaption';strip.hidden=true;
 strip.innerHTML='<span></span><button>Skip ›</button>';$('game').append(strip);
 let phase='',clock=0,gate=0,haven=null,cleared=0,score=0;
 function protectPickup(){
  // The pier and the first radio call stay safe until the player pulls
  // away or fires. An inaccurate first shot still breaks the truce.
  haven={x:pos.x,z:pos.z,kills:combat.kills};
  for(const p of patrols){p.alert=0;p.wait=1.15}
 }
 const radius=()=>n>=15?job.distance:n===1||n===3?4.9:7;
 function sceneRide(id){
   locked=true;phase=id;clock=0;speed=turn=0;release();look.release();audio(0,false);
  for(const p of patrols){p.rig.root.visible=false;if(p.lamp)p.lamp.intensity=0}
   signs(-1);ring.visible=false;hud.hidden=true;strip.hidden=false;strip.firstChild.textContent={board:'Shelter Six   /   Noor  ·  Anya  ·  Ravi',unload:'East pier   /   Ferry pickup',depart:'Names verified   /   Boarding the shuttle'}[id];
   radio(id==='board'?23:id==='unload'?25:5)
 }
 strip.lastChild.onclick=()=>{clock=people.duration};
 function playRide(dt,keys){
   keys.clear();clock+=dt;time+=dt;
   if(clock>=people.duration){
     const was=phase;strip.hidden=true;phase='';locked=false;look.reset();complete();
     if(was==='depart')radio(27,8);
     return
   }
   show(body,pos,yaw,0,time,false,0,0,true);paint(time,pos);rain(time,pos);
   people.update({n,pos,yaw,cam,time,dt,phase,elapsed:clock,body});
   cam.updateMatrixWorld();
   if(sound.ctx&&Math.floor(clock*3)!==Math.floor((clock-dt)*3)&&clock<7)sound.footstep(sound.ctx.currentTime,Math.floor(clock*3)%2?1:-1,true);
   if(renderer.lastBulletLens)renderer.lastBulletLens(0,0,scene);else renderer.render(scene,cam)
 }
 const combat=roadFight({scene,cam,patrols,sound,legal,direct,mode});
 const signs=roadSignals(scene);
 const draw=makeRadar({radar,map,grid});
 let upload=0,custom=null,actionNote='',noteTime=0,locked=false,journey=false;
 const driving=()=>true;
 const isMap=()=>radar.classList.contains('open');
 const job=dispatch(scene,await glb('coach'),pos,patrols,combat,sound,()=>{mapTime=0;label()},(msg,t)=>warn(msg,t));
 let tune=null,launch=null;
 const jobRoad=(x,z,r)=>legal(x,z,r)&&job.clear(x,z,r);
 const target=()=>route[n]||job.goal||(custom?[...custom,'any','Personal waypoint','Follow the blue route. Change your destination on the map.',null,'Finish']:
   [pos.x,pos.z,'any','Choose a contract',mode()==='touch'?'Tap this card to escort a coach, break a signal jammer or race. Tap the radar to explore.':'Press J for an escort, a signal breach or a race. Set a destination on the map with M.',null,'']);
 const title=()=>n>14?(job.active?'DISPATCH   /   '+job.title.toUpperCase():'FREE RIDE'):n<4?'02   /   EVACUATION':n<7?'02   /   LINA’S EVIDENCE':n===7?'02   /   WEST GATE':n<13?'03   /   SHIELD CODES':'03   /   THE LAST NAME';
 const warn=(msg,duration=2.55)=>{actionNote=msg;noteTime=duration;mapTime=0};
 function label(){
  const goal=target();
  // ARGUS deploys its roof guard only once the codes have been taken.
  // It cannot be picked off hours earlier from the exchange approach.
  patrols[12].disabled=n<14;
  manifest.textContent=n===2||n===3?'3 aboard   ·   Noor, Anya, Ravi':n>=4&&n<=6?'3 waiting   /   ferry shuttle':n>0&&n<8?'Steering chip    /    recovered':n>=9&&n<15?'Last bullet charged    /    '+(n<11?0:n===11?1:2)+' of 2 codes':'';
  if(n>=15)manifest.textContent=job.active?job.status:job.stats.packs?(mode()==='touch'?'Field repairs   /   ':'H   /   Field repairs   × ')+job.stats.packs:'';
  manifest.hidden=!manifest.textContent;
  ring.material.color.setHex(n===0?0x68eaff:gateLocked()||goal[6]==='Guard'?0xff5642:0xffbc5a);
  $('act').textContent=title();$('task').textContent=goal[3];$('where').textContent=goal[4];
  if(n===1&&mode()==='desk')$('where').textContent='Hold F to fire and reload. Park beside the three people at Shelter Six.';
  $('runFast').hidden=true;ring.position.set(goal[0],.052,goal[1]);ring.scale.setScalar(n===1||n===3?1.55:1);$('low').textContent='Brake';
  $('swap').hidden=false;$('swap').textContent=body==='car'?'Bike':'Car';
 }
 function checkpoint(){
  if(!journey){
    cleared=combat.defeated;score=combat.kills;
    save({n,home,flags,free,body,yaw:startYaw,timer:checkpointTime,run,cleared,score});
  }
 }
 let approach=false;
 const startPose=new V();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function enter(data,retry=false){
  job.stop();tune=launch=null;
  upload=0;journey=!!data.journey;custom=null;noteTime=0;locked=false;haven=null;combat.reset(data.cleared||0,data.score||0);nearby=-1;
  n=data.n;gate=0;look.reset();flags=data.flags||0;free=data.free||0;home=data.home||[-108,150];pos.set(home[0],0,home[1]);
  speed=0;alert=0;climbing=0;timer=checkpointTime=data.timer||0;run=data.run||0;
  body=data.body==='bike'&&motorcycle?'bike':'car';
  ring.visible=true;
  if(n===2||n===3)body='car';
  if(n>=4&&n<=6&&Math.hypot(home[0]-180,home[1]+108)>5)home=[180,-108];
  if(n===8||n===9)home=[-108,-36];
  if(n===12||n===13){n=13;timer=checkpointTime=0}
  if(n>2&&n<15)patrols[13].disabled=true;
  if(n>7&&n<15)patrols[14].disabled=true;
  if(n>=10&&n<=12&&!timer)timer=checkpointTime=144+20*count();
  if(n===7&&home[0]===-72)home=[-36,-36];
  pos.set(home[0],0,home[1]);fit();
  yaw=camYaw=startYaw=data.yaw??(n===9?Math.PI/2:0);nearby=-1;turn=0;
  release();
  if(n>=1)protectPickup();
  if(retry)resume(false);else announce();
  label();checkpoint();
 }
 function announce(){
  const line=target()[5];if(line!=null)radio(line);
  resume()
 }
 function resume(lead=true){
  approach=false;
  $('entry').classList.toggle('handoff',approach);
  $('entry').style.opacity='';$('entry').hidden=false;$('entry').firstChild.textContent=title();$('entry').lastChild.textContent=target()[3];hold=2.2;
 }
 // Preserve the remaining card time and any special message (e.g. detection).
 function unpause(){
  $('entry').hidden=!hold;
  hud.hidden=!!(hold||climbing)
 }
 // A retry returns to the checkpoint without replaying its story scene.
 function reset(){if(n>=15&&job.active){startJob(job.id,true);return}enter({n,home,flags,free,body,yaw:startYaw,timer:checkpointTime,run,journey,cleared,score},true)}
 function clearance(){return body==='car'?2.37:body==='bike'?1.25:.33}
 function fit(){
  const margin=clearance()+.05;
  if(!legal(pos.x,pos.z,margin)){
    const x=nearest(pos.x),z=nearest(pos.z);
    if(Math.abs(pos.x-x)<Math.abs(pos.z-z))pos.x=x;else pos.z=z;
    pos.x=clamp(pos.x,margin-189,189-margin);pos.z=clamp(pos.z,margin-189,189-margin)
  }
 }
 function swap(){
  if(hold||locked||isMap())return;
  if(n===2||n===3)return warn('Passengers aboard. Stay in the car.');
  if(Math.abs(speed)>1.65)return warn('Stop with the brake before switching vehicles.');
  body=body==='car'?'bike':'car';fit();speed=turn=0;label();noteTime=0;
 }
 function release(){
  combat.release();touch.clear();stick.x=stick.z=0;radar.classList.remove('open');mapTime=0;
  joystick.firstChild.style.transform='';
 }
 const count=()=>[1,2,4].filter(v=>flags&v).length;
 const guard=()=>({2:13,7:14,14:12})[n];
 const gateLocked=()=>guard()!=null&&!patrols[guard()].dead;
 function complete(){
  if(n===14){combat.release();look.release();shot(2,flags);return}
  if(n>=15){
    if(custom){custom=null;label();warn('Destination reached. Explore or open dispatch.')}
    return
  }
  const previous=n;
  n=n===11?13:n+1;home=[pos.x,pos.z];noteTime=0;
  if(previous!==10&&previous!==2)speed=turn=0;
  if(n===10)timer=115+20*count();
  if(n===13)timer=0;
  if(n===1||n===7||n===14)protectPickup();else haven=null;
  startYaw=yaw;checkpointTime=timer;label();checkpoint();
  if(n===4||n===13){announce();return}
  if(n===5||n===6){if(n===6)radio(26);use();return}
  if(n!==7&&target()[5]!=null)radio(target()[5]);
  const note={1:'Steering chip recovered. Three people need a ride.',2:'All three aboard. Keep them safe.',3:'Crossing clear. Drive to the east bank.',7:mode()==='touch'?'Survivors safe. Tap Bike to ride again.':'Survivors safe. Press V to switch vehicles.',9:'Chip installed. Your last round is ready.',10:'Scanner live. Reach 40 km/h.',11:'First code copied. One to go.',14:'ARGUS sent a guard to the roof. Six is ready.'};
  warn(note[n]||'Checkpoint saved',2.7)
 }
 // Jobs have their own launch position. Retrying restores that position
 // and the original takedown count, without altering the story checkpoint.
 function startJob(id,retry=false){
   if(!retry||!launch)launch={x:pos.x,z:pos.z,yaw,body,score:combat.kills};
   pos.set(launch.x,0,launch.z);body=launch.body;camYaw=yaw=launch.yaw;
   home=[pos.x,pos.z];startYaw=yaw;fit();look.reset();speed=turn=0;
   combat.reset(0,launch.score);release();protectPickup();mapTime=0;noteTime=0;custom=null;
   job.start(id);
   if(retry)warn('Contract restarted')
 }
 function suspend(){
   locked=true;release();look.release();audio(0,false)
 }
 function continueDrive(){
   locked=false;release();look.enable();mapTime=0
 }
 function service(){
   if(!job.stats.packs){warn('Complete a contract to earn a field repair.');return}
   if(combat.hp>=100){warn('Armor already full. Repair saved.');return}
   job.repair();label();warn('Armor and ammunition restored.')
 }
 function showDispatch(result){
   suspend();
   board(job,mode()==='touch',result,command=>{
     if(command==='more'){showDispatch();return}
     if(command==='retry'){startJob(result?result.job:job.id,true)}
     else if(typeof command==='number'){startJob(command)}
     else if(command==='drop'){
       job.stop();combat.reset(0,combat.kills);protectPickup();label();warn('Contract closed.')
     }else if(command==='repair')service();
     continueDrive()
   })
 }
 function resolveJob(outcome){
   const result=job.finish(outcome);
   const points=result.won?combat.kills:launch.score;
   if(!result.won){pos.set(launch.x,0,launch.z);body=launch.body;camYaw=yaw=launch.yaw;look.reset()}
   home=[pos.x,pos.z];startYaw=yaw;speed=turn=0;noteTime=0;
   // Leave the district clear where the driver has just fought.
   cleared=result.won?combat.defeated:0;score=points;
   combat.reset(cleared,score);protectPickup();label();showDispatch(result)
 }
 function decode(){
   suspend();speed=turn=0;
   tune=decoder(job,mode()==='touch',success=>{
     tune=null;
     const result=success==='timeout'?'The signal expired before you could finish the code.':success&&job.unlock();
     if(result){resolveJob(result);return}
     continueDrive()
   })
 }
 function use(){
  if(hold||isMap()||locked)return;
  const close=dist(target())<radius()||n===13;
  if(!close&&nearby<0)return;
  if(Math.abs(speed)>1.65)return warn('Brake to a stop first.');
  if(n>=15&&job.active){
    if(target()[6]==='Guard')return warn('Take out the marked robots first.');
    if(job.use()==='code')decode();
    return
  }
  if(!close){
    flags|=1<<nearby;nearby=-1;radio(18);if(timer>0){timer+=20;checkpointTime+=20}
    checkpoint();warn('Relay captured  /  +20s for lockdown');return
  }
  if(n===1&&body==='bike'){swap();warn('Car ready. Board the survivors.');return}
  if(gateLocked())return warn('Take out the red guard at this junction first.');
  if(n===1||n===3){sceneRide(n===1?'board':'unload');return}
  if(n===2)return warn('Drive through the crossing.');
  if(n===0||n===7||n===8){
    const charge=n!==0;locked=true;look.release();combat.release();audio(0,false);speed=turn=0;
    radio(charge?28:22);
    bench.start(charge,ok=>{locked=false;release();if(ok){if(charge)n=8;complete()}});
    return
  }
  if(n===10)return warn('Get a running start. Cross at 40 km/h or more.');
  if(n===11){if(!upload)upload=6;return}
  if([4,5,6,13].includes(n)){
    locked=true;look.release();combat.release();audio(0,false);speed=0;
    terminal(n,ok=>{locked=false;release();if(ok==='archive')flags|=8;if(ok){if(n===6)sceneRide('depart');else complete()}});return
  }
  complete()
 }
 function action(code){
  if(locked)return;
  if(code==='KeyM'){
    radar.classList.toggle('open');mapTime=0;
    if(isMap()){look.release();combat.release();audio(0,false);touch.clear();stick.x=stick.z=0}
    return;
  }
  if(isMap())return;
  if(code==='KeyJ')journal();
  if(n>=15&&code==='KeyH')service();
  if(code==='KeyE')use();
  if(code==='KeyV')swap();
  if(code==='KeyR')reset()
 }
 function journal(){
  if(locked||hold||isMap()||hud.hidden)return;
  locked=true;look.release();combat.release();audio(0,false);
  if(n>=15){showDispatch();return}
  terminal(n,()=>{locked=false;release()},true)
 }
 const log=document.createElement('span');log.className='log';$('orders').append(log);
 $('orders').onclick=journal;
 $('swap').onclick=swap;$('use').onclick=use;
 radar.onclick=e=>{
  if(isMap()&&n>=15&&!job.active){
    const picked=draw.pick(e);
    if(picked){custom=picked;label();warn('Waypoint set. Follow the cyan route.')}
  }
  action('KeyM')
 };
 const joystick=$('stick');
 function pad(e){
  const b=joystick.getBoundingClientRect();
  const axis=v=>Math.sign(v)*clamp((Math.abs(v)/b.width-.075)/.27,0,1);
  stick.x=axis(e.clientX-b.left-b.width/2);stick.z=axis(b.top+b.height/2-e.clientY);
  joystick.firstChild.style.transform='translate('+stick.x*31+'px,'+(-stick.z*31)+'px)'
 }
 joystick.onpointerdown=e=>{joystick.setPointerCapture(e.pointerId);pad(e)};
 joystick.onpointermove=e=>{if(joystick.hasPointerCapture(e.pointerId))pad(e)};
 joystick.onlostpointercapture=()=>{stick.x=stick.z=0;joystick.firstChild.style.transform=''};
 $('low').onpointerdown=e=>{$('low').setPointerCapture(e.pointerId);touch.add('low')};
 $('low').onlostpointercapture=()=>touch.delete('low');
 $('runFast').onpointerdown=e=>{$('runFast').setPointerCapture(e.pointerId);touch.add('run')};
 $('runFast').onlostpointercapture=()=>touch.delete('run');
 let motor,foot=0,side=1;
 function audio(dt,on){
  const ctx=sound.ctx;if(!ctx)return;
  motor??=sound.road();
  motor(body==='bike',speed,on&&driving()&&!hold);
  if(on&&!driving()&&Math.abs(speed)>.25&&(foot-=dt)<=0){
   foot=1/(1.34+Math.min(2.01,.415*Math.abs(speed)));
   sound.footstep(ctx.currentTime,side=-side,body==='daughter'||Math.abs(speed)<1.6)
  }
 }
 function leave(){look.release();hud.hidden=$('entry').hidden=true;release();audio(0,false)}
 let lastRoute=[],lastEnd=null;
 function overlay(dt){
  const goal=target(),d=dist(goal),open=isMap(),compact=mode()==='touch';
  if((mapTime-=dt)<=0||!lastRoute.length||lastEnd!==n){
    lastRoute=path([pos.x,pos.z],goal.slice(0,2),yaw);mapTime=.065;lastEnd=n;
  }
  const routePoints=lastRoute;
  const routing=n<15||job.active||!!custom;
  log.classList.toggle('dispatch',n>=15);
  const logHint=n>=15?(compact?'Tap for dispatch':'J   /   Night dispatch'):compact?'Tap for story':'J   /   Story so far';
  if(log.textContent!==logHint)log.textContent=logHint;
  routePoints[0][0]=pos.x;routePoints[0][1]=pos.z;
  draw({pos,yaw:camYaw,routePoints,goal,patrols,relay:n>=15?[]:relay,flags,driving:true,compact,open,free,n,dt,routing,busy:job.active,coach:job.bus});
  radar.setAttribute('aria-expanded',String(open));
  if(open)$('mapRelay').textContent=n>=15?job.bus?'Coach':job.active?'Contract':'Free ride':count()+' / 3 relays';
  const next=routePoints[1],after=routePoints[2],distance=length2([pos.x,pos.z],next);
  const dx=next[0]-pos.x,dz=next[1]-pos.z;
  const side=dx*Math.cos(camYaw)-dz*Math.sin(camYaw),ahead=-dx*Math.sin(camYaw)-dz*Math.cos(camYaw);
  const dot=new V(next[0],2,next[1]).project(cam);
  const behind=ahead<0,edge=behind||Math.abs(dot.x)>.8;
  $('pin').classList.toggle('atEdge',edge);
  const x=edge?(side<0?13:87):clamp((dot.x+1)*50,13,87);
  const corner=after&&(dx*(after[1]-next[1])-dz*(after[0]-next[0]));
  const overshot=n!==10&&d<21&&!after&&behind&&Math.abs(side)<-ahead*.53&&Math.cos(camYaw-yaw)>.83;
  const cue=overshot?(compact?'REVERSE':'S   REVERSE'):behind&&Math.abs(side)<-ahead?'U-TURN':edge?(side<0?'◀ LEFT':'RIGHT ▶'):
    after?(corner>0?'RIGHT ↱':'↰ LEFT'):'';
  $('pin').style.left=x+'%';$('pin').style.top=(edge?46:clamp((1-dot.y)*50,32,56))+'%';
  $('meters').textContent=(cue?cue+'   ':'')+Math.round(distance)+' m';
  $('pin').hidden=!routing||d<radius()||n===13||n>=4&&n<=6;
  $('speed').classList.toggle('sensor',n===10||job.racing);
  $('speed').classList.toggle('fast',(n===10||job.racing)&&Math.abs(speed)*3.6>=40);
  $('speed').textContent=(Math.round(Math.abs(speed)*3.6)+' KM/H')+'\n'+(body==='bike'?'BIKE':'CAR')+'   /   '+combat.kills+' DOWN';
  const close=d<radius()||n===13,needCar=goal[2]==='car'&&body!=='car';
  const hint=close?(gateLocked()?'Guard':needCar?'Get car':goal[6]):nearby>=0?'Relay':'';
  const moving=Math.abs(speed)>1.65;
  $('use').textContent=hint||'Use';$('use').disabled=!hint||hint==='Guard'||n===2||n===10||upload>0;
  const prompt=$('promptCity');
  hud.classList.toggle('interact',!!hint&&!$('use').disabled);
  const detail=noteTime>0&&(!hint||upload>0||actionNote.includes('Passengers')||actionNote.includes('Stop'))?actionNote:n===2&&!gateLocked()?'Road clear. Cross the junction.':(n===10||job.racing)&&d<26?(Math.abs(speed)*3.6>=40?'Keep your speed up':'Cross the scanner at 40 km/h or more'):hint==='Guard'?(compact?'Disable the guard':'F  /  Disable the guard'):
    hint&&moving?(compact?'Brake to a stop':'Space  /  Brake to a stop'):
    hint?(needCar?(compact?'Tap Car to switch vehicles':'E  /  Get the car  ·  V  /  Switch'):(compact?'':'E  /  ')+hint):'';
  prompt.classList.toggle('needed',!!detail);prompt.classList.toggle('alarm',!!detail&&compact&&/brake|lockdown|lost|first|before|guard/i.test(detail));
  prompt.hidden=open||(!detail&&compact);
  const text=detail||(compact?'':look.hint||'WASD  Drive   ·   Space  Brake   ·   Mouse  Look   ·   X  Center   ·   F  Fire   ·   V  Switch   ·   M  Map');
  if(prompt.textContent!==text)prompt.textContent=text;
  const countdown=$('countdown');
  if(n>=15){
    const stamp=job.active?job.clock:'';
    countdown.hidden=stamp===''||open;
    if(!countdown.hidden){
      const seconds=Math.ceil(stamp);
      countdown.textContent=typeof stamp==='string'?stamp:Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
      countdown.classList.toggle('urgent',seconds<=20)
    }
    return
  }
  countdown.hidden=timer<=0||n<9||n>12;
  if(!countdown.hidden){
    const seconds=Math.ceil(timer);
    countdown.textContent='LOCKDOWN  '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    countdown.classList.toggle('urgent',seconds<=20);
  }
 }
 function tick(dt,keys){
  if(phase){playRide(dt,keys);return}
  if(locked){keys.clear();if(bench.open)bench.draw(dt);if(tune)tune(dt);return}
  if(isMap()){keys.clear();overlay(dt);return}
  if(!hold)look.enable();
  time+=dt;
  if(n===10&&dist(target())<7&&Math.abs(speed)*3.6>=40){
   complete();warn('First code copied. Defend the transmitter at Freight.');
   if(sound.ctx)sound._strike(null,sound.ctx.currentTime,692,1198,.05,.33,.08)
  }
  if(upload>0){
   if(dist(target())>8){upload=0;warn('Connection lost. Return to the terminal.')}
   else if((upload-=dt)<=0){upload=0;complete()}
   else warn('Downloading   '+Math.round((6-upload)/.06)+'%    ·    Hold position and fire',.3)
  }
  noteTime=Math.max(0,noteTime-dt);
  const drive=true,slow=keys.has('Space')||touch.has('low');
  $('low').classList.toggle('held',slow);
  if(hold>0){hold=Math.max(0,hold-dt);if(!hold){$('entry').hidden=true;release();keys.clear()}}
  if(timer>0&&!hold&&n>=9&&n<=12){
    timer-=dt;if(timer<=0){enter({n:9,home:[-108,-36],flags,timer:115+20*count()});$('entry').lastChild.textContent='Lockdown • retry the ride'}
  }

  const axis=(p,m)=>+keys.has('Key'+p)-+keys.has('Key'+m);
  if(!hold){
    const gas=clamp(axis('W','S')+stick.z,-1,1),steer=clamp(axis('D','A')+stick.x,-1,1);
    const before=pos.z;
    const result=steerVehicle({dt,body,pos,yaw,speed,turn,gas,steer,brake:slow,legal:job.active?jobRoad:legal,clearance:clearance()});
    yaw=result.yaw;speed=result.speed;turn=result.turn;
    if(n===2&&gate<.8&&Math.abs(pos.x-108)<9&&Math.abs(pos.z-23)<3){speed=0;pos.z=before>=23?26.05:19.95}
    if(n>=4&&n<=6||n===9||n===13){speed=turn=0;pos.set(home[0],0,home[1]);yaw=startYaw}
    nearby=n>=15?-1:relay.findIndex((p,i)=>!(flags&(1<<i))&&dist(p)<6);
  }
  const entering=false,lead=0,approachSpeed=0;
  startPose.copy(pos);
  if(hold)$('entry').style.opacity=String(smoothstep(hold,0,.28));
  show(body,startPose,yaw,speed,time,false,0,turn,slow);
  paint(time,pos);rain(time,pos);audio(dt,true);
  const bike=body==='bike',back=bike?5.85:drive?7.52:climbing?6:4.4;
  const view=look.update(dt,speed,yaw);camYaw=view.yaw;
  const targetYaw=camYaw+(reduced.matches?0:.46*hold);
  aim.set(startPose.x,pos.y+(drive?1:body==='daughter'?.89:1.32)+.116*lead,startPose.z);
  eye.copy(aim);
  for(let d=.22;d<back-1.37*lead;d+=.22){
   const x=startPose.x+Math.sin(targetYaw)*d,z=startPose.z+Math.cos(targetYaw)*d;
   if(!climbing&&!legal(x,z,-.07)&&Math.max(Math.abs(x),Math.abs(z))<189)break;
   eye.x=x;eye.z=z
  }
  const reach=Math.hypot(startPose.x-eye.x,startPose.z-eye.z);
  boom=clamp(damp(boom,reach,6,dt),0,reach);
  eye.x=startPose.x+Math.sin(targetYaw)*boom;eye.z=startPose.z+Math.cos(targetYaw)*boom;
  eye.y+=(bike?1.68:drive?2.12:1.12-.87*lead)+3*(1-smoothstep(boom,.35,drive?4.7:2.57));eye.y+=Math.max(6,boom)*.35*view.pitch;aim.y-=(boom+4)*.65*view.pitch;cam.position.copy(eye);
  if(!climbing&&Math.hypot(startPose.x-eye.x,startPose.z-eye.z)<1.6){aim.y=pos.y+.45}
  aim.x-=Math.sin(targetYaw)*4;aim.z-=Math.cos(targetYaw)*4;
  cam.fov=(cam.aspect<.9?77:59)+Math.abs(speed)*.39-10*lead;cam.updateProjectionMatrix();cam.lookAt(aim);cam.updateMatrixWorld();
  people.update({n,pos,yaw,cam,time,dt,phase:'',elapsed:0,body});
  spent.visible=beacon.visible=n===0;beacon.material.opacity=.51+.24*Math.sin(time*5);
  block.visible=n===2;ring.visible=n===0||n===2||n===7||n===8||n===14||n>=15&&(!!custom||job.active&&!job.racing);
  signs(job.racing?10:job.id===1?11:n,pos,speed,target(),time,upload);
  if(n===7||n===14||n===2)ring.material.color.setHex(gateLocked()?0xff5642:0x65ffbd);
  if(n===2&&!gateLocked()){gate=Math.min(1,gate+dt);block.position.y=-2.3*smoothstep(gate,0,1);if(gate>.93&&dist(target())<12)complete()}
  else block.position.y=0;
  const safe=(n>=4&&n<=6||n===13||n===9);
  if(haven&&(Math.hypot(pos.x-haven.x,pos.z-haven.z)>9||keys.has('KeyF')||combat.firing))haven=null;
  if(combat.tick(dt,{pos,yaw,protectedZone:!!haven,viewYaw:targetYaw,speed,body,n,time,keys,uploading:upload>0,active:!hold&&!safe&&n!==0})){
    if(job.active){resolveJob('Your vehicle was disabled. Fight from cover and break line of sight to repair.');return}
    reset();$('entry').lastChild.textContent='Vehicle disabled  /  Checkpoint restored';return
  }
  if(job.active&&!hold){
    const outcome=job.tick(dt,speed);
    if(job.bus&&job.goal[6]!=='Signal')ring.visible=false;
    if(outcome){resolveJob(outcome);return}
  }
  hud.hidden=!!hold;if(!hud.hidden)overlay(dt);
  if(renderer.lastBulletLens)renderer.lastBulletLens(0,0,scene);else renderer.render(scene,cam)
 }
 // One continuous street shot. Both the staging and live game use the
 // same playable body. At t=8.4 the camera matrices match an idle tick.
 let entryTime;
 function startWalk(data){
   enter(data,true);entryTime=time;approach=false;hold=0;hud.hidden=$('entry').hidden=true;
   boom=4.4;camYaw=yaw;ring.visible=false;signs(-1);block.visible=spent.visible=beacon.visible=false;people.update({n:-1,pos,yaw,cam,time,dt:0,body});
   for(const {rig,lamp} of patrols){rig.root.visible=false;if(lamp)lamp.intensity=0}
 }
 function walkIn(t){
   const move=smoothstep(t,1.18,7.83),k=clamp((t-1.18)/6.65,0,1);
   const wide=1-smoothstep(t,-.55,3.56),swing=smoothstep(t,3.18,8.35);
   const side=(2.82-.34*wide)*(1-swing),distance=4.52+wide*6.05+swing*3.0;
   startPose.set(pos.x,0,pos.z+7.1*(1-move));
   time=entryTime+t;
   show(body,startPose,0,7.1*6*k*(1-k)/6.65,time,false);
   paint(time,startPose);rain(time,startPose);
   aim.copy(startPose);aim.y=1.49+.55*wide-.17*swing;aim.z-=swing;
   eye.set(startPose.x+Math.sin(side)*distance,1.54+3.87*wide+.90*swing,startPose.z+Math.cos(side)*distance);
   cam.fov=39+wide*14+20*swing+(cam.aspect<.9?18:0);
   cam.position.copy(eye);cam.lookAt(aim);cam.updateProjectionMatrix();cam.updateMatrixWorld();
   if(renderer.lastBulletLens)renderer.lastBulletLens(0,0,scene);else renderer.render(scene,cam)
 }
 function handover(){
   ring.visible=true;speed=0;boom=7.52;camYaw=yaw;hold=0;time=entryTime+8.4;
   $('entry').hidden=true;mapTime=0;release();label()
 }
 function mount(world,stage){
  if(stage===0){scene.add(blocks);blocks.position.set(0,0,0);return}
  if(stage===3){
    world.add(blocks);blocks.position.set(32,0,36);paint(time,new V(-36,0,-62));return
  }
  const x=stage===1?-108:108,z=stage===1?-36:-108;
  world.add(blocks);blocks.position.set(-x,0,-z);paint(time,new V(x,0,z-24));
 }
 // Exercise road reflection, rain, vehicle lamps, spray, and each
 // actor material while the loading screen is still in place. This path
 // never enters a mission, advances time, triggers radio, or writes a save.
 async function prime(){
   if(!renderer.compileAsync)return;
   const warm=cam.clone(),p=new V(-108,0,150);
   warm.position.set(-108,3,155);warm.lookAt(p);warm.updateMatrixWorld();
   paint(0,p);rain(0,p);
   for(const {rig} of patrols)rig.distancePose(.5,50);
   for(const kind of ['car','bike']){
      show(kind,p,0,0,0);
      await renderer.compileAsync(scene,warm)
   }
 }
 async function prepare(data,drain){
   const x=data.home?.[0]??-108,z=data.home?.[1]??150;
   const at=new V(x,0,z),warm=cam.clone();
   warm.position.set(x,3.3,z+7.3);
   warm.fov=62;warm.updateProjectionMatrix();warm.lookAt(x,1,z-5);
   ring.position.set(x,.052,z-7);paint(0,at);rain(0,at);
   for(const {rig,x:bx,z:bz} of patrols){rig.distancePose(.5,0);rig.root.position.set(bx,0,bz)}
   const bodies=['bike','car'];
   for(const kind of bodies){
     show(kind,at,0,0,0);renderer.render(scene,warm);
     await drain()
   }
 }
 return {startWalk,walkIn,chooseRide,look,get busy(){return !!locked},skipRide(){if(phase)clock=people.duration},handover,enter,action,leave,tick,prime,resume,unpause,reset,checkpoint,release,mount,prepare,get input(){return !hold&&!locked}}
}
