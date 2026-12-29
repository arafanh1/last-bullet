import {alloy,isolateArmour} from './alloy.js';
import * as T from 'three';
import {glb} from './cast.js';
import {walkingLina} from './lina.js';
import {biped,exitFloor,escortWalk} from './gait.js';
const V=T.Vector3;
const S=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
const bell=(t,a,b,c)=>S(a,b,t)*(1-S(b,c,t));

// Split the authored carry scan in its original seated pose. The standing
// trousers and their artificial stance are no longer used. Do not draw any
// of the old face, hood, radio or shoulders beneath the speaking actor.
function split(assembly){
 const m=assembly.root.children.find(m=>m.isSkinnedMesh),g=m.geometry;
 const a=g.attributes.position,idx=g.index.array,armor=[],boots=[],plate=[],lap=[];
 // The original scan joins the fabric to the hand along a contact seam.
 // Discard only connecting faces so the boot and hand can separate in air.
 const bone=g.attributes.skinIndex,uv=g.attributes.uv,lining=new Map();
 // Classify the part of the coat left between the robot's individual fingers
 // from its original texture. Remove this duplicate patch under the speaking coat.
 
 const cloth=new Uint8Array(a.count);
 const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d');
 const img=m.material.map.image,size=512;sheet.width=sheet.height=size;
 ctx.drawImage(img,0,0,size,size);
 const rgb=ctx.getImageData(0,0,size,size).data;
 for(let j=0;j<a.count;j++){
   if(a.getX(j)<.036||a.getY(j)<.537||a.getY(j)>.713||a.getZ(j)<.017)continue;
   const n=4*((Math.floor(uv.getX(j)*size)&511)+(Math.floor(uv.getY(j)*size)&511)*size);
   if(rgb[n]>rgb[n+2]*1.64&&rgb[n+1]>rgb[n+2]*1.29){

     cloth[j]=1;
   }
 }
 function carried(j){const b=bone.getX(j);return b===13||b>=4&&b<=6}
 for(let i=0;i<idx.length;i+=3){
   const j=idx[i],k=idx[i+1],h=idx[i+2];
   const x=(a.getX(j)+a.getX(k)+a.getX(h))/3;
   const y=(a.getY(j)+a.getY(k)+a.getY(h))/3;
   const z=(a.getZ(j)+a.getZ(k)+a.getZ(h))/3;
   // Preserve a one-triangle allowance at the outer knee. The original
   // contact vertices belonged to the glove and must follow the cloth now.
   const carryCount=Number(carried(j))+Number(carried(k))+Number(carried(h));
   if(carryCount===2&&y>.607&&z>.105&&x<.077){
     const edge=[j,k,h],tip=edge.find(i=>!carried(i));
     lining.set(tip,edge.find(carried));boots.push(j,k,h);
   }
   if(cloth[j]+cloth[k]+cloth[h]>0){
     if(carried(j)&&carried(k)&&carried(h)&&y>.621&&x<.1){
       boots.push(j,k,h);
     }else if(x<.226&&z>.051&&y<.68)lap.push(j,k,h);
     continue;
   }
   if(carried(j)!==carried(k)||carried(k)!==carried(h))continue;
   if(y>.687&&y<.922&&x<(y>.85?-.09:-.007)&&z<(y<.628?.043:.118)&&!carried(j))plate.push(j,h,k);
   if(x>.132&&y>.648&&z<.093&&z>-.128&&y<.892)continue;
   if(y>.685 && x>(y>.831?.091:.044) && z>-.113 && (x<.305||y>.772) && !(z>.147&&x<.122&&y<.752))continue;
   const leg=carried(j);
   (leg?boots:armor).push(j,k,h);
 }
 // The scan has no underlying shoulder behind the old hood. Reuse the
 // opposite armour from this same asset with its winding and UVs intact.
 const fill=g.clone();fill.setIndex(plate);
 fill.scale(-1,1,1);fill.translate(-.008,-.002,-.014);
 // Bring the bevel in front of the central mounting plate. Keep the
 // original shoulder and underarm at their scanned depth.
 const lip=fill.attributes.position;
 for(const j of new Set(plate)){
   const flange=(1-S(.025,.077,lip.getX(j)))*S(.716,.747,lip.getY(j))*(1-S(.839,.855,lip.getY(j)));
   lip.setZ(j,lip.getZ(j)+.011*flange);
 }
 // Cut along the planar join of the original breastplate, without
 // exposing the triangular border of the mirrored shoulder.
 const shoulder=m.material.clone();shoulder.side=T.DoubleSide;
 shoulder.defines={...m.material.defines,INNER_PLATE:1};
 const panel=new T.SkinnedMesh(fill,shoulder);panel.name='Rescuer / inner shoulder';
 panel.frustumCulled=false;assembly.root.add(panel);panel.bind(m.skeleton,new T.Matrix4());
 // Keep the original curve of the seated coat under the speaking jacket.
 // The scan fused this patch to the fingers. Attach it to the hip joint only.
 const seam=g.clone();seam.setIndex(lap);
 for(const i of new Set(lap)){
   const sx=a.getX(i),sy=a.getY(i),sz=a.getZ(i);
   seam.attributes.position.setXYZ(i,.135+(sx-.153)*.955,.563+(sy-.589)*.58,.155+(sz-.169)*.78);
   seam.attributes.skinWeight.setXYZW(i,1,0,0,0);
   seam.attributes.skinIndex.setXYZW(i,4,0,0,0);
 }
 const hem=new T.SkinnedMesh(seam,m.material);hem.name='Daughter / coat over thighs';
 hem.frustumCulled=false;assembly.root.add(hem);hem.bind(m.skeleton,new T.Matrix4());
 const pants=g.clone();pants.setIndex(boots);g.setIndex(armor);
 for(const [tip,base] of lining){
   for(const part of ['skinIndex','skinWeight']){
     const attr=pants.attributes[part];
     attr.copyAt(tip,attr,base);
   }
 }
 // Lined trousers. The upper part of the donor scan included a small
 // sliver of the original light-coloured belt at the jacket seam.
 const denim=m.material.clone();denim.side=T.DoubleSide;
 denim.onBeforeCompile=s=>{
   s.vertexShader='varying vec3 fabric;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n fabric=position;');
   s.fragmentShader='varying vec3 fabric;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
     float edge=smoothstep(.69,.715,fabric.y)*smoothstep(.042,.063,fabric.x);
     edge=max(edge,step(diffuseColor.b*1.38,diffuseColor.r)*smoothstep(.6,.629,fabric.y));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.017,.022,.036),edge);
     if(!gl_FrontFacing)diffuseColor.rgb=vec3(.027,.032,.051);
   `).replace('#include <opaque_fragment>',`
     // The lap was open where it met the donor glove. The underlying
     // reverse side is the same dark cloth under softer, scattered light.
     float knee=smoothstep(.573,.662,fabric.y);
     if(!gl_FrontFacing)outgoingLight=mix(outgoingLight,vec3(.037,.042,.061),knee);
     outgoingLight=max(outgoingLight,knee*vec3(.014,.017,.027));
     #include <opaque_fragment>
   `);
 };
 const clothing=new T.SkinnedMesh(pants,denim);
 clothing.frustumCulled=false;clothing.name='Daughter / seated legs and boots';
 m.name='Rescuer / armour and cradle';assembly.root.add(clothing);clothing.bind(m.skeleton,new T.Matrix4());
}
function contact(scene){
 const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');
 const g=ctx.createRadialGradient(64,64,0,64,64,64);
 g.addColorStop(0,'#000a14fa');g.addColorStop(.42,'#000611ab');g.addColorStop(1,'#00061000');
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
 const mat=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false});
 const shadow=new T.Mesh(new T.PlaneGeometry(1,1),mat);shadow.rotation.x=-Math.PI/2;
 scene.add(shadow);return shadow;
}
export async function rescue(scene,rig,G){
 const [scan,streetScan,standing]=await Promise.all([glb('rescuer'),glb('lina'),glb('guardian')]);
 const guard=biped(standing,-Math.PI/2,true);
 const escort=new T.Group();escort.name='Shelter Six / departure';
 escort.position.set(-19.6,0,-32.9);escort.rotation.y=Math.PI/2-.77;scene.add(escort);
 guard.root.scale.setScalar(3.14);escort.add(guard.root);
 const lina=walkingLina(streetScan,rig),walker=lina.root;
 escort.visible=false;escort.add(walker);
 const actor=rig(scan,-Math.PI/2,[
   ['pelvis',0,.455,-.094],['chest',0,.52,-.084],['visor',-.008,.859,-.014,1],
   ['cradle',0,.652,.055,1],['child',.148,.659,.094,3],
   ['shinLeft',.041,.693,.222,13],['shinRight',-.027,.709,.164,13],
   ['hipRear',-.105,.455,-.13],['kneeRear',-.119,.269,-.084,7],
   ['footRear',-.121,.18,-.303,8],['hipFront',.086,.46,-.07],
   ['kneeFront',.089,.38,.094,10],['footFront',.093,.08,.135,11],
   ['thighs',.108,.647,.12,4],
   ['support',.221,.579,.043,3]
 ],(x,y,z)=>{
   const child=y>.388&&y<.766&&x>-.216&&x<.124&&z>.119&&
    (z>.212||x>-.051||y<.518&&x>-.189&&z>.183)&&(z>.151||y>.631);
   if(child){
     const front=S(.131,.183,x+z*.8),knee=1-S(.612,.719,y);
     return [[5,front*knee],[6,(1-front)*knee],[13,1]]
   }
   // A separate wrist anchor curls the existing scanned glove around the
   // back of the raincoat. Blend only at the elbow end of the gauntlet.
   const palm=S(.107,.131,x)*S(.493,.546,y)*(1-S(.669,.717,y))*S(.045,.148,z);
   if(palm>0)return [[14,palm],[3,1]];
   const helmet=(1-S(.074,.095,Math.abs(x+.004)))*S(.85,.873,y);
   const arm=S(.425,.509,y)*(1-S(.651,.78,y))*Math.max(S(.09,.151,z),S(.139,.26,Math.abs(x)));
   if(y>.519||arm>.02)return [[2,helmet],[3,arm],[1,S(.441,.563,y)]];
   if(x<-.012)return [[9,1-S(-.227,-.169,z+.62*y)],[8,1-S(.25,.3,y)],[7,1-S(.422,.49,y)]];
   return [[12,1-S(.064,.099,y)],[11,1-S(.346,.397,y)],[10,1-S(.422,.49,y)]];
 });
 split(actor);
 // Fit the speaking coat over the lap. Round its original flat scan boundary
 // back under the hips and bring the front folds over the seated thighs.
 G.traverse(m=>{
   if(!m.isSkinnedMesh)return;
   const g=m.geometry,a=g.attributes.position;
   for(let i=0;i<a.count;i++){
     let x=a.getX(i),y=a.getY(i),z=a.getZ(i);
     // Flatten the lower sleeve into the supporting palm.
     x-=.072*S(.059,.301,x)*(1-S(.24,.51,y));
     if(x>.089&&y<.48){
       const press=S(.089,.234,x)*(1-S(.25,.49,y));
       z-=.11*press;
       a.setZ(i,z)
     }
     a.setX(i,x);
     const hem=1-S(0,.21,y),fold=1-S(.001,.058,y);
     if(hem>0){
       const flank=S(.012,.31,x);
       x+=(-.134*hem-.029*flank*hem)-x*.847*fold;
       z+=.098*hem-z*.84*fold;
       const drape=1.34*(x+.117)*(x+.117)+.61*(z-.083)*(z-.083);
       y-=.073*hem+(.049-drape)*fold;
       z+=.006*fold;x-=.045*fold;
       a.setXYZ(i,x,y,z);
     }
   }
   g.computeVertexNormals();
 });
 const R=actor.root,[hip,spine,mask,arms,child,near,far,rear,knee,boot]=actor.bones;
 R.scale.setScalar(3.76);R.rotation.y=.055;scene.add(R);
 child.add(G);G.scale.setScalar(.314);G.position.set(.012,-.062,.004);
 G.rotation.set(-.113,-.47,.044);
 // Keep the arm's grip continuous across the impact and the seated pose.
 const support=actor.bones[14];
 const a=contact(scene),b=contact(scene),wash=contact(scene);
 const soles=R.children.find(o=>o.isSkinnedMesh),positions=soles.geometry.attributes.position;
 // The visor light is baked into the helmet. Fade the illuminated slot
 // in local space so it stays in register as the helmet bows.
 // Surface engraving in the forearm's bind pose. It follows the original
 // plate and its skin weights even when the elbows compress on impact.
 // Single strokes, retraced nicks, and two deliberate strikes across the
 // completed names. The grayscale profile is the depth of the cut.
 const names=document.createElement('canvas');names.width=640;names.height=448;
 const ctx=names.getContext('2d');ctx.fillStyle='#000';ctx.fillRect(0,0,640,448);
 // The three scratched-through names must match the pickup, the
 // wristband order and the ferry roster. Lina is Six's final rescue.
 const cuts=new Path2D([
  'M47 99L69 24 118 94 143 18',
  'M200 25L173 30 153 58 152 80 171 95 202 91 232 62 229 36 210 24 193 25',
  'M305 21L278 27 257 51 252 77 268 93 297 91 326 65 332 34 312 21 296 23',
  'M351 98L373 20M368 29L418 20 441 26 442 43 426 54 366 63 433 96',
  'M54 202L126 126 143 202M67 176L151 171',
  'M172 202L196 130 239 199 267 119',
  'M291 123L310 161 371 121M310 160L299 199',
  'M362 199L434 119 450 198M367 177L462 166',
  'M42 305L69 224M62 235L113 225 133 237 126 249 73 265 131 302',
  'M146 305L218 221 232 301M151 280L244 271',
  'M268 228L289 304 355 220M401 220L376 303',
  'M90 335L61 419 132 412M195 329L165 417M220 415L252 335 300 412 326 328',
  'M352 414L425 327 444 414M356 392L455 375'
 ].join(' '));
 const strike=new Path2D('M21 93L253 57 503 37M27 194L217 161 487 149M32 288L187 263 439 246');
 const nicks=new Path2D('M46 106L72 21M370 18L361 61M23 99L216 67 448 46M63 193L318 157M47 296L167 268M225 305L221 260M53 421L135 410M197 337L172 404M343 423L409 346');
 ctx.lineJoin='bevel';
 for(const [width,gray] of [[17,18],[14,62],[11,131],[8,181],[4,231],[2,253]]){
   ctx.strokeStyle='rgb('+gray+','+gray+','+gray+')';
   ctx.lineWidth=width;ctx.stroke(cuts);
   ctx.lineWidth=width*.76;ctx.stroke(strike);
   if(width>9){ctx.lineWidth=width*.235;ctx.stroke(nicks)}
 }
 const etched=new T.CanvasTexture(names);etched.anisotropy=4;
 const power={value:1},count={value:0};
 const serial=document.createElement('canvas');serial.width=320;serial.height=176;
 const pen=serial.getContext('2d');pen.fillStyle='#000';pen.fillRect(0,0,320,176);
 pen.font='900 173px Arial';pen.fillStyle='white';pen.fillText('06',58,147);
 pen.fillStyle='black';pen.fillRect(0,75,320,7);
 const stencil=new T.CanvasTexture(serial);stencil.anisotropy=4;
 const inner=R.getObjectByName('Rescuer / inner shoulder');
 isolateArmour(soles);
 inner.material.onBeforeCompile=soles.material.onBeforeCompile=shader=>{
   shader.uniforms.visorPower=power;shader.uniforms.serial={value:stencil};shader.uniforms.list=count;shader.uniforms.record={value:etched};
   shader.vertexShader='varying vec3 helmetPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n helmetPos=position;');
   shader.fragmentShader='varying vec3 helmetPos;uniform float visorPower;uniform sampler2D record,serial; uniform float list;\n'+shader.fragmentShader
    .replace('#include <map_fragment>',`
     #include <map_fragment>
     vec2 plate=mat2(.986,.167,-.167,.986)*(helmetPos.xy-vec2(-.176,.581))/vec2(.124,.075)+.5;
     vec2 tag=(helmetPos.xy-vec2(-.043,.769))/vec2(.091,.048)+.5;
     float serialInk=texture2D(serial,tag).r*smoothstep(.006,.031,helmetPos.z);
     // Fine tool chatter stays fixed in the gauntlet's bind coordinates.
     vec2 q=plate*114.;
     plate+=.00155*vec2(sin(q.y+q.x*.58),cos(q.x+q.y*.68));
     float trench=texture2D(record,plate).r*smoothstep(.10,.138,helmetPos.z);
     float bare=smoothstep(.025,.29,trench);
     float channel=smoothstep(.27,.97,trench);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.146,.13)*(1.-.91*channel),bare);
    `).replace('#include <metalnessmap_fragment>',`
     #include <metalnessmap_fragment>
     roughnessFactor=mix(roughnessFactor,.31+.36*channel,bare);
     metalnessFactor=mix(metalnessFactor,.72,bare);
    `).replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     // Differentiate a recessed V profile on the skinned surface, using
     // the same eye-space frame as the scanned tangent-space normal map.
     vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
     vec3 tx=cross(dy,normal),ty=cross(normal,dx);
     float det=dot(dx,tx);
     float height=-.0033*trench;
     vec3 slope=dFdx(height)*tx+dFdy(height)*ty;
     normal=normalize(normal-sign(det)*slope/max(abs(det),1.e-10));
    `).replace('#include <opaque_fragment>',`
     #ifdef INNER_PLATE
     float joint=min(helmetPos.x-.014,.838-helmetPos.y);
     if(helmetPos.y>.704&&helmetPos.x<.086){
       if(joint<0.) discard;
       outgoingLight*=.26+.74*smoothstep(.0006,.00185,joint);
       outgoingLight+=.061*(1.-smoothstep(.0003,.0014,abs(joint-.0023)));
     }
     #endif
     outgoingLight*=1.-.86*serialInk;
     outgoingLight*=1.-.78*channel;
     float trace=(1.-smoothstep(.005,.021,abs(plate.y-list)))*step(0.,plate.x)*step(plate.x,1.)*smoothstep(.10,.138,helmetPos.z);
     outgoingLight+=vec3(1.,.412,.062)*trace*visorPower*.7;
     float slot=1.-smoothstep(.007,.012,abs(helmetPos.y-.906+.056*helmetPos.x));
     slot*=smoothstep(.022,.032,helmetPos.z)*(1.-smoothstep(.048,.055,abs(helmetPos.x)));
     outgoingLight*=1.-.994*slot*(1.-min(1.,visorPower));
     outgoingLight+=vec3(1.,.52,.11)*slot*max(0.,visorPower-1.)*2.9;
     #include <opaque_fragment>`);
   alloy(shader,false);
 };
 // The standing scan has the same eye colour and unit stencil as the
 // carry performance. The pulses answer the later three-flash decision.
 const signal={value:0};
 for(const o of guard.root.children)if(o.isSkinnedMesh){
   o.material.onBeforeCompile=shader=>{
     shader.uniforms.signal=signal;shader.uniforms.serial={value:stencil};
     shader.vertexShader='varying vec3 pose;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n pose=position;');
     shader.fragmentShader='varying vec3 pose;uniform float signal;uniform sampler2D serial;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
       vec2 tag=(pose.xy-vec2(.002,.761))/vec2(.086,.046)+.5;
       float number=texture2D(serial,tag).r*smoothstep(.063,.089,pose.z);
       outgoingLight*=1.-.97*number;
       float lamp=smoothstep(.857,.871,pose.y)*(1.-smoothstep(.938,.946,pose.y))*smoothstep(.056,.086,pose.z);
       float amber=smoothstep(.012,.21,diffuseColor.r-max(diffuseColor.g,diffuseColor.b)*1.12);
       outgoingLight+=lamp*amber*vec3(1.,.42,.066)*(.85+signal*9.);
       #include <opaque_fragment>
     `);
     alloy(shader,true);
   }
 }
 const feet=Array.from({length:6},()=>contact(escort));
 function depart(t,clock){
   const stop=S(6.99,7.67,t),wait=S(7.45,8.23,t);
   const depth=escortWalk(guard,t);
   const floor=exitFloor;
   guard.root.position.set(-.678,floor(depth),3.87);
   const lookDown=S(5.63,6.69,t)-S(7.69,8.93,t)+.67*(S(10.31,11.22,t)-S(12.31,13.74,t));
   guard.head.rotation.x+=.47*lookDown+.034*Math.sin(clock*2.2);
   guard.head.rotation.y+=.61*lookDown-.27*wait;
   guard.chest.rotation.y-=.18*wait;
   // Slow the left arm into a protective guard across the open side.
   const cover=S(6.18,7.46,t);
   guard.left.upper.rotation.x-=.17*cover;
   guard.left.upper.rotation.z+=.116*cover;
   guard.left.forearm.rotation.x-=.14*cover;
   guard.left.hand.rotation.z-=.25*cover;
   guard.right.forearm.rotation.x-=.22*wait;
   signal.value=0;
   for(const b of [7.01,7.34,7.67])signal.value+=bell(t,b-.08,b,b+.146);
   // Integrate the smooth braking envelope so the last step stops without a slide.
   const tail=T.MathUtils.clamp((t-6.99)/.68,0,1);
   const kidZ=3.94+1.001*(Math.min(t,6.99)+.68*(tail-tail**3+.5*tail**4));
   walker.position.set(1.008,floor(kidZ),kidZ);
   walker.rotation.y=0;
   lina.walk(t,clock,stop);
   for(let i=0;i<2;i++){
     const p=guard.legs[i].ankle,sh=feet[i],foot=lina.feet[i],small=feet[i+2];
     const z=3.87+3.14*(p.z+.045);
     sh.position.set(-.678+3.14*p.x,floor(z)+.032,z);sh.scale.set(1.17,1.43,1);
     sh.material.opacity=1-.84*S(.081,.14,p.y);
     small.position.set(walker.position.x+foot.x*1.54,floor(kidZ+foot.z*1.54)+.032,kidZ+foot.z*1.54);
     small.scale.set(.55,.68,1);small.material.opacity=1-10*foot.y;
   }
   feet[4].position.set(-.68,floor(depth)+.016,depth);feet[4].scale.set(2.53,1.62,1);feet[4].material.opacity=.39;
   feet[5].position.set(1.01,floor(kidZ)+.016,kidZ);feet[5].scale.set(1.07,.87,1);feet[5].material.opacity=.56;
 }

 function rescueVisible(show){
   R.visible=a.visible=b.visible=wash.visible=show;
   escort.visible=false
 }
 const samples=[];for(let i=0;i<positions.count;i++){
   if(positions.getZ(i)<-.148&&positions.getY(i)<.257)samples.push(i)
 }
 const probe=new V();
 // Plant the trailing boot after the catch instead of freezing a run mid-step.
 // Find its rest angle against the ground on the actual scanned vertices.
 function lowest(angle){
   knee.rotation.x=angle;boot.rotation.set(-.944-angle,-.48,0,"YXZ");R.updateMatrixWorld(true);
   let y=10;
   for(const i of samples)y=Math.min(y,soles.getVertexPosition(i,probe).y);
   return y
 }
 let lo=-1.15,hi=0;
 for(let j=0;j<12;j++){const m=(lo+hi)/2;if(lowest(m)<.002)lo=m;else hi=m}
 const rest=(lo+hi)/2;
 function play(u,clock,walking=false){
   rescueVisible(!walking);
   escort.visible=walking;
   power.value=1;count.value=-3;
   walker.visible=true;
   if(walking){G.visible=false;depart(u,clock);return}
   G.visible=true;
   if(G.parent!==child){
     child.add(G);G.scale.setScalar(.314);G.position.set(.012,-.062,.004);G.rotation.set(-.113,-.47,.044);
   }
   // Later story close-ups use the separately imported carry pose.
   const glance=.58*bell(u,11.7,12.65,14.58);
   R.position.set(-10.08,0,-27.27);
   support.rotation.set(-.412,-.129,-.02,'YXZ');
   support.position.set(.283,-.09,-.029);
   child.position.set(.148,.004,.039);child.rotation.x=-.079;
   arms.position.y=.141;arms.rotation.x=-.038;
   spine.rotation.set(.015+.006*Math.sin(clock*2.47),.078+.012*Math.sin(clock*1.8),.018*glance);
   mask.rotation.set(-.045+.191*glance,.221*glance+.018*Math.sin(clock*2),-.028*glance);
   knee.rotation.x=rest;boot.rotation.set(-.944-rest,-.48,0,"YXZ");
   a.position.set(-9.71,.024,R.position.z+.58);a.scale.set(1.46,1.84,1);
   b.position.set(-10.54,.026,-28.17);b.scale.set(1.24,1.85,1);b.material.opacity=.98;
   wash.position.set(-10.1,.02,-27.3);wash.scale.set(4.27,3.53,1);
 }
 return {R,spine,mask,play,escort,guard,walker,lina,arms,near,far,rest,rescueVisible,power,count,signal,feet};
}
