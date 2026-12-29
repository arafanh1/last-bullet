import {credits} from './credits.js';
const $=id=>document.getElementById(id);
const icons={
 play:'M6 3 20 12 6 21Z',
 wheel:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 11l7 1 3 10 3-10 7-1M4 8q8-3 16 0M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
 phone:'M6 3h3l1 5-2 2q2 4 6 6l2-2 5 1v3q0 3-3 3C11 21 3 13 3 6q0-3 3-3Zm8 0q6 1 7 7m-7-3q2 0 3 3',
 car:'M3 10l2.2-5h13.6l2.2 5 1 2v6H2v-6Zm0 0h18M5 14h3m8 0h3M4 18v2h3v-2m10 0v2h3v-2M1 9h2m18 0h2',
 bike:'M8 16a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Zm15 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Zm-3.5 0L15 5h-3m4 3h3M2 9h5l2 2 3-3h4l-4.5 8h-7l4-5',
 resume:'M4 12a8 8 0 1 0 2-5M4 3v5h5M12 7v5l3 2',
 movie:'M3 8h18v13H3zM3 8l-1-4 18-3 1 4zM7 3l3 4m3-5 3 4M10 12l5 2.5-5 2.5z',
 tune:'M3 6h4m4 0h10M3 12h11m4 0h3M3 18h6m4 0h8M7 4h4v4H7zM14 10h4v4h-4zM9 16h4v4H9z',
 credit:'M3 5h18v14H3zM6 14q2-3 5 0m-2.5-6a1.7 1.7 0 1 0 .01 0M14 10h4m-4 4h4',
 back:'M20 12H4l7-7M4 12l7 7',
 desktop:'M2 4h20v13H2zM12 17v4m-5 0h10',
 touch:'M6 2h12v20H6zM11 19h2',
 open:'M15 4h5v5M20 4l-10 10m0-9H4v15h15v-6',
 expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
 shrink:'M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4',
 audio:'M3 9h4l5-4v14l-5-4H3zM15 8q4 4 0 8m3-11q7 7 0 14',
 mute:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
 pause:'M8 5v14m8-14v14'
};
const svg=id=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" fill="'+(id==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(id==='pause'?3:1.65)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[id]+'"/></svg>';
function decorate(button,id=button.dataset.icon){
 button.querySelector('svg')?.remove();
 button.insertAdjacentHTML('afterbegin',svg(id));
}
function iconOnly(id,icon,title){
 const b=$(id);b.title=title;b.setAttribute('aria-label',title);b.innerHTML=svg(icon);
}
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
const defaults=()=>({volume:100,score:100,captions:true,kick:!reduce.matches,mode:matchMedia('(pointer:coarse)').matches?'touch':'desk',mute:false});
export const prefs=defaults();
try{
 const data=JSON.parse(localStorage.getItem('lb.options.14')||'{}');
 for(const k of Object.keys(prefs))if(typeof data[k]===typeof prefs[k])prefs[k]=data[k];
 if(!['touch','desk'].includes(prefs.mode))prefs.mode=defaults().mode;
 for(const k of ['volume','score'])prefs[k]=Math.max(0,Math.min(100,prefs[k]));
}catch{}
const persist=()=>{try{localStorage.setItem('lb.options.14',JSON.stringify(prefs))}catch{}};

