// Absolute camera heading is independent of the vehicle's steering rack.
// Keep angles continuous across north, including repeated 360-degree orbits.
const arc=(a)=>Math.atan2(Math.sin(a),Math.cos(a));
const limit=(v,a,b)=>Math.min(b,Math.max(a,v));

export function freeLook({canvas,mode,onEscape}){
 const view={yaw:0,pitch:0},locked=()=>document.pointerLockElement===canvas;
 let active=false,captured=false,pending=false,fallback=false,leaving=false;
 let driver=null,offset=0,elevation=0,idle=0,centering=false,edge=0,held=0,swipe=null;
 let retryAt=0;

 function reset(){
   driver=null;offset=elevation=view.pitch=idle=edge=held=0;centering=false;swipe=null
 }
 function recenter(){offset=elevation=0;centering=true;edge=0}
 function turn(dx,dy,touch=false){
   if(!dx&&!dy)return;
   const fine=canvas.classList.contains('rfPrecision');
   const gain=(touch?4.35/Math.max(500,innerWidth):limit(4.65/innerWidth,.0019,.005))*(fine?.38:1);
   offset-=dx*gain;
   elevation=limit(elevation+dy*gain*.69,-.39,.62);
   idle=0;centering=false
 }

 function lockError(){
   pending=false;
   if(!active||locked())return;
   fallback=true;
   retryAt=performance.now()+1500
 }
 function capture(){
   if(!active||mode()!=='desk'||locked()||pending||leaving||document.hidden)return false;
   if(!canvas.requestPointerLock||document.pointerLockElement){fallback=true;return false}
   if(navigator.userActivation?.isActive===false||performance.now()<retryAt)return false;
   pending=true;
   try{canvas.requestPointerLock()?.catch(lockError)}
   catch{lockError()}
   return true
 }
 function enable(){
   if(active)return;
   active=true;edge=held=0;swipe=null;fallback=false;
   canvas.style.cursor='none';
   capture()
 }
 function release(){
   active=false;captured=false;held=edge=0;swipe=null;
   canvas.style.removeProperty('cursor');
   if(locked()&&!leaving){
     leaving=true;document.exitPointerLock()
   }
 }
 document.addEventListener('pointerlockchange',()=>{
   pending=false;edge=held=0;
   if(locked()){
     if(!active||mode()!=='desk'){leaving=true;document.exitPointerLock();return}
     captured=true;fallback=false;return
   }
   const escape=captured&&active&&!leaving;
   captured=false;leaving=false;
   if(escape){release();onEscape?.()}
 });
 document.addEventListener('pointerlockerror',lockError);
 window.addEventListener('keydown',e=>{
   if(!active||e.repeat||e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey)return;
   if(e.code==='KeyX')recenter();
   if(['KeyW','KeyA','KeyS','KeyD','KeyX','KeyQ','KeyF'].includes(e.code))capture()
 });
 // Consume the first capture click. Mouse buttons then have independent
 // down/up events, so holding the scope while shooting works in Chromium.
 canvas.addEventListener('mousedown',e=>{
   if(!active||mode()!=='desk'||!e.isTrusted)return;
   if(!locked()&&(pending||(!fallback&&capture()))){
     e.preventDefault();e.stopImmediatePropagation();return
   }
   held=e.buttons
 },true);
 window.addEventListener('mouseup',e=>{held=e.buttons});
 canvas.addEventListener('mousemove',e=>{
   if(!active||mode()!=='desk'||pending)return;
   if(locked()){
     turn(e.movementX,e.movementY);
   }else{
     // A browser or an embedded view may disallow capture. At either
     // viewport edge keep turning so an unlocked mouse can still orbit.
     edge=e.clientX<=4?-1:e.clientX>=innerWidth-5?1:0;
     if(Math.abs(e.movementX)<innerWidth*.8)turn(e.movementX,e.movementY)
   }
 });
 canvas.addEventListener('mouseleave',()=>{edge=0});
 canvas.addEventListener('pointerdown',e=>{
   if(!active||e.pointerType==='mouse'||swipe)return;
   e.preventDefault();
   swipe={id:e.pointerId,x:e.clientX,y:e.clientY,travel:0,start:e.timeStamp};
   canvas.setPointerCapture(e.pointerId)
 });
 canvas.addEventListener('pointermove',e=>{
   if(swipe?.id!==e.pointerId)return;
   const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
   swipe.x=e.clientX;swipe.y=e.clientY;swipe.travel+=Math.hypot(dx,dy);
   if(swipe.travel>7)turn(dx,dy,true)
 });
 canvas.addEventListener('pointerup',e=>{
   if(swipe?.id!==e.pointerId)return;
   if(swipe.travel<8&&e.timeStamp-swipe.start<350)
     canvas.dispatchEvent(new CustomEvent('lb-aim-tap',{detail:{x:e.clientX,y:e.clientY}}));
   swipe=null
 });
 for(const kind of ['pointercancel','lostpointercapture'])canvas.addEventListener(kind,e=>{
   if(swipe?.id===e.pointerId)swipe=null
 });
 function update(dt,speed,yaw){
   if(driver===null){driver=yaw;view.yaw=yaw}
   const diff=arc(yaw-driver);
   driver=yaw;
   if(active&&edge&&!locked()&&mode()==='desk'){offset-=edge*dt*1.75;idle=0}
   const aiming=held||canvas.classList.contains('rfPrecision')||swipe;
   if(aiming)idle=0;else idle+=dt;
   // Keep sight on the same world point while aiming around a corner.
   if(active&&(aiming||idle<.16)&&!centering)offset-=diff;
   if(!centering&&idle>1.85&&Math.abs(speed)>2.4){
     const fall=Math.exp(-dt*limit(Math.abs(speed)*.45,1.8,4));
     offset=arc(offset)*fall;elevation*=fall
   }
   const lag=1-Math.exp(-dt*(centering?12:idle<.31||aiming?29:11));
   view.yaw+=arc(yaw+offset-view.yaw)*lag;
   view.pitch+=(elevation-view.pitch)*lag;
   if(centering&&Math.abs(arc(yaw-view.yaw))<.012)centering=false;
   return view
 }
 return {enable,release,reset,update,recenter,get locked(){return locked()},
   get hint(){return !active||locked()||mode()!=='desk'?'':fallback?'Move mouse to look · X Center':'Click to capture mouse'}
 }
}
