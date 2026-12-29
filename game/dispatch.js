import * as T from 'three';

const V=T.Vector3;
const gates=[[-108,180],[-180,36],[-108,-180],[108,-108],[180,36],[36,180]];
const towers=[[-108,-36],[108,-108]];
const key='lb.dispatch.v1';
export const contracts=[
 ['Last Bus','Escort','Protect a coach carrying 18 people. Stay close and destroy both ambushes before the coach loses its armor.'],
 ['Dead Air','Signal breach','Two jammers are blocking calls for help. Defeat their guards, then echo each radio code before lockdown.'],
 ['Night Circuit','Time trial','Launch at the south gate. Cross six scanners at 40 km/h or more. Beat the clock and your best time.']
];
const blank=()=>({wins:[0,0,0],best:[0,0,0],packs:0});
function load(){
 try{
   const d=JSON.parse(localStorage.getItem(key));
   if(d&&['wins','best'].every(k=>Array.isArray(d[k])&&d[k].length===3&&d[k].every(v=>Number.isFinite(v)&&v>=0))&&Number.isInteger(d.packs)&&d.packs>=0&&d.packs<=3)return d;
 }catch{}
 return blank()
}

// Use the existing shuttle mesh in its own lane. The eastbound model's
// front is +X, which keeps its door on the passenger-side kerb.
function motorcoach(scene,model){
 const root=new T.Group();root.visible=false;scene.add(root);
 const bounds=new T.Box3().setFromObject(model,true),dim=bounds.getSize(new V());
 const shell=new T.Group();shell.add(model);root.add(shell);
 const mid=bounds.getCenter(new V());model.position.set(-mid.x,-bounds.min.y,-mid.z);
 shell.scale.set(11.5/dim.x,3.4/dim.y,3.1/dim.z);
 const lamp=new T.MeshBasicMaterial({color:0x54e3ff,toneMapped:false});
 const tail=new T.MeshBasicMaterial({color:0xff3a20,toneMapped:false});
 for(const side of [-1,1]){
   const led=new T.Mesh(new T.BoxGeometry(.78,.16,.25),lamp);
   led.position.set(3,3.31,side*.84);root.add(led);
   const stop=new T.Mesh(new T.BoxGeometry(.14,.46,.15),tail);
   stop.position.set(-5.69,1,side*1.28);root.add(stop)
 }
 const glow=new T.PointLight(0x15d4ff,10,8,1.7);glow.position.set(-4,.72,-1.75);root.add(glow);
 const canvas=document.createElement('canvas');canvas.width=384;canvas.height=104;
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 const marker=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false,fog:false}));
 marker.position.y=4.85;root.add(marker);
 let last='';
 function paint(armor,threat,time,d){
   const tag=threat?'UNDER FIRE':armor+'%   /   COACH',color=threat?'#ff915d':'#8bffdf';
   marker.scale.setScalar(T.MathUtils.clamp(d*.18,3.6,11));marker.scale.y*=104/384;
   marker.position.y=4.15+marker.scale.y*.52;
   lamp.color.setHex(Math.sin(time*12)>0?0x45e7ff:0xbafdff);
   glow.intensity=7+Math.sin(time*12)*5;
   if(tag===last)return;
   last=tag;
   const g=canvas.getContext('2d');g.clearRect(0,0,384,104);
   g.fillStyle='#05101ded';g.fillRect(8,3,368,81);
   g.fillStyle=color;g.fillRect(8,3,368,6);g.textAlign='center';
   g.font='600 51px Rail, sans-serif';g.fillText(tag,192,61,337);
   g.beginPath();g.moveTo(173,83);g.lineTo(192,102);g.lineTo(211,83);g.fill();tex.needsUpdate=true
 }
 return {root,paint}
}