export function loading(stage,label,chapter){
 const loading=$('loadScreen'),city=chapter!==undefined||document.body.dataset.state==='loading';
 if(chapter!==undefined){
   const [label,title,line]=chapter.end||chapter.shot===2||chapter.n>=8?
     ['Chapter 03   /   Command','The Last Name','Reach the uplink before ARGUS seals the city.']:
     chapter.shot===1||chapter.n>=4?['Chapter 02   /   City records','The Manifest','Behind every missing name is someone waiting at the river.']:
     ['Chapter 02   /   West approach','Into the City','The ferry is still running. Get the families to the river.'];
   $('loadTag').textContent=label;$('loadTitle').textContent=title;$('loadLine').textContent=line;
   if(chapter.n>=15){$('loadTitle').textContent='Night Dispatch';$('loadTag').textContent='Free ride   /   River district';$('loadLine').textContent='Pick a contract or drive the river district at your own pace.'}
 }
 loading.classList.toggle('district',city);
 $('loadStep').textContent=label;
 $('loadNumber').textContent='0'+stage+' / 06';
 $('rail').classList.toggle('first',stage===1);
 $('rail').style.setProperty('--step',stage/6);
}
const guide={
 desk:[['Look / recenter','Mouse / X'],['Fire / scope','Left / right click'],['Drive / steer','W S / A D'],['Brake','Space'],['Interact','E'],['Switch vehicle at a stop','V'],['Fire / zoom in the city','F / Q'],['Map / pause','M / Esc'],['Story / dispatch','J'],['Loadout / field repair','L / H'],['Launch / retry shot','Space / R'],['Steer bullet / focus','W A S D / Shift']],
 touch:[['Look around','Swipe'],['Drive and steer','Left stick'],['Brake','Hold Brake'],['Interact','Action button'],['Switch vehicle at a stop','Tap Car or Bike'],['Fire / zoom in the city','Fire / Aim'],['Map','Tap the radar'],['Story / dispatch','Tap objective'],['Loadout','Pause → Loadout'],['Launch / steer bullet','Tap to fire / arrows'],['Slow time','Hold Focus']]
};
function showGuide(m){
 const d=$('keyGuide');d.replaceChildren();
 for(const [name,key] of guide[m]){
   const a=document.createElement('dt'),b=document.createElement('dd');a.textContent=name;b.textContent=key;d.append(a,b)
 }
}
export function noteMode(m){prefs.mode=m;showGuide(m);persist()}
export function menuLabel(saved){
 $('resume').hidden=!saved;
 $('resume').textContent=saved?.n>=15?'Replay ending':saved?.end?'Watch ending':'Continue story';
 $('start').textContent=saved?'New story':'Start story';
 for(const id of ['resume','start'])decorate($(id));
 select(saved?$('resume'):$('start'));
}
function select(b){
 for(const o of $('choices').children)o.classList.toggle('selected',b===o);
}
function creditList(){
 for(const group of credits){
   const el=document.createElement('section'),h=document.createElement('h3');h.textContent=group.title;el.append(h);
   for(const item of group.items){
     const line=document.createElement(item.url?'a':'div'),title=document.createElement('strong'),role=document.createElement('span');
     line.className='byline';title.textContent=item.name;role.textContent=item.role;
     if(item.url){line.href=item.url;line.target='_blank';line.rel='noopener noreferrer';title.insertAdjacentHTML('beforeend',svg('open'))}
     line.append(title,role);el.append(line)
   }
   $('creditsView').append(el);
 }
 const end=document.createElement('p');end.className='signoff';end.textContent='Thank you for playing Last Bullet.';$('creditsView').append(end)
}

// Lightweight near-field rain, with drifting embers caught in the work lights.
function ambience(){
 const canvas=$('drizzle'),ctx=canvas.getContext('2d'),items=Array.from({length:190},(_,i)=>({
  x:Math.random(),y:Math.random(),v:.31+Math.random()*.83,a:Math.random(),spark:i<22
 }));
 let last=0,w=0,h=0;
 function draw(ms){
   requestAnimationFrame(draw);
   if(document.hidden||document.body.dataset.state!=='menu'||document.body.hasAttribute('data-boot')||$('panel').open||ms-last<32)return;
   if(reduce.matches){if(w){ctx.clearRect(0,0,w,h);w=0}return}
   if(w!==innerWidth||h!==innerHeight){canvas.width=w=innerWidth;canvas.height=h=innerHeight}
   const dt=Math.min(.06,(ms-last)*.001);last=ms;
   ctx.clearRect(0,0,w,h);
   for(const d of items){
     const x=d.x*w,y=d.y*h;
     if(d.spark){
       d.y-=d.v*dt*.052;d.x-=(.023+.012*Math.cos(ms*.001+d.v))*dt;
       if(d.y<0||d.x<.32){d.y=1;d.x=.42+Math.random()*.74}
       const strength=.27+.23*Math.sin(d.v*ms*.0021);
       ctx.fillStyle='rgba(255,147,65,'+strength+')';ctx.fillRect(x,y,d.v*2,d.v*3);
     }else{
       d.y+=d.v*dt*.95;d.x-=dt*.045;
       if(d.y>1.04){d.y=-.05;d.x=Math.random()*1.09}
       ctx.strokeStyle='rgba(210,232,248,'+(.03+.122*d.a)+')';
       ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-1.5,y+d.v*h*.038);ctx.stroke()
     }
   }
 }
 requestAnimationFrame(draw)
}

