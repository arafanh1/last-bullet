import {armory,setLabel} from './loadout.js';
import {past,home,caption} from './tape.js';
import {freeLook} from './freeLook.js';
import {uplink} from './uplink.js';
import {afterTime as codaSeconds,makeRelease} from './release.js';
const prelude=4.5;
import {arrival,actionMusic,readReels,reels,roll,cueAt} from './story.js';
import {initFront,loading,noteMode,prefs,menuLabel} from './front.js';
import {makeLens} from './lens.js';
import {direct} from './performers.js';
import * as T from 'three';
import {makeYard} from './yard.js';
import {loadCast,glb} from './cast.js';
import {weather,castLocal} from './weather.js';
import {Flight,cores} from './flight.js';
import {impacts} from './impact.js';
import {Sound} from './sound.js';

const $=q=>document.getElementById(q);
const sounds=new Sound(),held=new Set(),dot=new T.Vector3(),allyPos=new T.Vector3(-11.79,3.58,-25.45);
let state='menu',previous,slowing=false,muted=false,elapsed=0,rollStart=0,endDelay=0,mode=matchMedia('(pointer:coarse)').matches?'touch':'desk',introClock=null;
mode=prefs.mode;muted=prefs.mute;
// Claim the mouse on the vehicle choice itself. A cold load can outlast
// the browser's window for accepting a pointer-lock request.
const driveView=freeLook({canvas:$('world'),mode:()=>mode,onEscape:()=>{
 if(state==='city'&&world&&!world.busy)$('pause').click()
}});
const scene=new T.Scene(),cam=new T.PerspectiveCamera(52,1,.04,420);
const renderer=new T.WebGLRenderer({canvas:$('world'),antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.91;
const isSmall=matchMedia('(pointer:coarse)').matches||innerWidth<700;
const lens=makeLens(renderer,scene,cam,isSmall);
renderer.lastBulletLens=lens;
const yardLayer=new T.Group();scene.add(yardLayer);
const env=weather(scene,renderer,isSmall),yardPromise=makeYard(yardLayer),fx=impacts(scene,isSmall);

try{sounds.preload()}catch{sounds.drops=null}
loading(2,'Loading the evacuation yard');
const [cast,yard,round]=await Promise.all([loadCast(scene),yardPromise,...['copper','father','daughter','rescuer','marksman'].map(glb)]);
fx.bind?.(cast.sentries);
const flight=new Flight(scene,round);
const network=uplink(scene,cores);
function updateCommand(){
 if(chapter!==2)return;
 for(const {actor} of cast.sentries){actor.visible=false;actor.userData.awake=0}
 network.update(true,flight.age,flight.hits)
}
const pad=new Map();
loading(3,'Preparing characters and sound');
window.addEventListener('lb-record',()=>{if(state==='city')radio(50)});
const [director,bank]=await Promise.all([direct(scene,cast,cam,sounds,yard.atlas),readReels()]);
castLocal(scene);
for(const id of ['prelude','command','argus','father'])if(bank.lines[id])sounds.lines[id]=bank.lines[id];
const guide=Array.from({length:7},(_,i)=>{
 const mark=document.createElement('i');mark.className='guide';mark.hidden=true;
 $('markers').appendChild(mark);return mark
});
const dots=Array.from(document.querySelectorAll('.rings i')),probe=new T.Vector3();
const nodes=cores.map((v,i)=>$('c'+i));
const resultText={ground:'The round hit the pavement. Keep the next core inside the ring.',barrier:'The round hit the barricade. Stay above the stripe or swing right.',miss:'The round passed outside the core. Hold the indicated direction until the ring says Release.'};
let actionTrack,autoEnd=0;
let world,chapter=0,progress=null,lastFlags=0,storyClock=0,reel='',track=null,sceneStart=null;
const voice=new Audio(),messages=await (await fetch('./audio/dispatch.json')).json();
const comms=$('comms');
function stopRadio(){voice.onended=null;voice.pause();comms.hidden=true}
function radio(i,reply){
 if(i===1&&reply==null)reply=51;
 if(state==='city'&&(i===3||i===10)){
   queueMicrotask(()=>{if(state==='city')startScene(i===3?'names':'decision')});return
 }
 stopRadio();voice.src='./audio/line'+i+'.mp3';voice.muted=muted;
 comms.firstChild.textContent=messages[i][0];comms.lastChild.textContent=messages[i][1];
 if(actionTrack?.volume&&state==='city')actionTrack.volume.setTargetAtTime(.11,sounds.ctx.currentTime,.08);
 comms.hidden=false;voice.onended=()=>{
   if(actionTrack?.volume&&state==='city')actionTrack.volume.setTargetAtTime(.26,sounds.ctx.currentTime,.36);
   comms.hidden=true;
   if(reply!=null&&state==='city')radio(reply)
 };
 voice.play().catch(()=>{setTimeout(()=>{if(voice.paused)comms.hidden=true},4600)});
}
function loadSave(){
 try{progress=JSON.parse(localStorage.getItem('lb.city.05')||'null')}catch{}
 menuLabel(progress)
}
function save(data){
 progress=data;try{localStorage.setItem('lb.city.05',JSON.stringify(data))}catch{}
}
function nextCheckpoint(){
 return chapter===2?{end:true,flags:lastFlags}:chapter===1?{n:8,home:[-108,-36],flags:lastFlags}:{n:0,home:[-108,150],flags:0}
}
function stage(index){
 chapter=index;flight.command=index===2;network.update(false,0,0);
 for(const {actor} of cast.sentries)actor.visible=true;
 $('goal').querySelector('span').textContent=index===2?'LOCKS':'CORES';
 world?.mount(scene,index);yardLayer.visible=!index;
 for(const o of scene.children)if(o.name==='Evacuation')o.visible=!index;
 scene.fog.color.setHex([0x32506c,0x214a5a,0x663937][index]);
 const lanes=[[0,5,0],[0,-5,0],[0,4.8,-1.7]][index];
 cast.sentries.forEach((a,i)=>{a.baseX=lanes[i]+.031;a.actor.position.z=[-15.78,-33.17,-52.54][i]-(index===2&&i===2?3:0)});
}
function takeShot(index,flags){
 world.leave();stopRadio();lastFlags=flags;save({shot:index,flags});
 stage(index);flight.reset(true);ready();radio(index===1?7:20);
 $('prompt').querySelector('h2').textContent='Through both rings. Destroy ARGUS.';
}
// Yield to the compositor while the city is prepared. No cinematic clock
// starts until shaders, meshes, and the first staged picture are ready.
function present(){return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))}
// Release the main thread while the driver finishes its queued texture
// uploads. Waiting on a GPU fence here keeps startup out of the story clock.
async function presented(){
 const gl=renderer.getContext();
 const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
 if(!fence)return present();
 gl.flush();
 try{
   do{
     await new Promise(frame=>requestAnimationFrame(frame));
   }while(!gl.isContextLost()&&gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)
 }finally{gl.deleteSync(fence)}
}
// Prepare the district in its private scene. Never advance the mission
// or change the live camera while the player is taking the first shot.
let districtPromise,releaseFilm;

