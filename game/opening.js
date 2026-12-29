// Start in parallel with module compilation. Never gate game access on a media download.
{
 const root=document.getElementById('opening'),video=root.querySelector('video'),
 skip=document.getElementById('skipOpening'),audio=document.getElementById('introAudio');
 let done,settled=false;
 const watched=new Promise(r=>done=r);
 const stop=()=>{
  if(settled)return;
  settled=true;video.pause();root.classList.add('finished');
  skip.hidden=audio.hidden=true;
  if(!video.ended){video.removeAttribute('src');video.load()}
  done()
 };
 window.finishOpening=async()=>{
   if(video.currentTime<.1||video.paused||document.hidden)stop();
   await Promise.race([watched,new Promise(resolve=>setTimeout(resolve,Math.min(9400,Math.max(80,(9.2-video.currentTime)*1000))))]);
   stop();video.pause();video.removeAttribute('src');video.load()
 };
 video.onended=video.onerror=stop;
 skip.onclick=stop;
 audio.onclick=()=>{
   video.muted=!video.muted;video.volume=.65;
   audio.textContent=video.muted?'Enable sound':'Mute';
   if(video.paused)video.play().catch(stop)
 };
 document.addEventListener('keydown',e=>{
   if(settled||!['Escape','Space','Enter'].includes(e.code)||e.target===audio)return;
   e.preventDefault();e.stopImmediatePropagation();stop()
 },true);
 if(!matchMedia('(prefers-reduced-motion:reduce)').matches&&!navigator.connection?.saveData){
   video.src='./art/Opening.mp4';video.play().catch(stop)
 }else stop()
}