// Short switch and latch sounds. Generate the three samples on first input,
// so the title needs no downloads and never tries to autoplay.
function menuSounds(){
 let ctx,master,last=-Infinity;
 const samples=new Map();
 function volume(){
   if(master)master.gain.setTargetAtTime(prefs.mute?0:prefs.volume/100,ctx.currentTime,.003)
 }
 function click(kind){
   if(prefs.mute||!prefs.volume)return;
   const now=performance.now();
   if(kind==='select'&&(now-last<85||(!ctx&&!navigator.userActivation?.hasBeenActive)))return;
   last=now;
   try{
     if(!ctx){
       const Audio=window.AudioContext||window.webkitAudioContext;
       if(!Audio)return;
       ctx=new Audio({latencyHint:'interactive'});
       master=ctx.createGain();master.gain.value=prefs.volume/100;master.connect(ctx.destination)
     }
     if(ctx.state!=='running')ctx.resume().catch(()=>{});
     if(!samples.has(kind)){
       const rate=ctx.sampleRate;
       const buffer=ctx.createBuffer(1,Math.ceil(rate*.14),rate),wave=buffer.getChannelData(0);
       function contact(delay,force,pitch){
         let filtered=0;
         for(let i=Math.floor(rate*delay);i<wave.length;i++){
           const t=i/rate-delay;
           filtered+=(Math.random()*2-1-filtered)*.5;
           const tick=filtered*Math.exp(-t*204);
           const thud=Math.sin(6.283*pitch*t)*Math.exp(-t*79);
           wave[i]+=force*(tick+.48*thud)*Math.min(1,Math.max(0,t*3600))
         }
       }
       if(kind==='select')contact(0,.102,810);
       else if(kind==='back'){contact(0,.145,517);contact(.038,.118,162)}
       else{contact(0,.205,215);contact(.028,.148,652)}
       samples.set(kind,buffer)
     }
     const sound=ctx.createBufferSource();
     sound.buffer=samples.get(kind);sound.connect(master);sound.start()
   }catch{/* The menu remains usable without an audio device. */}
 }
 return {click,volume}
}