function cutToShelter(t,dt){
 if(!releaseFilm)return;
 if(!releaseFilm.running){
   stage(0);
   director.reset();director.visible(false);director.rescueVisible(false);
   cast.sentries.forEach(a=>{a.actor.visible=false;a.actor.userData.awake=0});
   releaseFilm.running=true
 }
 $('subs').hidden=true;
 const loc=$('locator');
 loc.hidden=t>4.2;
 loc.textContent='SHELTER SIX    /    GATES OPEN';
 loc.style.opacity=String(T.MathUtils.smoothstep(t,.22,.8)*(1-T.MathUtils.smoothstep(t,3.42,4.2)));
 $('cinema').style.setProperty('--matte','8.6%');
 $('world').style.opacity=String(T.MathUtils.smoothstep(t,0,.51)*(1-T.MathUtils.smoothstep(t,codaSeconds-1.1,codaSeconds)));
 releaseFilm.frame(t,dt,cam);
 yard.update(t+29,dt,true);env(t+29,3,cast.sentries);
 if(sounds.ctx&&dt>0&&Math.floor(t*3.5)>Math.floor((t-dt)*3.5))sounds.footstep(sounds.ctx.currentTime,Math.floor(t*3.5)%2?1:-1,true);
 lens();
}
function closeShelter(){
 if(!releaseFilm?.running)return;
 releaseFilm.running=false;releaseFilm.hide();
}