export function dispatch(scene,model,pos,patrols,combat,sound,changed,warn){
 const bus=motorcoach(scene,model),coach=bus.root.position,end=new V(),stats=load();
 let id=-1,stage=0,elapsed=0,hull=100,velocity=0,shots=0,wave=0,grace=0;
 let foes=[],blocked=false,apart=false,pattern=[],limit=0,strikes=0;
 let objective=null;
 const store=()=>{try{localStorage.setItem(key,JSON.stringify(stats))}catch{}};
 const living=()=>foes.filter(i=>!patrols[i].dead);
 const note=(hz,volume=.17)=>{
   if(sound.ctx)sound._strike(null,sound.ctx.currentTime,hz,hz*.87,.11,volume,.18)
 };
 function goal(x,z,title,detail,action=''){
   objective=[x,z,'any',title,detail,null,action];changed()
 }
 function stop(){
   id=-1;stage=0;foes=[];objective=null;bus.root.visible=false;
   for(const p of patrols)p.dispatch=false
 }
 function deploy(markers){
   for(const p of patrols)p.dispatch=false;
   foes=[];
   for(let [i,x,z,kind] of markers){
     if(Math.hypot(x-pos.x,z-pos.z)<10){
       if(id===0||z===-108)x+=17;
       else z-=17
     }
     combat.deploy(i,x,z,kind);patrols[i].dispatch=true;foes.push(i)
   }
 }
 function jammer(){
   const [x,z]=towers[stage];
   // Replace the usual north gate sentry, don't stack the Warden over it.
   if(stage===1)patrols[0].disabled=true;
   deploy(stage===0?[[14,x,z-8,'warden']]:[[12,x-4,z-13,'warden'],[6,x+17,z,'gunner']]);
   pattern=Array.from({length:stage?5:3},()=>Math.floor(Math.random()*3));
   // Never present a full burst consisting of a single, repeated tone.
   if(pattern.every(k=>k===pattern[0]))pattern[1]=(pattern[0]+1)%3;
   goal(x,z,'Silence jammer '+(stage+1),'Destroy the marked '+(stage?'guards':'Warden')+'. Stop in the ring to copy the signal.','Guard')
 }
 function gate(){
   const [x,z]=gates[stage];
   goal(x,z,'Scanner '+(stage+1)+' of 6','Cross the light at 40 km/h or faster. A slow pass costs time.')
 }
 function start(job){
   stop();id=job;velocity=elapsed=wave=shots=strikes=0;hull=100;blocked=apart=false;
   limit=id===1?135:130;
   if(id===0){
     // Never materialize inside a parked player.
     const x=Math.abs(pos.x+86)<12&&Math.abs(pos.z-112.5)<8?-109:-86;
     coach.set(x,.018,112.5);bus.root.visible=true;
     // Reserve the eastbound corridor for the ambush. Patrols off this
     // road remain active and can still fire from the intersections.
     for(const i of [4,11])patrols[i].disabled=true;
     goal(x,106,'Meet the coach','Stop alongside the blue coach. Signal the driver when you are ready.','Signal')
   }else if(id===1)jammer();
   else goal(-108,108,'Take the start','Stop on the line. Start the clock when ready, then head south.','Start')
 }
 function use(){
   if(id===2&&stage===0&&objective[6]==='Start'){gate();note(650);return}
   if(id===0&&stage===0){
     stage=1;goal(coach.x,106,'Escort the coach','Stay within 45 m. Repel the ambushes ahead. Keep the right lane clear.');note(580);
     return
   }
   if(id===1&&!living().length)return 'code';
 }
 function unlock(){
   if(id!==1)return;
   if(++stage===2)return 'won';
   jammer();warn('First link restored. The second jammer has two guards.',3.4);note(510)
 }
 function ambush(){
   ++wave;velocity=0;shots=0;grace=2.8;
   const x=wave===1?-12:106;
   // Both formations are on the through road so a driver can engage
   // from either lane. Never move their post behind a building.
   const shift=Math.abs(pos.x-x)<12&&Math.abs(pos.z-108)<10?17:0;
   deploy(wave===1?[[13,x+shift,104,'gunner']]:[[12,x+shift,105,'warden'],[14,x+14+shift,111,'gunner']]);
   goal(x+shift,108,'Ambush '+wave+' of 2','Shoot the marked '+(wave===1?'gunner':'robots')+' before they disable the coach.');note(233)
 }
 function convoy(dt){
   const d=coach.distanceTo(pos);
   bus.paint(hull,foes.length,elapsed,d);
   if(!stage)return;
   if(foes.length){
     const attackers=living();
     if(!attackers.length){
       foes=[];note(710);apart=blocked=false;
       goal(coach.x,106,'Escort the coach',wave===1?'Road clear. Watch for a second attack.':'Last stretch. Stay with the coach to the river.')
     }else{
       grace-=dt;
       if(grace<=0){
         const shooter=attackers[shots%attackers.length];
         end.copy(coach);end.y=1.5;end.x+=5.4;
         if(combat.barrage(shooter,end))hull=Math.max(0,hull-5);
         ++shots;grace=attackers.length===1?1.48:1.02
       }
       if(!hull)return 'The coach lost its armor. Attack the marked gunners as soon as they appear.';
       return
     }
   }
   const obstacle=Math.abs(pos.z-coach.z)<4.1&&pos.x>coach.x&&pos.x-coach.x<10;
   if(obstacle!==blocked||apart!==(d>45)){
     blocked=obstacle;apart=d>45;
     goal(coach.x,106,blocked?'Move out of its lane':apart?'Rejoin the coach':'Escort the coach',
       blocked?'Move into the left lane so the coach can pass.':apart?'The driver is waiting. Get within 45 m.':'Cover the coach on its way to the river.')
   }
   velocity=blocked?0:T.MathUtils.damp(velocity,apart?0:9.6,2.8,dt);
   coach.x=Math.min(167,coach.x+dt*velocity);objective[0]=coach.x;
   if(wave===0&&coach.x>=-46||wave===1&&coach.x>=71)ambush();
   if(coach.x>=167&&d<36)return 'won'
 }
 function tick(dt,speed){
   if(id<0)return;
   elapsed+=dt;
   if(id===0)return convoy(dt);
   if(id===1){
     if(elapsed>=limit)return 'The jammers locked you out. Copy each burst in order before time expires.';
     if(objective[6]==='Guard'&&foes.length===2&&living().length===1){
       foes=living();
       const [x,z]=towers[stage];
       const unit=foes[0]===12?'Warden to the north':'gunner to the east';
       goal(x,z,'One guard left','Shoot the '+unit+'. Use the scope to aim from cover.','Guard')
     }
     if(objective[6]==='Guard'&&!living().length){
       const [x,z]=towers[stage];
   // Replace the usual north gate sentry, don't stack the Warden over it.
   if(stage===1)patrols[0].disabled=true;
       goal(x,z,'Echo the signal','Stop inside the ring and open the jammer. Remember the order of the lights.','Decode');note(645)
     }
     return
   }
   if(objective[6]==='Start'){elapsed=0;return}
   if(elapsed>=limit)return 'The timer expired. Take wide turns and build speed before each scanner.';
   if(Math.hypot(pos.x-objective[0],pos.z-objective[1])<7&&Math.abs(speed)*3.6>=40){
     if(++stage>=6)return 'won';
     note(685+60*stage);gate();warn('Scanner '+stage+' cleared',1.4)
   }
 }
 function repair(){
   if(!stats.packs)return false;
   combat.reward();stats.packs--;store();note(770);return true
 }
 function finish(result){
   const won=result==='won',job=id;
   const record=won&&(!stats.best[job]||elapsed<stats.best[job]);
   let detail=result;
   if(won){
     ++stats.wins[job];if(record)stats.best[job]=elapsed;
     const pack=stats.packs<3;
     stats.packs=Math.min(3,stats.packs+1);store();
     detail=['All 18 passengers reached the river. Coach armor '+hull+'%.','Both channels restored. Dispatch can hear the shelters again.','Six gates cleared at speed. The district route is yours.'][job];
     detail+=' '+(pack?'One field repair earned.':'Field repairs full.');
     combat.reward();note(845)
   }else note(162);
   stop();return {won,job,detail,record,elapsed}
 }
 return {start,stop,tick,finish,use,unlock,repair,stats,note,
   // Pressing an incorrect key costs five seconds on both the field
   // and terminal clocks. The terminal follows simulation time.
   penalty(){elapsed+=5;strikes++},
   get sequence(){return pattern},get wrong(){return strikes},
   get id(){return id},get active(){return id>=0},get goal(){return objective},
   get title(){return contracts[id]?.[0]||'Free ride'},
   get distance(){return id===0?11:7},
   get clock(){return id===0?'COACH  '+hull+'%':id===2&&objective[6]==='Start'?'':Math.max(0,limit-elapsed)},
   get status(){return id===0?'18 aboard   /   '+wave+' of 2 ambushes':id===1?stage+' of 2 restored':id===2?'Best   /   '+(stats.best[2]?stats.best[2].toFixed(1)+' s':'—'):''},
   get bus(){return id===0?[coach.x,coach.z]:null},
   get racing(){return id===2&&objective[6]!=='Start'},
   clear(x,z,r){
     return id!==0||Math.abs(x-coach.x)>5.74+r||Math.abs(z-coach.z)>1.5+r
   }
 }
}
