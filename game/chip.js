import * as T from 'three';
import {glb} from './cast.js';

// An inspection camera in the same renderer. The cutaway uses the bullet
// asset from the first shot. The scan only exposes its center section.
export async function workbench(renderer,sound){
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(33,1,.01,18);
 const {clamp,smoothstep}=T.MathUtils;
 const model=await glb('copper'),rig=new T.Group(),tip=new T.Group(),base=new T.Group();
 const box=new T.Box3().setFromObject(model,true),span=box.getSize(new T.Vector3()).y;
 model.position.sub(box.getCenter(new T.Vector3()));model.updateMatrixWorld(true);
 const ink=new T.Color(0x111b27);
 scene.background=ink;
 const head=new T.Plane(new T.Vector3(1,0,0),0),tail=new T.Plane(new T.Vector3(-1,0,0),0);
 for(const [slice,plane] of [[tip,head],[base,tail]]){
   const cast=model.clone();cast.traverse(o=>{
     if(!o.isMesh)return;
     const m=o.material=o.material.clone();m.metalness=.71;m.roughness=.34;m.roughnessMap=null;
     m.color.setRGB(1.82,1.63,1.41);m.clippingPlanes=[plane];
   });
   slice.add(cast);slice.rotation.z=-Math.PI/2;slice.scale.setScalar(2/span);rig.add(slice)
 }
 const insert=new T.Group();rig.add(insert);
 // Planar instrument overlay, visible where the two sections move apart.
 const c=document.createElement('canvas');c.width=512;c.height=512;
 const g=c.getContext('2d');
 g.fillStyle='#083131';g.fillRect(0,0,512,512);
 for(let side=0;side<4;side++){
   for(let i=0;i<14;i++){
     const x=48+i*32;
     g.strokeStyle='#75d6c3';g.lineWidth=3;g.beginPath();g.moveTo(x,9);g.lineTo(x,49+i%3*12);g.lineTo(x*.595+104,114);g.lineTo(x*.595+104,150);g.stroke();
     g.fillStyle='#ffaa47';g.fillRect(x-9,4,18,29)
   }
   g.translate(512,0);g.rotate(Math.PI/2)
 }
 g.fillStyle='#000a0c';g.fillRect(124,124,264,264);g.strokeStyle='#57d1d9';g.strokeRect(124,124,264,264);
 g.fillStyle='#ffbd68';g.textAlign='center';g.font='bold 69px monospace';g.fillText('G • 01',256,270);
 g.fillStyle='#b6fff9';g.font='bold 27px monospace';g.fillText('GUIDANCE',256,311);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 const chip=new T.Mesh(new T.BoxGeometry(.33,.33,.024),new T.MeshBasicMaterial({map:tex,toneMapped:false}));insert.add(chip);
 const area=new T.HemisphereLight(0xb3d5ff,0x55382c,1.55);
 const lamp=new T.PointLight(0x61edff,2,3);
 const sun=new T.DirectionalLight(0xffe0ba,4.2);sun.position.set(2,3,1.7);
 const strip=new T.DirectionalLight(0x369bff,4);strip.position.set(-1,1,-1);
 scene.add(area,lamp,sun,strip,rig);
 const panel=document.createElement('dialog');panel.id='bench';
 panel.innerHTML='<div class="benchTitle"><small></small><h2></h2><p></p></div><button aria-label="Close inspection" id="abortBench">×</button><div class="panelOps"><strong></strong><div class="track"><b></b><i></i></div><div class="opRow"><button id="slideLeft" aria-label="Move left">◀</button><button id="extract"></button><button id="slideRight" aria-label="Move right">▶</button></div></div>';
 document.getElementById('game').append(panel);
 const el=s=>panel.querySelector(s),label=el('strong'),meter=el('.track'),handle=el('i'),band=el('b'),act=el('#extract');
 let finish=null,charging=false,pulse=0,x=0,key=0,t=0,reveal=0,ending=0,settled=false,message='',feedback=0;
 const tone=(frequency,length=.13)=>{if(sound.ctx)sound._strike(null,sound.ctx.currentTime,frequency,frequency*.85,.11,length,.17)};
 function close(ok){
   if(!finish)return;
   const exit=finish;finish=null;panel.close();exit(ok)
 }
 panel.oncancel=e=>{e.preventDefault();if(!ending)close(false)};
 el('#abortBench').onclick=()=>close(false);
 function goal(){return charging?(pulse===1?.27:.68):.70}
 const near=()=>Math.abs(x-goal())<=(charging?.128:.085);
 function action(){
   if(ending||!finish)return;
   if(!near()){
     feedback=.92;message=charging?'Missed the contact. Try the next pass.':x<goal()?'Move right into the amber zone':'Move left into the amber zone';
     tone(90);return
   }
   feedback=0;key=0;tone(810);
   if(charging&&++pulse<2){tone(480,.24);return}
   settled=true;ending=1.65;el('#abortBench').disabled=true;
   tone(1280,.3)
 }
 act.onclick=action;
 for(const [id,d] of [['#slideLeft',-1],['#slideRight',1]]){
   const b=el(id);
   b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);key=d;x=clamp(x+d*.025,0,1);feedback=0};
   b.onlostpointercapture=()=>key=0
 }
 const slide=e=>{if(!charging&&!ending){const r=meter.getBoundingClientRect();x=clamp((e.clientX-r.x)/r.width,0,1);feedback=0}};
 meter.onpointerdown=e=>{meter.setPointerCapture(e.pointerId);slide(e)};
 meter.onpointermove=e=>{if(meter.hasPointerCapture(e.pointerId))slide(e)};
 panel.onkeydown=e=>{
   if(e.code==='Escape')return;
   if(['KeyA','KeyD','ArrowLeft','ArrowRight','KeyE','Space','Enter'].includes(e.code)){
     e.preventDefault();e.stopPropagation();if(e.repeat)return;
     if(['KeyE','Space','Enter'].includes(e.code))action();
     else if(!charging){key=['KeyA','ArrowLeft'].includes(e.code)?-1:1;feedback=0;x=clamp(x+key*.022,0,1)}
   }
 };
 window.addEventListener('keyup',e=>{if(['KeyA','KeyD','ArrowLeft','ArrowRight'].includes(e.code))key=0});
 window.addEventListener('blur',()=>key=0);
 function start(charge,cb){
   finish=cb;charging=charge;settled=false;ending=key=t=pulse=feedback=0;reveal=charge?1:0;x=.12;
   const touch=document.body.dataset.mode==='touch';
   el('small').textContent=charge?'Tram depot    /    01 round remaining':'Road recovery    /    Your spent bullet';
   el('h2').textContent=charge?'Rebuild your last bullet':'Salvage the steering chip';
   el('p').textContent=charge?'Fit the chip you recovered. Two pulses of power will let you steer through the shield.':'The metal casing broke on impact. The chip inside lets you steer a bullet in flight. You’ll need it to reach ARGUS.';
   el('#abortBench').disabled=false;el('#slideLeft').hidden=el('#slideRight').hidden=charge;
   act.textContent=(touch?'':'E    /    ')+(charge?'Send pulse':'Extract chip');
   panel.showModal();act.focus({preventScroll:true});draw(0)
 }
 function draw(dt){
   if(!finish)return;
   t+=dt;feedback-=dt;
   if(ending){
     ending-=dt;
     if(ending<=0){close(true);return}
   }
   if(!settled)x=charging?.5-.47*Math.cos(t*2.01):clamp(x+key*dt*.44,0,1);
   const valid=near(),w=charging?.128:.085;
   band.style.left=(goal()-w)*100+'%';band.style.width=w*200+'%';
   handle.style.left=x*100+'%';panel.classList.toggle('match',valid);
   const help=document.body.dataset.mode==='touch'?'Drag the slider into the amber zone':'A / D  ·  Move into the amber zone';
   const text=settled?(charging?'Round charged   /   ready to steer':'Chip secured   /   casing discarded'):
    feedback>0?message:valid?(charging?'Now  •  Send pulse':'Aligned  •  Extract now'):charging?'Pulse '+(pulse+1)+' / 2   ·   Fire when the line enters amber':help;
   if(label.textContent!==text)label.textContent=text;
   const v=1-smoothstep(ending,.1,1.65);
   reveal=charging?(settled?1-v:1-pulse*.3):settled?.5+.5*v:.1+.42*smoothstep(x,.13,.70);
   const aspect=innerWidth/innerHeight;
   cam.aspect=aspect;cam.position.set(0,0,Math.max(4.2,5.35/aspect));cam.updateProjectionMatrix();
   rig.position.y=cam.position.z*.005;
   rig.rotation.set(t*.14,Math.sin(t*.56)*.13,.13+Math.sin(t*.5)*.065);
   tip.position.x=.54*reveal;base.position.x=-.54*reveal;
   const normal=new T.Vector3(1,0,0).applyQuaternion(rig.quaternion);
   head.normal.copy(normal);tail.normal.copy(normal).negate();
   head.constant=-tip.position.x-rig.position.dot(normal);tail.constant=base.position.x+rig.position.dot(normal);
   insert.visible=reveal>.24;insert.position.z=reveal*.84;insert.quaternion.copy(rig.quaternion).invert();
   insert.rotation.y=Math.sin(t*.9)*.32;insert.scale.setScalar(.67+1.12*reveal);
   lamp.position.set(0,.22,.51);lamp.intensity=(.08+.44*reveal)*(valid?1.65:1);
   const old=renderer.localClippingEnabled;renderer.localClippingEnabled=true;
   renderer.render(scene,cam);renderer.localClippingEnabled=old;
 }
 return {start,draw,get open(){return !!finish}}
}