function reserveDistrict(){
 if(!districtPromise)districtPromise=import('./campaign.js').then(async ({campaign})=>{
    const district=await campaign(renderer,cam,isSmall,sounds,radio,save,takeShot,()=>mode,driveView);
    if(!releaseFilm){
      releaseFilm=await makeRelease(yardLayer)
    }
    await district.prime();
    return district
 }).catch(err=>{districtPromise=null;throw err});
 return districtPromise
}
async function proceed(data){
 if(data.shot===1)data={n:8,home:[-108,-36],body:'car',flags:data.flags||0};
 lastFlags=data.flags||0;
 const firstArrival=state==='won'&&chapter===0&&data.n===0;
 sounds.unlock();sounds.setMuted(muted);sounds.stopFlight();stopRadio();

 change('loading');loading(1,'Opening the district',data);
 if(!firstArrival&&!data.shot&&!data.end&&mode==='desk')driveView.enable();
 try{
  if(!world){
   const opening=reserveDistrict();
   await present();
   world=await opening;
   loading(2,'Preparing the streets');
   await present();
   // The street lighting compiles different programs than the yard.
   // Warm BOTH sides of the first exchange, even if the campaign starts
   // in the street. Otherwise the first reverse angle can stall the audio clock.
   let readyPass=0;
   await world.prepare(data,async()=>{loading(Math.min(5,2+(++readyPass)),'Preparing people and vehicles');await presented()});
   loading(6,'Restoring the signal');
   await present();
   stageScene('decision',true);showScene(5.5,0);showScene(0,0);
   await presented();
   director.reset();reel='';stage(0);
   cast.sentries.forEach(a=>a.actor.visible=true);
   $('world').style.opacity='';
   $('entry').hidden=false;
  }
  if(data.end){startScene('farewell');return}
  if(data.shot){takeShot(data.shot,data.flags);return}
  stage(0);
  if(data.n===0&&!data.body){driveView.release();data={...data,body:await world.chooseRide()}}
  if(firstArrival&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
    reel='arrival';storyClock=0;world.startWalk(data);change('cinematic');
    showScene(0,0);sceneStart=sounds.ctx?.state==='running'?sounds.ctx.currentTime:null;
    track=roll(sounds,bank,reel,sceneStart);return
  }
  change('city');world.enter(data);
 }catch(err){
  driveView.release();console.error(err);$('entry').hidden=true;$('why').textContent='Could not open the district. '+err.message;$('error').hidden=false;
 }
}
function endTrack(){
 if(track){sounds._close(track);track=null}
}
function stageScene(id,warmup=false){
 stopRadio();endTrack();
 // Shader warm-up is a hidden draw, not a player leaving the car.
 if(!warmup)world?.leave();
 stage(0);
 if(world){
   world.mount(scene,3);yardLayer.visible=false;
   for(const o of scene.children)if(o.name==='Evacuation')o.visible=false
 }
 director.reset();fx.reset();
 flight.reset(true);flight.model.visible=false;
 cast.sentries.forEach(a=>a.actor.visible=false);
 storyClock=0;reel=id;
}
function startScene(id){
 stageScene(id);
 change('cinematic');
 // Set up the first frame before starting dialogue, including a cold resume.
 showScene(0,0);
 sceneStart=sounds.ctx?.state==='running'?sounds.ctx.currentTime:null;
 track=roll(sounds,bank,id,sceneStart);
}
function tapeOff(){
 $('cinema').classList.remove('archive');$('tape').hidden=true;$('world').style.filter='';
}
function epilogue(t,dt){
 const released=t>=past&&t<past+codaSeconds;
 if(released){
   tapeOff();cutToShelter(t-past,dt)
 }else{
   closeShelter();
   if(!yardLayer.visible){
     stage(0);director.reset();director.visible(false);director.rescueVisible(false);
     for(const {actor} of cast.sentries){actor.visible=false;actor.userData.awake=0}
   }
   const then=t<past,local=then?t:t-past-codaSeconds;
   const [depth,radius]=director.tape(local,bank,!then);
   yard.update(41+t,dt,true);env(41+t,3,cast.sentries);
   cam.updateMatrixWorld();
   const exposure=renderer.toneMappingExposure;
   if(then&&t>=13.98&&t<21.02)renderer.toneMappingExposure=.57;
   try{lens(depth,radius)}finally{renderer.toneMappingExposure=exposure}
   $('cinema').style.setProperty('--matte','8.6%');
   $('cinema').classList.toggle('archive',then);
   const edge=(then?past:home)-local;
   $('world').style.opacity=T.MathUtils.smoothstep(local,0,.48)*(1-T.MathUtils.smoothstep(1-edge,0,1));
   $('world').style.filter=then?'saturate(.72) contrast(1.08)':'sepia(.16) brightness(1.06)';
   const loc=$('locator'),tape=$('tape');
   loc.hidden=then?false:local>4;
   loc.textContent=then?'SHELTER 06    /    EARLIER    •    03:47':'EAST GATE    /    DAWN';
   loc.style.opacity=String(T.MathUtils.smoothstep(local,0,.38)*(then?1:1-T.MathUtils.smoothstep(local,3.2,4)));
   tape.hidden=!then||local<3.08||local>26.9;
   if(!tape.hidden){
     const [left,right]=t<7.2?['ARGUS','Shelter sealed']:t<12.25?['Unit 06','Guard duty']:t<17.2?['Shelter sensor','Life detected']:t<20.98?['Order refused','Rescue mode']:t<23.7?['Command link','Disconnected']:['Power source','Gate circuit'];
     if(tape.firstChild.textContent!==left){tape.firstChild.textContent=left;tape.children[1].textContent=right}
     tape.dataset.light=t>=17.2?'free':'alert';
     tape.style.setProperty('--scan',100*local/past+'%')
   }
 }
 const cue=caption(t,messages);$('subs').hidden=!cue;
 if(cue&&$('line').textContent!==cue[1]){$('speaker').textContent=cue[0];$('line').textContent=cue[1]}
}
function showScene(time,dt){
 if(reel==='farewell'&&time>=reels.farewell.duration){
   epilogue(time-reels.farewell.duration,dt);return
 }
 const cue=cueAt(reel,time,messages);
 const loc=$('locator');
 const locationTime=time-(reel==='decision'?4.02:0);
 loc.hidden=locationTime<0||locationTime>2.92;
 if(!loc.hidden){
   loc.textContent={names:'CITY RECORDS   /   EAST ENTRANCE',decision:'COMMAND UPLINK   /   ROOFTOP',farewell:'CITY RECORDS   /   SIGNAL LOST'}[reel];
   loc.style.opacity=T.MathUtils.smoothstep(locationTime,0,.36)*(1-T.MathUtils.smoothstep(locationTime,2.23,2.92))
 }
 $('subs').hidden=!cue.text;
 if(cue.text&&$('line').textContent!==cue.text){
   $('speaker').textContent=cue.speaker;$('line').textContent=cue.text
 }
 if(reel==='arrival'){
   $('world').style.opacity=String(T.MathUtils.smoothstep(time,0,.65));
   loc.hidden=time>2.58;loc.textContent='WEST APPROACH   /   STREET LEVEL';
   $('cinema').style.setProperty('--matte',(8.6*(1-T.MathUtils.smoothstep(time,6.6,8.4)))+'%');
   world.walkIn(time);return
 }
 const [depth,radius]=director.sequence(reel,time,bank,cue);
 yard.update(time,dt,true);env(time,3,cast.sentries);
 cam.updateMatrixWorld();lens(depth,radius);
 const fade=T.MathUtils.smoothstep(time,reels[reel].duration-(reel==='farewell'?1.8:.48),reels[reel].duration);
 $('world').style.opacity=1-fade;
}
function finale(dt){
 storyClock=sceneStart==null?storyClock+dt:sounds.ctx.currentTime-sceneStart;
 if(storyClock>=(reel==='arrival'?arrival:reels[reel]).duration+(reel==='farewell'?past+codaSeconds+home:0))finishScene();
 else showScene(storyClock,dt)
}
function finishScene(){
 if(state!=='cinematic')return;
 tapeOff();closeShelter();endTrack();$('world').style.opacity='';
 if(reel==='arrival'){const heard=storyClock>=4.6;world.handover();change('city');world.tick(0,held);if(!heard)radio(0);return}
 director.reset();stage(0);
 cast.sentries.forEach(a=>a.actor.visible=true);
 if(reel!=='farewell'){change('city');world.resume();return}
 {
   stopRadio();change('ending');endingBackdrop();$('again').hidden=true;
   $('tag').textContent='03 / 03    •    CITY RELEASED';
   $('result').textContent='One more name.';
   $('replay').hidden=false;
   $('lastSignal').hidden=!(lastFlags&8);
   $('lastSignal').textContent='Play Six’s last message';
   $('memorial').hidden=false;
   $('reason').textContent=lastFlags&8?'Six saved Lina. At his signal, you fired. Every gate opened and his heart stopped. Lina kept the three taps. She added his name to the register before taking the ferry home with you.':'Six saved Lina. At his signal, you fired. The gates opened. His heart stopped. Lina couldn’t play his signal again, so she wrote his name beneath the people he saved.';
   $('next').hidden=false;$('next').textContent='Free roam   /   Night dispatch';
   save({n:15,body:'car',home:[36,108],flags:lastFlags})
 }
}
let messageAudio=null;
$('lastSignal').onclick=()=>{
 if(state!=='ending'||!(lastFlags&8))return;
 sounds.unlock();sounds.setMuted(muted);
 if(sounds.ctx&&!muted){
   sounds._close(messageAudio);messageAudio=sounds._group();
   const start=sounds.ctx.currentTime;
   // The same three paired relay tones that Six sent through the radio.
   for(const offset of [.12,.73,1.34]){
     sounds._strike(messageAudio,start+offset,882,848,.1,.205,0,.014,-.15);
     sounds._strike(messageAudio,start+offset+.12,1310,1280,.045,.16,0,.02,-.19)
   }
 }
 $('lastSignal').classList.remove('echo');void $('lastSignal').offsetWidth;
 $('lastSignal').classList.add('echo');
};
$('replay').onclick=()=>{if(state==='ending'){sounds.unlock();sounds.setMuted(muted);startScene('farewell')}};
$('next').onclick=()=>proceed(state==='ending'?progress:nextCheckpoint());
$('resume').onclick=()=>{lastFlags=progress.flags||0;proceed(progress.n>=15?{end:true,flags:lastFlags}:progress)};
loadSave();
function resize(){
 cam.aspect=innerWidth/innerHeight;
 renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt((isSmall?1420000:3686400)/(innerWidth*innerHeight))));
 renderer.setSize(innerWidth,innerHeight,false);
 cam.fov=cam.aspect<1?Math.min(95,56/cam.aspect):49;cam.updateProjectionMatrix();if(state==="ready")idleCam();
 if(state==='ending')endingBackdrop()
}
function endingBackdrop(){
 if(!releaseFilm)return;
 cutToShelter(5.37,0);closeShelter();$('world').style.opacity='';
 director.reset();stage(0);
}
function idleCam(){director.aim(elapsed)}
function choose(m){
 mode=m;document.body.dataset.mode=m;noteMode(m);
 for(const b of document.querySelectorAll('[data-mode]'))if(b.tagName==='BUTTON')b.setAttribute('aria-pressed',b.dataset.mode===m);
 $('launch').textContent=m==='desk'?'Fire  /  Space':'Tap to fire';
 $('hint').textContent=m==='desk'?'Click to fire. Steer with WASD. Hold Shift for focus.':'Use the direction pad to steer. Hold Focus to slow time.';
 $('focus').firstChild.textContent=m==='desk'?'Focus · Shift':'Focus';
}
document.querySelectorAll('button[data-mode]').forEach(b=>b.onclick=()=>choose(b.dataset.mode));
function release(){held.clear();pad.clear();document.querySelectorAll('#pad button').forEach(b=>b.classList.remove('active'));slowing=false;$('focus').classList.remove('active')}
function change(next){
 autoEnd=0;$('replay').hidden=true;
 $('gear').hidden=!(next==='pause'&&previous==='city');if(!$('gear').hidden)setLabel();
 if(messageAudio){sounds._close(messageAudio);messageAudio=null}
 $('lastSignal').hidden=true;$('memorial').hidden=true;
 if(actionTrack){sounds._close(actionTrack);actionTrack=null}
 if(next==='flight'||next==='city')actionTrack=actionMusic(sounds,bank,next==='city');
 release();state=next;document.body.dataset.state=next;
 $('next').hidden=true;$('again').hidden=false;
 const playing=['ready','flight'].includes(next),street=next==='city';
 const confirmed=next==='settle'&&flight.end==='clear';
 // The third core breaks in the same tick as the transition to slow motion.
 // Keep the completed counter over the impact, without any aiming guides.
 if(confirmed){
   $('progress').textContent=flight.hits+' / 3';
   for(const dot of dots)dot.classList.add('done');
 }
 $('markers').hidden=confirmed;
 $('city').hidden=!street;$('entry').hidden=true;
 $('cinema').style.removeProperty('--matte');$('cinema').style.opacity='';$('skip').style.opacity='';
 if(next==='intro'){$('subs').hidden=false;$('locator').hidden=true}
 if(next==='menu'){stage(0);loadSave()}
 $('pauseSettings').hidden=next!=='pause';
 if(next==='pause'||next==='menu'){world?.leave();stopRadio()}
 if(next==='city')world?.release();
 for(const [id,visible] of Object.entries({menu:next==='menu',cinema:next==='intro'||next==='cinematic',hud:playing||confirmed,options:playing||street||next==='menu',pause:playing||street,flight:next==='flight',prompt:next==='ready',dialog:['pause','won','lost'].includes(next)||next==='ending',pauseswitch:next==='pause'}))$(id).hidden=!visible;
 document.activeElement?.blur();
}
async function cue(){
 if(state!=='menu'||$('start').disabled)return;
 stage(0);lastFlags=0;$('prompt').querySelector('h2').textContent='Protect Lina and Six. Hit the three guards.';
 // A fresh AudioContext may synchronously open the audio device. Keep the
 // title onscreen until the device and the first graphical frame are ready.
 $('start').disabled=$('resume').disabled=true;
 try{
   sounds.unlock();sounds.setMuted(muted);
   await present();
   if(state!=='menu')return;
   // Draw the actual first frame with its real material and lighting set.
   // Do not let the title camera overwrite it while the GPU is finishing.
   flight.reset(true);elapsed=0;fx.reset();
   yard.update(0,0,true);director.act(-prelude,0);cast.update(0,0,0,flight.pos);env(0,0,cast.sentries);
   renderer.render(scene,cam);
   await presented();
   if(state!=='menu')return;
   change('intro');showIntro(-prelude);
   introClock=sounds.ctx?.state==='running'?sounds.ctx.currentTime:null;
   rollStart=performance.now();sounds.intro(introClock,prelude);track=roll(sounds,bank,'call',introClock);
 }finally{
   $('start').disabled=$('resume').disabled=false;
 }
}
function showIntro(t){
 if(t>=16){ready();return}
 const a=T.MathUtils.smoothstep(t,-4.26,-1.87),b=T.MathUtils.smoothstep(t,14.54,15.99);
 $('cinema').style.setProperty('--matte',((1-a)*50.2+a*(innerWidth<innerHeight?4:8.6)*(1-b))+'%');
 $('cinema').style.opacity=String(1-b);$('subs').hidden=t< -3.73||t>=14.5||(t>=-.85&&t<0);
 $('skip').style.opacity=String(T.MathUtils.smoothstep(t,-3.1,-2.5));
 if(t>=14.5)return;
 const [name,line]=t<0?['FATHER','Lina? You still there?']:t<4?['COMMAND','ARGUS took the base. It’s rewriting the shelter records.']:
 t<7?['ARGUS / RADIO','Shelter Six. Zero occupants.']:t<8.2?['SIX  /  RESCUE UNIT 06','[Three short signals]']:t<10?['FATHER','Let her go!']:['LINA',t<12.32?'Dad\u2026 don\u2019t shoot him.':'He\u2019s the one who saved me.'];
 if($('line').textContent!==line){$('speaker').textContent=name;$('line').textContent=line}
}
function ready(){
 endTrack();
 elapsed=16;director.reset();fx.reset();sounds.stopFlight();sounds.stopIntro();sounds.timeScale(1);
 flight.reset();cast.update(elapsed,0,0,flight.pos,0);updateCommand();
 $('hint').textContent=chapter===2?(mode==='touch'?'Steer up left, down right, then up left. Hold Focus for time.':'Follow both arrows. Release each key when its arrow disappears. Hold Shift for Focus.'):(mode==='touch'?'Wait for each hit. Follow the arrows. Hold Focus to slow time.':'Wait for each hit. Hold D for the second guard, then A for the third. Shift slows time.');
 director.act(null,elapsed,!chapter);if(chapter)director.rescueVisible(false);idleCam();change('ready');cam.updateMatrixWorld();drawUI()
}
function fire(){
 if(state!=='ready')return;
 const focusKey=held.has('ShiftLeft')?'ShiftLeft':held.has('ShiftRight')?'ShiftRight':null;
 stopRadio();sounds.unlock();sounds.launch();change('flight');if(focusKey)held.add(focusKey);flight.fire(director.muzzle);
 fx.fire(flight.pos.clone(),flight.dir.clone());drawUI();
}
function openGear(){
   if(state!=='pause'||previous!=='city'||$('armory'))return;
   armory(()=>{$('gear').focus({preventScroll:true})})
}
$('gear').onclick=openGear;
function pause(){
 if($('terminal')?.open||$('bench')?.open||state==='city'&&world?.busy)return;
 if(state==='pause'){
   change(previous);
   if(previous==='city'){world.unpause();world.look.enable()}
   sounds.setMuted(muted);return
 }
 if(!['flight','ready','city'].includes(state))return;
 previous=state;change('pause');sounds.setMuted(true);
 $('tag').textContent=previous==='city'?'DISTRICT  /  PAUSED':'AIM  /  PAUSED';$('result').textContent='Paused';$('reason').textContent=previous==='city'?$('task').textContent+' — '+$('where').textContent:'You can switch controls without losing your shot.';$('again').textContent='Resume';
}
function result(){
 sounds.timeScale(1);
 const win=flight.end==='clear';
 if(!win)flight.remember();else flight.echo.visible=false;
 change(win?'won':'lost');flight.model.visible=false;
 $('tag').textContent=win?'SHELTER SIX  /  3 OF 3 CORES':'SIGNAL LOST  /  '+flight.hits+' OF 3 CORES';
 $('result').textContent=win?'They’re clear.':'Shot missed.';
 $('reason').textContent=win?'Your daughter and her rescuer made it through. First encounter complete in '+flight.elapsed.toFixed(1)+' seconds.':resultText[flight.end]+' The amber trail shows your last attempt.';
 $('again').textContent=win?'Replay shot':'Retry shot';
 if(!win&&chapter===2)$('tag').textContent='ARGUS   /   '+flight.hits+' OF 3 LOCKS';
 if(!win&&flight.end==='miss'){
   const {dx,dy}=flight.miss;
   const target=chapter===2?['First ring','Second ring','Command core'][flight.hits]:'Guard '+(flight.hits+1);
   const dist=[],steer=[];
   if(Math.abs(dx)>.35){dist.push(Math.abs(dx).toFixed(1)+' m '+(dx>0?'right':'left'));steer.push(dx>0?'left':'right')}
   if(Math.abs(dy)>.35){dist.push(Math.abs(dy).toFixed(1)+' m '+(dy>0?'high':'low'));steer.push(dy>0?'down':'up')}
   const hint=steer.length===2?'Release each direction as its arrow disappears.':'Wait for the hit before turning again.';
   $('reason').textContent=target+' · You passed '+dist.join(' and ')+'. Adjust '+steer.join(' and ')+' on your next shot. '+hint
 }
 if(win){
   if(chapter===2)autoEnd=2.6;
   if(!chapter&&!world&&!navigator.connection?.saveData)present().then(()=>reserveDistrict()).catch(()=>{});
   $('tag').textContent=['SHELTER SIX','THE MANIFEST','THE LAST NAME'][chapter]+(chapter===2?'   /   NETWORK DOWN':'   /   3 OF 3 CORES');
   $('result').textContent=['They’re clear.','The gates are open.','ARGUS is offline.'][chapter];
   $('reason').textContent=['The white robot is called Six. He’s taking Lina to find the missing records. ARGUS has sealed the shelters to protect its servers. Your bullet broke apart. Find its steering chip so you can guide one last shot through the shield.','The names are back in the register. One lock remains at Command.','The gates are opening. Six’s signal is fading.'][chapter];
   $('next').hidden=false;$('next').textContent=['Enter the city','Recover the core','Return to Lina now'][chapter];save(nextCheckpoint());
 }
}
$('skip').onclick=()=>{if(state==='intro')ready();else finishScene()};$('launch').onclick=fire;
$('again').onclick=()=>{if(state==='pause')pause();else ready()};
$('back').onclick=()=>{world?.leave();flight.reset(true);sounds.stopFlight();fx.reset();sounds.timeScale(1);sounds.setMuted(true);change('menu')};
initFront({choose,begin:cue,ride:body=>{if(state==='menu')proceed({n:15,journey:true,body,home:[-108,108],yaw:Math.PI})},apply:p=>{
  muted=p.mute;voice.muted=muted;voice.volume=p.volume/100;
  sounds.level=p.volume/100;sounds.score=p.score/100;
  sounds.setMuted(muted||state==='pause'||state==='menu');
}});
menuLabel(progress);
$('pause').onclick=pause;
$('focus').onpointerdown=e=>{if(state!=='flight')return;e.preventDefault();$('focus').setPointerCapture(e.pointerId);slowing=true};
$('focus').onlostpointercapture=()=>{slowing=false};
$('focus').onpointerup=$('focus').onpointercancel=()=>{slowing=false};
$('world').onpointerdown=e=>{
 if(state==='ready'&&e.button===0&&mode==='desk')fire()
};
function padEvent(e){
 if(state!=='flight'||mode!=='touch')return;
 const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('#pad button');
 if(b)pad.set(e.pointerId,b.dataset.key);else pad.delete(e.pointerId);
 paintPad();
}
function paintPad(){
 for(const b of $('pad').children)b.classList.toggle('active',Array.from(pad.values()).includes(b.dataset.key))
}
$('pad').onpointerdown=e=>{e.preventDefault();$('pad').setPointerCapture(e.pointerId);padEvent(e)};
$('pad').onpointermove=e=>{if($('pad').hasPointerCapture(e.pointerId))padEvent(e)};
$('pad').onpointerup=$('pad').onpointercancel=$('pad').onlostpointercapture=e=>{pad.delete(e.pointerId);paintPad()};
window.addEventListener('keydown',e=>{
 if(state==='city'&&world?.busy&&['Enter','Space','Escape'].includes(e.code)&&!$('terminal')?.open&&!$('bench')?.open){world.skipRide();return}
 if(e.defaultPrevented||$('bench')?.open||$('terminal')?.open||$('panel').open||e.metaKey||e.altKey||e.ctrlKey||e.repeat)return;
 if(['won','lost','pause','ending'].includes(state)){
   const actions=Array.from($('dialog').querySelectorAll('button')).filter(b=>!b.hidden&&!b.disabled&&b.offsetWidth);
   const highlighted=actions.indexOf(document.activeElement);
   if(['ArrowUp','ArrowDown'].includes(e.code)&&actions.length){
     e.preventDefault();
     const start=highlighted<0?(e.code==='ArrowDown'?-1:0):highlighted;
     actions[(start+(e.code==='ArrowUp'?-1:1)+actions.length)%actions.length].focus();
     return
   }
   if(state==='ending'&&e.code==='Escape'){e.preventDefault();$('back').click();return}
   if(state==='ending'&&highlighted<0&&['Space','Enter'].includes(e.code)){e.preventDefault();$('next').click();return}
 }
 if(e.target.tagName==='BUTTON'&&['Space','Enter'].includes(e.code))return;
 if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
 if(state==='city'){
   if(e.code==='Escape'){pause();return}
   if(e.code==='KeyL'&&world.input){e.preventDefault();pause();openGear();return}
   if(world.input){held.add(e.code);world.action(e.code)}return
 }
 if(state==='won'&&['Enter','Space'].includes(e.code)){$('next').click();return}
 if(state==='cinematic'){if(['Escape','Enter','Space'].includes(e.code))finishScene();return}
 if(state==='intro'){if(['Escape','Enter','Space'].includes(e.code))ready();return}
 if(e.code==='Escape'){pause();return}
 if(e.code==='KeyR'&&['flight','won','lost','ready'].includes(state)){ready();return}
 if(['Enter','Space'].includes(e.code)){
  if(state==='ready')fire();else if(state==='pause')pause();else if(state==='won'||state==='lost')ready();
  return;
 }
 if(mode==='desk'&&(state==='flight'||state==='ready'&&['ShiftLeft','ShiftRight'].includes(e.code)))held.add(e.code);
});
window.addEventListener('keyup',e=>held.delete(e.code));
window.addEventListener('blur',()=>{release();if(state==='flight'||state==='city')pause()});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){if(state==='flight'||state==='city')pause();if(state==='intro'||state==='cinematic')sounds.ctx?.suspend().catch(()=>{})}
 else if(state==='intro'||state==='cinematic')sounds.ctx?.resume().catch(()=>{});
});
window.addEventListener('resize',resize);
$('world').addEventListener('webglcontextlost',e=>{e.preventDefault();$('why').textContent='Graphics were interrupted. Reload to restart the encounter.';$('error').hidden=false});
function marker(el,v,show){
 if(!show){el.hidden=true;return}
 dot.copy(v).project(cam);el.hidden=dot.z>1||dot.z< -1;
 el.style.left=T.MathUtils.clamp((1+dot.x)*innerWidth/2,27,innerWidth-51)+'px';
 el.style.top=T.MathUtils.clamp((1-dot.y)*innerHeight/2,44,innerHeight-40)+'px';
}
function drawUI(){
 const k=flight.hits;
 const r=$('progress');if(r.textContent!==k+' / 3')r.textContent=k+' / 3';
 for(let i=0;i<3;i++){
   dots[i].classList.toggle('done',i<k);
   nodes[i].classList.toggle('next',i===k);marker(nodes[i],cores[i],i>=k&&(state==='ready'||i===k)&&!macro());
 }
 marker($('ally'),allyPos,state==='ready'&&chapter===0);
 for(let i=0;i<guide.length;i++){
   const m=guide[i],c=cores[k],p=flight.pos;
   if(state!=='flight'||macro()||(!chapter&&k===0)||!c||p.z-c.z<4.6){m.hidden=true;continue}
   const u=(i+1)/11;
   probe.copy(p).lerp(c,u);
   probe.y+=.25*Math.sin(u*Math.PI);
   marker(m,probe,true);
 }
 if(state==='flight'){
   $('focus').lastChild.style.transform='scaleX('+(flight.focus/2.6)+')';
   $('flight').hidden=macro();
   const c=cores[k];flight.aimOffset(c,probe);
   const coast=Math.min(.077,Math.max(0,flight.pos.z-c.z)/6.07);
   const x=probe.x-coast*flight.vel.x,y=probe.y-coast*flight.vel.y;
   const touch=mode==='touch';
   const centered=Math.hypot(x,y)<(chapter===2?(k===2?.88:1.02):.87);
   const xCue=x>0?(touch?'→':'D →'):(touch?'←':'A ←');
   const yCue=y>0?(touch?'↑':'W ↑'):(touch?'↓':'S ↓');
   const tip=centered?(!chapter&&!k?'Wait for hit':k<2?'Release · Wait':'Release'):
     Math.min(Math.abs(x),Math.abs(y))>.52?yCue+'  +  '+xCue:
     Math.abs(x)>Math.abs(y)?xCue+(x>0?'  RIGHT':'  LEFT'):yCue+(y>0?'  UP':'  DOWN');
   $('tip').classList.toggle('aligned',centered);
   const mark=nodes[k];
   $('tip').style.left=T.MathUtils.clamp(parseFloat(mark.style.left)||innerWidth*.5,96,innerWidth-96)+'px';
   $('tip').style.top=T.MathUtils.clamp((parseFloat(mark.style.top)||innerHeight*.45)-57,48,innerHeight-52)+'px';
   if($('tip').textContent!==tip)$('tip').textContent=tip;
 }
}
function slow(){return slowing||held.has('ShiftLeft')||held.has('ShiftRight')}
function macro(){return state==='flight'&&flight.age<1.06}
const keys={has:key=>held.has(key)||Array.from(pad.values()).includes(key)};