export function initFront({choose,apply,begin,ride}){
 const panel=$('panel'),movie=$('movie'),choices=$('choices'),views={movie:'Story trailer',credits:'Credits',settings:'Settings',confirm:'New story',brief:'A call from Lina',ride:'Free Ride'};
 const sounds=menuSounds();
 let opener;
 const cue=$('moreRows');
 function scrollHint(){
   const area=panel.querySelector('.scroll:not([hidden])');
   const visible=panel.open&&area&&area.scrollHeight-area.clientHeight-area.scrollTop>10;
   cue.hidden=!visible;
   if(area)area.classList.toggle('overflowing',!!visible);
   if(area)cue.style.setProperty('--fraction',area.scrollHeight?((area.scrollTop+area.clientHeight)/area.scrollHeight):0);
 }
 cue.onclick=()=>{
   const area=panel.querySelector('.scroll:not([hidden])');
   if(area){area.scrollBy({top:area.clientHeight*.81,behavior:reduce.matches?'instant':'smooth'});if(area.id==='creditsView')area.focus({preventScroll:true})}
 };
 for(const el of panel.querySelectorAll('.scroll')){
   el.addEventListener('scroll',scrollHint,{passive:true});
   new ResizeObserver(scrollHint).observe(el);
 }
 $('guideFold').addEventListener('toggle',scrollHint);
 const narrow=matchMedia('(max-width:839px), (max-height:539px)');
 function collapse(){ $('guideFold').open=!narrow.matches;requestAnimationFrame(scrollHint) }
 narrow.addEventListener('change',collapse);collapse();
 for(const b of document.querySelectorAll('button[data-icon]'))decorate(b);
 iconOnly('pause','pause','Pause');
 creditList();ambience();
 function sync(){
   sounds.volume();
   document.body.classList.toggle('uncaptioned',!prefs.captions);
   for(const id of ['volume','score']){
     const slider=$(id);slider.value=prefs[id];slider.nextElementSibling.textContent=prefs[id]+'%';
     slider.style.setProperty('--fill',prefs[id]+'%');
   }
   for(const id of ['captions','kick'])$(id).setAttribute('aria-checked',String(prefs[id]));
   const quiet=prefs.mute||prefs.volume===0;
   iconOnly('audio',quiet?'mute':'audio',quiet?'Turn sound on':'Mute sound');
   $('audio').setAttribute('aria-pressed',String(quiet));movie.muted=quiet;movie.volume=prefs.volume*.01;
   apply(prefs);
 }
 function open(which,from){
   opener=from;
   for(const name of Object.keys(views))$(name+'View').hidden=which!==name;
   panel.dataset.view=which;$('panelTitle').textContent=views[which];
   if(!panel.open)panel.showModal();
   $(which+'View').scrollTop=0;requestAnimationFrame(scrollHint);
   if(which==='movie'){
     movie.textTracks[0]&&(movie.textTracks[0].mode=prefs.captions?'showing':'disabled');
     movie.currentTime=0;
     movie.play().catch(()=>{if(movie.error)$('movieError').hidden=false});
     movie.focus();
   }else if(which==='credits')$('creditsView').focus();
   else if(which==='brief')$('answer').focus({preventScroll:true});
   else if(which==='ride')$('rideCar').focus({preventScroll:true});
   else $('dismiss').focus();
 }
 const close=()=>{movie.pause();panel.close();opener?.focus({preventScroll:true})};
 const back=()=>{sounds.click('back');close()};
 for(const [id,view] of [['watch','movie'],['roll','credits'],['set','settings'],['pauseSettings','settings'],['freeRide','ride']])$(id).onclick=()=>open(view,$(id));
 $('start').onclick=()=>open($('resume').hidden?'brief':'confirm',$('start'));
 $('fresh').onclick=()=>open('brief',$('start'));
 $('answer').onclick=()=>{close();begin()};
 for(const button of panel.querySelectorAll('[data-ride]')){
   button.onclick=()=>{close();ride(button.dataset.ride)};
   button.onpointerenter=()=>sounds.click('select')
 }
 $('cancelFresh').onclick=$('dismiss').onclick=back;
 panel.addEventListener('cancel',e=>{e.preventDefault();back()});
 panel.addEventListener('click',e=>{if(e.target===panel)back()});
 document.addEventListener('click',e=>{
   const button=e.target.closest('#choices button,#panel button,#panel summary,#pauseSettings,#expand');
   if(button&&button.id!=='dismiss'&&button.id!=='cancelFresh')sounds.click('confirm')
 },true);
 movie.addEventListener('ended',()=>{if(panel.open&&panel.dataset.view==='movie')close()});
 movie.addEventListener('error',()=>{$('movieError').hidden=false});
 for(const k of ['volume','score'])$(k).oninput=()=>{
   prefs[k]=Number($(k).value);if(k==='volume')prefs.mute=false;sync();persist();
 };
 for(const k of ['kick','captions'])$(k).onclick=()=>{prefs[k]=!prefs[k];sync();persist()};
 $('audio').onclick=()=>{if(prefs.volume===0){prefs.volume=75;prefs.mute=false}else prefs.mute=!prefs.mute;sync();persist();sounds.click('confirm')};
 $('resetPrefs').onclick=()=>{Object.assign(prefs,defaults());choose(prefs.mode);sync();persist()};
 const full=$('expand');
 if(!document.fullscreenEnabled)full.hidden=true;
 const reflect=()=>iconOnly('expand',document.fullscreenElement?'shrink':'expand',document.fullscreenElement?'Exit fullscreen':'Enter fullscreen');
 document.addEventListener('fullscreenchange',reflect);reflect();
 full.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{full.hidden=true}};
 for(const button of choices.children){
   const highlight=()=>{if(!button.classList.contains('selected'))sounds.click('select');select(button)};
   button.addEventListener('pointerenter',highlight);
   button.addEventListener('focus',highlight);
 }
 window.addEventListener('keydown',e=>{
   if(e.metaKey||e.altKey||e.ctrlKey)return;
   if(panel.open){
     if(e.key==='Escape'){e.preventDefault();back()}
     else if(panel.dataset.view==='ride'&&['ArrowLeft','ArrowRight'].includes(e.code)){
       e.preventDefault();sounds.click('select');$(e.code==='ArrowLeft'?'rideCar':'rideBike').focus()
     }
     else if(panel.dataset.view==='movie'&&e.code==='Space'&&e.target===movie){
       e.preventDefault();if(movie.paused)movie.play().catch(()=>{});else movie.pause()
     }
     return
   }
   if(document.body.dataset.state!=='menu'||document.body.hasAttribute('data-boot'))return;
   const list=Array.from(choices.children).filter(b=>!b.hidden&&!b.disabled);
   const index=list.findIndex(b=>b.classList.contains('selected'));
   if(['ArrowDown','ArrowUp'].includes(e.code)&&list.length){
     e.preventDefault();list[(Math.max(index,0)+(e.code==='ArrowDown'?1:-1)+list.length)%list.length].focus();
   }else if(['Enter','Space'].includes(e.code)&&!e.repeat&&!(e.target.closest('#options'))){
     e.preventDefault();list[index]?.click();
   }
 },true);
 sync()
}
