import {tapeMix} from './tape.js';
// A single clock drives dialogue, close-ups, mouth shapes and score. The same
// cues can be rendered offline for a review copy without changing live inputs.
export const arrival={duration:8.4,start:66,lines:[[.3,0,4.14],[5.09,21,1.56]]};
export const reels={
 call:{duration:20.5,start:0,lines:[]},
 names:{duration:11.5,start:20.5,lines:[[.42,3,4.74],[5.95,4,4.27]]},
 decision:{duration:13,start:32,lines:[[.29,10,4.52],[5.48,11,1.92],[9.99,12,2.42]]},
 farewell:{duration:21,start:45,lines:[[.15,13,2.99],[4.36,14,1.79],[7.34,15,2.05],[10.62,16,.7],[12.94,17,2.3]]}
};
export async function readReels(){
 const bank={lines:{}};
 try{
  const c=new OfflineAudioContext(2,1,44100);
  await Promise.all(['score','prelude','command','argus','father',0,21,3,4,10,11,12,13,14,15,16,17,40,41,42,43,44,45,46,47,48,49].map(async id=>{
   const file=typeof id==='string'?id:id===4?'count':'line'+id;
   const response=await fetch('./audio/'+file+'.mp3');
   if(response.ok)bank.lines[id]=await c.decodeAudioData(await response.arrayBuffer())
  }));
 }catch{ /* Captions and the performance work without a sound device. */ }
 return bank
}
export function roll(sound,bank,scene,when){
 const c=sound.ctx;if(!c)return;
 const {start,duration,lines}=(scene==='arrival'?arrival:reels[scene]),g=sound._group(),t=when??c.currentTime;
 const play=(id,at,level,offset=0,length)=>{
   if(!bank.lines[id])return;
   const s=c.createBufferSource(),v=c.createGain();
   s.buffer=bank.lines[id];v.gain.value=level;
   s.connect(v).connect(g.bus);sound._start(g,s,t+at,length,offset);return v.gain
 };
 const music=play('score',0,0,start,duration);
 if(music){
   const points={
     call:[[0,0],[.85,.54],[4.3,.48],[9,.37],[10.7,.61],[12.15,.4],[13.44,.24],[13.79,0],[15.39,0],[16.12,.37],[18.91,.48],[20.05,.65],[20.5,0]],
     names:[[0,0],[.4,.38],[4.8,.32],[5.5,.61],[5.93,.31],[10.14,.32],[10.76,.56],[11.5,0]],
     decision:[[0,0],[.3,.36],[4.99,.27],[7.35,.33],[8.35,.58],[9.74,.34],[12.4,.24],[13,0]],
     farewell:[[0,0],[.27,.46],[3.51,.5],[4.3,.26],[9.36,.24],[10.46,.31],[12.14,.57],[12.84,.32],[15.31,.33],[16.52,.61],[18.74,.74],[21,0]],
     arrival:[[0,.13],[.24,.33],[3.75,.34],[4.52,.48],[4.95,.21],[6.8,.24],[7.63,.64],[8.4,0]]
   }[scene];
   for(const [time,amount] of points)music.linearRampToValueAtTime(amount*(sound.score??1),t+time)
 }
 for(const [at,id] of lines){
   play(id,at,1.15);
   if([3,10,13].includes(id))sound._strike(g,t+at-.092,2400,890,.061,.135,1.1)
 }
 if(scene==='arrival'){
   for(const [i,at] of [1.79,2.52,3.14,3.68,4.19,4.68,5.21,5.76,6.41,7.14].entries()){
     sound._strike(g,t+at,157,62,.052,.155,.18,.006,(i%2-.5)*.29)
   }
 }
 if(scene==='names'||scene==='farewell'){
   // A paired tone for each person logged. The last note fails on power loss.
   for(const [i,at] of (scene==='names'?[3.49,4.36,5.23]:[.36,1.21,2.06]).entries()){
     const end=scene==='farewell'&&i===2;
     sound._strike(g,t+at,882,end?118:878,.054,end?.34:.13,0,.012,-.19);
     if(!end)sound._strike(g,t+at+.12,1310,1280,.034,.16,0,.02,-.19)
   }
 }
 if(scene==='decision'){
   for(const at of [8.22,8.83,9.44])sound._strike(g,t+at,882,848,.068,.205,0,.014,-.15)
 }
 if(scene==='farewell'){
   tapeMix(sound,bank,g,t+duration);
   sound._strike(g,t+2.16,590,46,.087,1.73,1.24,.11,-.24);
   sound._strike(g,t+3.38,171,53,.105,.74,.9,.027,-.2);
   for(const at of [16.31,16.66,17.01]){
     sound._strike(g,t+at,582,292,.365,.20,.79,.003,-.18);
     sound._strike(g,t+at,183,146,.072,.24)
   }
 }
 return g
}
// Avoid putting a whole paragraph under a face on a small screen.
export function cueAt(scene,t,messages){
 const [at,id,len]=(scene==='arrival'?arrival:reels[scene]).lines.find(([a,,d])=>t>=a-.03&&t<a+d+.18)||[];
 if(scene==='farewell'&&t>=16.17&&t<17.54)return {id:-1,at:0,speaker:'LINA',text:'[Three soft taps]'};
 if(id==null)return {id:-1,at:0,text:''};
 const [speaker,line]=messages[id];
 const half={3:[2.69,'There are'],4:[1.53,'Every name'],10:[2.46,'If you'],13:[1.64,'People are']}[id];
 let text=line;
 if(half){
   const split=line.indexOf(half[1]);
   text=t>=at+half[0]?line.slice(split):line.slice(0,split).trim()
 }
 return {id,at,speaker,text}
}


// The music lives on the same master bus as effects. Leave the city stem
// below radio speech and keep its loop points inside the rhythmic passage.
export function actionMusic(sound,bank,road){
 const c=sound.ctx,buffer=bank.lines.score;if(!c||!buffer)return;
 const t=c.currentTime,g=sound._group(),s=c.createBufferSource(),volume=c.createGain();
 s.buffer=buffer;const mix=c.createGain();mix.gain.value=sound.score??1;
 s.connect(volume).connect(mix).connect(g.bus);
 volume.gain.value=0;volume.gain.linearRampToValueAtTime(road?.26:.48,t+(road?1.32:.3));
 if(road){s.loop=true;s.loopStart=94.72;s.loopEnd=124.72;}
 else{volume.gain.linearRampToValueAtTime(.36,t+11);volume.gain.linearRampToValueAtTime(0,t+15.7)}
 sound._start(g,s,t,road?undefined:16,road?92:76);
 g.volume=volume.gain;return g
}