const eye=new T.Vector3(),look=new T.Vector3();
function chase(){
 const p=flight.pos,t=flight.age,v=flight.vel,portrait=cam.aspect<.8;
 director.recoil(t);
 if(t<.04)return;
 const orbit=T.MathUtils.smoothstep(t,.17,1.53),a=(1-orbit)*1.38;
 const distance=.34+.15*T.MathUtils.smoothstep(t,.12,.51)+orbit*(portrait?1.63:2.28);
 const behind=distance*Math.cos(a),gate=1-T.MathUtils.smoothstep(Math.abs(p.z-cores[Math.max(0,flight.hits-1)].z),1,4);
 const lift=.044+.041*T.MathUtils.smoothstep(t,.12,.5)+orbit*(.46-.23*gate);
 eye.set(p.x+distance*Math.sin(a)-v.x*.082*orbit,p.y+lift,p.z+behind);
 look.copy(p);look.z+=.033*(1-T.MathUtils.smoothstep(t,.08,.28));
 const track=T.MathUtils.smoothstep(t,1.21,1.69);
 // Ease into an oblique view with the round held on the same sight line.
 // Re-center for each collision so the camera clears the falling guard.
 const next=cores[flight.hits],free=next?T.MathUtils.smoothstep(p.z-next.z,2.9,7.3):0;
 const offset=track*free*(1-gate)*(flight.hits===2?-.76:.78)*(portrait?.44:1);
 eye.x+=offset;look.x-=offset*.55;
 look.x+=v.x*.41*track;look.y+=(-.29+v.y*.4)*track;look.z-=.012+track*5.1;
 cam.fov=(portrait?48:31)+orbit*(portrait?28:19);cam.updateProjectionMatrix();
 cam.position.copy(eye);cam.lookAt(look)
}
function photograph(t,bulletAge){
 if(bulletAge!=null&&bulletAge>=.04&&bulletAge<1.26){
   const f=1-T.MathUtils.smoothstep(bulletAge,.48,1.26);
   lens(.64+2.6*(1-f),.88*f);
 }else if(t>=7.91&&t<14.5){
   if(t<9.98)lens(1.54,.87);

   else if(t>=12.89)lens(1.25,.88);
   else if(t>=9.98)lens(.992,.74);
   else lens();
 }else lens();
}
let last=performance.now();
function tick(ms){
 requestAnimationFrame(tick);
 const dt=Math.min(.05,Math.max(0,(ms-last)/1000));last=ms;
 // The front-end rain runs separately. No hidden yard rendering.
 if(state==='menu')return;
 if(state==='won'&&autoEnd>0&&!document.hidden){
   autoEnd-=dt;
   if(autoEnd<=0){startScene('farewell');return}
 }
 if(state==='pause'||state==='lost')return;
 if(state==='city'){world.tick(dt,held);return}
 if(state==='cinematic'){if(!document.hidden)finale(dt);return}
 if(state==='loading'||state==='ending')return;
 const firing=state==='flight',focus=slow()&&flight.focus>0&&flight.age>.18;
 const scale=firing?(focus?.04:.13)*(flight.punch>0?.58:1):state==='settle'&&endDelay>2.45?.12:1;
 const worldDt=dt*scale;
 if(state==='intro'){
    const t=(introClock==null?(ms-rollStart)*.001:sounds.ctx.currentTime-introClock)-prelude;
    elapsed=t;showIntro(t);if(state==='intro')director.act(t,t);
 }else elapsed+=worldDt;
 sounds.timeScale(scale);
 if(state==='flight'){
   const k=flight.hits;flight.advance(dt,keys,focus);
   $('focus').classList.toggle('active',focus);
   if(k!==flight.hits){sounds.hit(flight.hits);if(prefs.kick)lens.hit?.(flight.pos);if(chapter===2)network.hit(k);else fx.hit(flight.pos.clone(),flight.dir.clone())}
   chase();
   if(flight.end){if(flight.end==='ground'||flight.end==='barrier')fx.strike?.(flight.pos,flight.dir,flight.end);change('settle');endDelay=flight.end==='clear'?3.38:.54;sounds.end(flight.end==='clear')}
 }else if(state==='settle'){
   endDelay-=dt;
   if(flight.end==='clear'&&endDelay>2.45){
     flight.pos.addScaledVector(flight.dir,dt*5.4);flight.age+=dt;flight.pose();chase()
   }else flight.model.visible=false;
   if(endDelay<=0)result()
 }
 const saved=state==='won'||(state==='settle'&&flight.end==='clear'&&endDelay<=2.45);
 if(state!=='intro')director.act(null,elapsed,!chapter);
 cast.update(elapsed,worldDt,flight.hits,flight.pos,dt,firing||state==='settle');
 updateCommand();
 if(state==='ready')idleCam();
 if(saved&&!chapter)director.clear(state==='won'?2.45:2.45-endDelay);
 if(chapter){
   director.rescueVisible(false);
   if(saved){director.visible(false);const pull=state==='won'?1:1-endDelay/2.45;
     cam.position.set(4+pull*2,4+pull*8,-37+pull*18);cam.lookAt(0,4.7,-55.2)}
 }
 lens.step?.(dt,state==='flight'||(state==='settle'&&flight.end==='clear'&&endDelay>2.45));
 fx.update(dt,state==='flight'?flight:null);env(elapsed,flight.hits,cast.sentries,scale);yard.update(elapsed,worldDt,saved||(state==="intro"&&elapsed<14.5));
 cam.updateMatrixWorld();
 if(state==='flight'||state==='ready')drawUI();
 photograph(state==='intro'?elapsed:-1,state==='flight'?flight.age:null);
}
choose(mode);resize();idleCam();cam.updateMatrixWorld();env(0,0);cast.update(0,0,0,flight.pos);
loading(4,'Calibrating the shot');
await present();
// Warm the tracer material behind the title so firing never has to compile it.
flight.model.position.copy(flight.pos);
flight.model.visible=true;
renderer.render(scene,cam);photograph(-1,.25);
// Upload both performance meshes and their PBR textures before the sound clock starts.
await presented();
loading(5,'Lighting Shelter Six');
for(const t of [0,.42,2.42,4,6.5,8.4,11,14.61]){
 director.act(t,t);cast.update(t,0,0,flight.pos);env(t,0,cast.sentries);yard.update(t,0,true);
 cam.updateMatrixWorld();photograph(t,null);
 if(t===2.42||t===6.5)await presented();
}
director.reset();flight.model.visible=false;
director.title(0);yard.update(0,0,true);cam.updateMatrixWorld();cast.update(0,0,0,flight.pos);
renderer.render(scene,cam);
await presented();
loading(6,'Connecting to Lina');
// Compile the aim, projectile and warm particle variants before play.
if(renderer.compileAsync)await renderer.compileAsync(scene,cam);
await window.finishOpening?.();
document.body.removeAttribute('data-boot');
$('start').disabled=$('resume').disabled=false;requestAnimationFrame(tick);

// Keep the opening uninterrupted. A player taking aim can preload the
// district's assets and compile the shaders before entering the streets.
if(!navigator.connection?.saveData) (window.requestIdleCallback||window.setTimeout)(()=>{
  // Fetch bytes during the call. Defer skeleton baking, scene assembly and
  // city shader compilation to a safe break after the guided round.
  for(const file of ['operative.glb','sedan.glb','Facade021A_1K-JPG_Color.jpg']){
    fetch('./models/'+file,{priority:'low'}).then(r=>r.body?.pipeTo(new WritableStream())).catch(()=>{});
  }
});
