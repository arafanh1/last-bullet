import {stageTape} from './tape.js';
import {speakLina} from './articulation.js';
import {separateLips,sculpt} from './lipMesh.js';
import {rig} from './rig.js';
import {digitBones,gripWeights,handPerformance} from './handset.js';
import {rescue} from './rescue.js';
import {cores} from './flight.js';
import {nest} from './nest.js';
import * as T from 'three';
import {glb} from './cast.js';
const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
const inside=(x,a,b,soft)=>smooth(a-soft,a,x)*(1-smooth(b,b+soft,x));
const beat=(x,a,b,c)=>smooth(a,b,x)*(1-smooth(b,c,x));
const V=T.Vector3;

export function voiceCurve(sound,name,t){
 const buf=sound.lines?.[name];if(!buf||t<0||t>=buf.duration)return 0;
 const a=buf.getChannelData(0),i=Math.round(t*buf.sampleRate);let e=0;
 for(let j=Math.max(0,i-570);j<Math.min(a.length,i+320);j+=5)e+=a[j]*a[j];
 return Math.min(1,Math.sqrt(e/175)*5.1)
}

function fatherRig(mesh){
 const actor=rig(mesh,-Math.PI/2,[
  ['chest',0,.18,-.12],['neck',.035,.655,-.102],['chin',.04,.744,-.035,1],
  ['lidL',0,.823,.044,1],['lidR',.08,.823,.044,1],
  ['browL',0,.841,.05,1],['browR',.08,.841,.05,1],
  ['mouth',.043,.73,.057,1]
 ],(x,y,z)=>{
   const head=inside(x,-.082,.141,.025)*smooth(.62,.706,y);
   const chin=inside(x,-.017,.101,.027)*inside(y,.682,.723,.012)*smooth(-.025,.031,z);
   const edge=Math.abs(x-.041);
   const lid=inside(y,.825,.831,.007)*smooth(.016,.036,z)*inside(edge,.028,.054,.009);
   const brow=inside(y,.837,.846,.021)*smooth(.02,.042,z)*inside(edge,.017,.044,.016);
   const corner=inside(Math.abs(x-.043),.021,.035,.014)*inside(y,.724,.733,.014)*smooth(.019,.04,z);
   return [[x<.04?3:4,lid],[x<.04?5:6,brow],[7,corner],[2,chin],[1,head]]
 });
 actor.root.children.forEach(o=>{if(o.isSkinnedMesh)refineScan(o.geometry)});
 return actor;
}
// Relax two raised scan defects and the fringe before the first pose. Weld
// only for averaging, so split UVs, original normals elsewhere and skinning stay intact.
function refineScan(g){
 const {position:p,normal:n}=g.attributes,faces=g.index.array;
 const points=new Map(),refs=[],work=[];
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   if(y<.765||z<-.01)continue;
   const key=x+','+y+','+z;
   let q=points.get(key);
   if(!q){
     const nose=1-smooth(.006,.011,Math.hypot(x-.044,y-.827,z-.058));
     const cheek=1-smooth(.007,.014,Math.hypot(x-.11,y-.796,z-.028));
     const hair=smooth(.835,.86,y)*smooth(.047,.068,z);
     const weight=Math.max(.55*nose,.52*cheek,.056*hair);
     q={v:new V(x,y,z),next:new V(),avg:new V(),weight,links:new Set(),ids:[]};
     points.set(key,q);if(weight)work.push(q);
   }
   refs[i]=q;q.ids.push(i);
 }
 for(let i=0;i<faces.length;i+=3){
   for(let j=0;j<3;j++){
     const a=refs[faces[i+j]],b=refs[faces[i+(j+1)%3]];
     if(a&&b){a.links.add(b);b.links.add(a)}
   }
 }
 for(let step=0;step<9;step++){
   for(const q of work){
     if(!q.links.size){q.next.copy(q.v);continue}
     q.next.set(0,0,0);
     for(const b of q.links)q.next.add(b.v);
     q.next.multiplyScalar(1/q.links.size).lerp(q.v,1-q.weight);
   }
   for(const q of work)q.v.copy(q.next);
 }
 const ab=new V(),ac=new V();
 for(let i=0;i<faces.length;i+=3){
   const a=refs[faces[i]],b=refs[faces[i+1]],c=refs[faces[i+2]];
   if(!a||!b||!c)continue;
   ab.subVectors(b.v,a.v).cross(ac.subVectors(c.v,a.v));
   a.avg.add(ab);b.avg.add(ab);c.avg.add(ab);
 }
 for(const q of work){
   q.avg.normalize();
   for(const i of q.ids){
     p.setXYZ(i,q.v.x,q.v.y,q.v.z);
     ab.fromBufferAttribute(n,i).lerp(q.avg,Math.min(1,q.weight*5)).normalize();
     n.setXYZ(i,ab.x,ab.y,ab.z);
   }
 }
}
function childRig(mesh){
 return rig(mesh,-Math.PI/2,[
  ['chest',0,.23,-.03],['neck',.013,.565,.005],['jaw',.005,.708,.047,1],
  ['radio',-.28,.205,.144],['lidL',-.048,.793,.13,1],['lidR',.055,.793,.13,1],
  ['wrist',-.217,.37,.197,3],['index',-.224,.498,.241,6],
  ['middle',-.224,.458,.24,6],['brows',.006,.816,.136,1],...digitBones
 ],(x,y,z)=>{
   const hold=gripWeights(x,y,z);
   if(hold)return hold;
   const jaw=inside(x,-.041,.051,.027)*inside(y,.633,.680,.011)*smooth(.087,.147,z);
   const eyelid=inside(y,.798,.807,.008)*smooth(.11,.13,z);
   const hood=smooth(.55,.656,y);
   const brow=inside(y,.818,.83,.018)*inside(Math.abs(x-.004),.025,.049,.022)*smooth(.1,.13,z);
   return [[9,brow],[2,jaw],[x<0?4:5,eyelid*inside(x,x<0?-.071:.036,x<0?-.026:.08,.011)],[1,hood]];
 })
}
// Keep the small contact shadow between the lips attached to the original UVs
// as the jaw opens. Each actor uses a different bind-space lip center.
function speech(actor,x,y,z,r,eyes){
 const kid=r>.037;
 // Each scan has a different lid contour and resting lip line. Work in
 // bind space so these corrections rotate with the head and the jaw.
 const opening={value:0,articulation:{value:new V()},grief:{value:0},blink:{value:0},gaze:{value:new T.Vector2()},coat:{value:0},tear:{value:0},shape:{value:0}};
 const lip={value:new T.Vector4(x+.0015,y+(kid?.0014:-.00035),z,r)};
 const uniforms={opening,articulation:opening.articulation,grief:opening.grief,eyelid:opening.blink,lip,gaze:opening.gaze,
   coat:opening.coat,tear:opening.tear,shape:opening.shape,eyes:{value:new T.Vector4(...eyes)},childFace:{value:kid?1:0}};
 const shared=`
 varying vec3 bindPos;
 #ifdef LINA_LIPS
 varying float insideLip;
 uniform vec3 articulation;
 #endif
 uniform float opening,grief,eyelid,childFace,shape,tear,coat;
 uniform vec2 gaze;
 uniform vec4 lip,eyes;
 vec2 orbit(vec3 v){
   float centre=v.x<lip.x?eyes.x+.003*childFace:eyes.y+.007*childFace;
   return (v.xy-vec2(centre,eyes.z))/mix(vec2(.019,.0059),vec2(.022,.0086),childFace);
 }
 float lipLine(float u){
   return lip.y-mix(.00135,.00535,childFace)*smoothstep(.12,.97,abs(u))-.00043*(1.-smoothstep(0.,.18,abs(u)));
 }
 `;
 actor.traverse(o=>{
  if(!o.isSkinnedMesh)return;
  if(kid){
    separateLips(o.geometry);
    o.material.defines={...o.material.defines,LINA_LIPS:1};
  }
  o.material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,uniforms);
   shader.vertexShader=shared+'\n#ifdef LINA_LIPS\n attribute vec3 lipEdge;\n#endif\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    bindPos=position;
    // Lift the lower edge to the hip as she folds. The sleeve and radio
    // remain independently weighted throughout the fall.
    float hem=coat*(1.-smoothstep(.023,.313,position.y));
    transformed.y-=hem*(.065+.325*position.x+.39*min(0.,position.y));
    transformed.z-=.061*hem;
    transformed.x+=.021*hem;
    float dx=abs(position.x-lip.x);
    float face=smoothstep(eyes.w-.017,eyes.w,position.z);
    float height=position.y-eyes.z;
    // Lift the medial brow, keeping the forehead and temple connected.
    float medial=(1.-smoothstep(.014,.052,dx))*smoothstep(.002,.016,height)*(1.-smoothstep(.032,.069,height));
    transformed.y+=face*medial*mix(.001+.005*grief,.009*grief,childFace);
    vec2 eye=orbit(position);
    float iris=face*(1.-smoothstep(.28,1.23,length(eye*vec2(1.,.79))));
    transformed.xy+=gaze*iris*(1.-eyelid);
    float u=(position.x-lip.x)/lip.w;
    float v=position.y-lipLine(u);
    float mouth=smoothstep(lip.z-.019,lip.z,position.z)*(1.-smoothstep(.004,.031,abs(v)));
    float corner=smoothstep(.19,.88,abs(u))*(1.-smoothstep(.9,1.78,abs(u)));
    float centreLip=(1.-smoothstep(.13,1.,abs(u)))*mouth;
    transformed.y-=grief*corner*mouth*mix(.0032,.0068,childFace);
    #ifndef LINA_LIPS
    transformed.y+=opening*centreLip*mix(-.003,.0016,smoothstep(-.006,.005,v));
    transformed.x-=shape*.0034*corner*sign(u)*mouth;
    transformed.z+=shape*.0024*centreLip;
    #endif
    ${sculpt}
   `);
   shader.fragmentShader=shared+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
     // Keep the inside of the hood in shadow beneath the rain lip.
     float lining=childFace*smoothstep(.081,.124,abs(bindPos.x))*(1.-smoothstep(.123,.172,abs(bindPos.x)))*(1.-smoothstep(.089,.132,bindPos.z))*smoothstep(.632,.721,bindPos.y);
     diffuseColor.rgb*=1.-.69*lining;
     if(!gl_FrontFacing)diffuseColor.rgb*=.24;
     float skin=smoothstep(eyes.w-.014,eyes.w,bindPos.z)
       *(1.-smoothstep(.069,.105,abs(bindPos.x-lip.x)))
       *smoothstep(lip.y-.079,lip.y-.023,bindPos.y)
       *(1.-smoothstep(eyes.z+.036,eyes.z+.082,bindPos.y));
     vec3 cell=bindPos*840.;
     float detail=1.-smoothstep(.54,1.85,length(fwidth(cell)));
     vec3 seed=fract(floor(cell)*vec3(.1031,.11369,.13787));
     seed+=dot(seed,seed.yzx+19.19);
     float grain=fract((seed.x+seed.y)*seed.z)-.5;
     diffuseColor.rgb*=1.+skin*(.074*detail*grain);
     // Soft transmission on warm skin, avoiding the hood and radio casing.
     diffuseColor.rgb*=1.+skin*vec3(.058,.023,.012);
     float fabric=childFace*smoothstep(.07,.25,diffuseColor.g-diffuseColor.b);
     diffuseColor.rgb*=1.+.058*grain*fabric;
     float speck=smoothstep(.41,.486,grain)*fabric;
     float casing=childFace*(1.-smoothstep(.025,.055,diffuseColor.g))*smoothstep(.145,.17,bindPos.z)*step(bindPos.x,-.102);
     diffuseColor.rgb+=casing*vec3(.004,.006,.008)*(.7+grain*.26);
     vec2 e=orbit(bindPos);
     float orbital=skin*(1.-smoothstep(.97,1.42,length(e*vec2(.88,.70))));
     float irisLight=1.-smoothstep(.034,.085,length((e-vec2(-.102-.22*childFace,.23))*vec2(1.,.37)));
     // Track the upper lid across the iris and shade the wet edge under it.
     float closedLine=-.81+.24*e.x*e.x;
     float edge=mix(1.28-.45*e.x*e.x,closedLine,eyelid);
     float coverage=orbital*smoothstep(0.,.35,eyelid)*smoothstep(edge-.45,edge+.08,e.y+.49*smoothstep(.83,1.,eyelid));
     #ifdef LINA_LIPS
     // At full contact the lid covers the whole sclera, including the
     // temporal edge. Keep the lash line on the lower arc as it closes.
     float closeEye=smoothstep(.37,.67,eyelid);
     vec2 lidUV=e-vec2(.09,0.);
     orbital=skin*(1.-smoothstep(.99,1.29,length(lidUV*vec2(.685,.483))));
     edge=mix(1.28-.46*lidUV.x*lidUV.x,-.56+.29*lidUV.x*lidUV.x,smoothstep(.04,.79,eyelid));
     coverage=orbital*smoothstep(0.,.32,eyelid)*smoothstep(edge-.42,edge+.05,e.y+1.20*closeEye);
     #endif
     float lash=1.-smoothstep(.09,.32,abs(e.y-edge));
     vec3 lidColour=mix(vec3(.247,.119,.092),vec3(.383,.193,.123),childFace);
     #ifdef LINA_LIPS
     lidColour=vec3(.364,.169,.116)*(1.-.22*smoothstep(.60,1.31,e.y));
     lash*=(1.-smoothstep(.89,1.33,abs(lidUV.x)))*smoothstep(.08,.49,eyelid);
     #endif
     diffuseColor.rgb=mix(diffuseColor.rgb,lidColour*(.90+.085*e.y),coverage);
     diffuseColor.rgb*=1.-.83*lash*orbital*eyelid;
     float glint=skin*irisLight*(1.-smoothstep(.13,.53,eyelid));
     // Wet lower lid and a narrow bead that follows the cheek as he looks down.
     float below=eyes.z-.007-bindPos.y;
     float fall=.0025+.046*smoothstep(.23,1.,tear);
     float across=bindPos.x-eyes.x+.002+.15*below-.00075*sin(140.*below);
     float water=skin*smoothstep(0.,.28,tear);
     float track=water*smoothstep(-.003,.001,below)*(1.-smoothstep(fall-.002,fall+.001,below))*(1.-smoothstep(.0002,.0017,abs(across)));
     float bead=water*(1.-smoothstep(0.,1.,length(vec2(across,below-fall)/vec2(.0024,.0036))));
     float glimmer=water*(1.-smoothstep(0.,1.,length(vec2(across+.0007,below-fall+.0009)/vec2(.00087,.0015))));
     diffuseColor.rgb*=1.-.14*track-.31*bead;
     float flush=1.-smoothstep(.56,1.37,length((abs(bindPos.xy-vec2(lip.x,eyes.z-.031))-vec2(.058,0.))/vec2(.036,.025)));
     diffuseColor.rgb*=1.+skin*flush*(.44+.56*grief)*vec3(.1,-.037,-.042);
     // As the lips part, the top edge catches light briefly. Keep the
     // corners in contact even on the broad vowel of "mine".
     float u=(bindPos.x-lip.x)/lip.w;
     float v=bindPos.y-lipLine(u);
     float spread=1.-smoothstep(.05,.98,abs(u)*(1.+.16*shape));
     float high=.00035+opening*spread*mix(.0033,.0043,childFace);
     float low=-.00061-opening*spread*mix(.0039,.0056,childFace);
     float seam=smoothstep(low-.00118,low+.00061,v)*(1.-smoothstep(high-.00032,high+.00067,v));
     float cavity=seam*smoothstep(lip.z-.014,lip.z,bindPos.z)*smoothstep(.025,.24,spread)*smoothstep(.01,.33,opening);
     #ifdef LINA_LIPS
     float inner=smoothstep(.0,.17,insideLip);
     float depthLip=smoothstep(.10,.70,insideLip);
     vec3 wetEdge=mix(vec3(.121,.028,.028),vec3(.017,.0023,.0034),depthLip);
     diffuseColor.rgb=mix(diffuseColor.rgb,wetEdge,inner);
     cavity=inner;
     #else
     // The adult scan is a closed shell. Cutting a hole exposed stray
     // triangles on its reverse side. Shade the narrow inner edge on the
     // deforming surface, in the same bind space as his jaw.
     float tooth=abs(fract(u*3.25)-.5);
     float ledge=high-.0028*smoothstep(.06,.58,opening)*spread;
     float arch=smoothstep(ledge-.00046,ledge+.00042,v)
           *(1.-smoothstep(high-.00078,high+.00018,v))
           *(1.-smoothstep(.24,.66,abs(u)))*smoothstep(.16,.53,opening);
     float relief=1.-.22*smoothstep(.37,.5,tooth);
     vec3 inside=mix(vec3(.015,.002,.003),vec3(.187,.145,.134)*relief,arch);
     diffuseColor.rgb=mix(diffuseColor.rgb,inside,cavity);
     #endif
`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     float fingers=(1.-smoothstep(-.157,-.103,bindPos.x))*smoothstep(.201,.24,bindPos.z)*smoothstep(.29,.43,bindPos.y);
     roughnessFactor=mix(roughnessFactor,.37-.2*speck,.78*fabric);
     roughnessFactor=mix(roughnessFactor,.45,casing);
     #ifdef LINA_LIPS
     roughnessFactor=max(roughnessFactor,.93*coverage);
     #endif
     roughnessFactor=max(roughnessFactor,.63*fingers);
     roughnessFactor=mix(max(roughnessFactor,max(.62*skin,.87*cavity)),.17,min(1.,.72*track+bead));`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
     #ifdef LINA_LIPS
     // Suppress baked eyelash detail under the closed upper lid.
     normal=normalize(mix(normal,normalize(vNormal),coverage*.85));
     #endif`)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
     totalEmissiveRadiance+=vec3(.67,.79,.92)*(.77*glimmer+.07*bead+.019*track);
     totalEmissiveRadiance+=glint*vec3(.33,.39,.46)+skin*vec3(.012,.005,.0035)*(1.-cavity);`);
  }
 });
 return opening
}
// MakeHuman CC0 oral shell and complete dental arches. The upper incisors
// stay with the skull, and the lower ones slide down and back on the jaw.
function fitMouth(scan,skull,origin,centre,kid,signal){
 const unit=kid?.187:.132;
 // The lip blocks direct reflections from the sky and work lights. Bake
 // inside-mouth occlusion into the imported arches in dental coordinates.
 const enamel=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
 const gum=new T.MeshBasicMaterial({color:0x34151a,side:T.DoubleSide,toneMapped:false});
 const base=new V(...centre).sub(new V(...origin));

 scan.scale.setScalar(unit);scan.position.copy(base);skull.add(scan);
 const lower=scan.getObjectByName('mandible'),upper=scan.getObjectByName('upper'),lining=scan.getObjectByName('oral');
 for(const row of [upper,lower]){
   const g=row.geometry,p=g.attributes.position,n=g.attributes.normal;
   if(!g.attributes.color){
     const rgb=new Float32Array(p.count*3);
     for(let i=0;i<p.count;i++){
       const arch=1-smooth(.035,.167,Math.abs(p.getX(i)));
       const light=(.45+.55*Math.abs(n.getZ(i)))*(.19+.81*arch)*(.59+.41*smooth(-.053,-.004,p.getZ(i)));
       // Leave the crowns in soft shade at their roots and edges.
       const edgeShade=kid?(.73+.27*smooth(.002,.025,p.getY(i)))*(1-.48*smooth(.044,.112,p.getY(i))):1;
       rgb.set([.53*light*edgeShade,.468*light*edgeShade,.446*light*edgeShade],i*3);
     }
     g.setAttribute('color',new T.BufferAttribute(rgb,3));
   }
 }
 upper.material=enamel;lower.material=enamel.clone();lower.material.color.setScalar(.148);
 lining.material=gum;
 return ()=>{
   const v=Math.min(1,signal.value);
   scan.visible=kid&&v>.072;
   lower.position.y=-.037-.087*v;
   lower.position.z=-.013-.011*v;
   upper.position.y=kid?-.0075:-.007-.003*v;
   // Keep the original oral lining behind the dental arches. Compress
   // its depth so the cheek always occludes the jacket in oblique shots.
   lining.scale.set(kid?.78:1.04,.83,.083);
   lining.position.set(0,-.026,kid?-.066:-.037);
   // Occlusion from the upper lip limits light at very small openings.
   const shadow=.34+.56*smooth(.09,.63,v);
   const rounded=Math.max(0,signal.shape.value);
   const overhang=kid?1-.71*rounded-.09*(1-smooth(.09,.36,v)):1;
   enamel.color.setScalar(kid?(.17+.344*shadow+.165*signal.articulation.value.y)*overhang:(.135+.245*shadow)*(1.-.31*rounded));
 };
}
export async function direct(scene,cast,cam,sound,atlas){
 const dad=fatherRig(await glb('father'));
 const sniper=await nest(scene,cam,rig);
 const [body,head,jaw,left,right,browL,browR,corners]=dad.bones;
 const girl=childRig(await glb('daughter'));
 const [shoulder,neck,chin,hand,lidA,lidB,wrist,index,fingers,brows]=girl.bones;
 const animateGrip=handPerformance(girl.bones);
 const D=dad.root,G=girl.root;scene.add(D);
 const {R,spine,mask,play,escort,guard,walker,lina,rescueVisible,power,count,feet,signal}=await rescue(scene,rig,G);
 G.traverse(o=>{if(o.isSkinnedMesh){o.material.roughness=Math.min(1.3,1.2*o.material.roughness);o.material.side=T.DoubleSide}});
 const adultSpeech=speech(D,.042,.731,.03,.035,[.001,.082,.823,.032]);
 const kidSpeech=speech(G,.005,.686,.157,.039,[-.048,.052,.793,.121]);
 const teeth=await glb('dental');
 const daughterMouth=fitMouth(teeth,neck,[.013,.565,.005],[.0065,.686,.1665],true,kidSpeech);

 const bounce=new T.PointLight(0xffe4c8,0,3.8,1.7);bounce.position.set(-8.56,3.17,-25.2);scene.add(bounce);
 D.position.set(0,6.7,2);D.rotation.y=Math.PI;D.visible=false;
 const rim=new T.PointLight(0xffae66,0,2,1.6);rim.position.set(.5,7.57,2.07);scene.add(rim);
 const look=new V(),eye=new V(),point=new V();
 // Dolly in local actor space with the optical center independent of the actor's head turn.
 function shot(actor,a,b,target,fov,t){
   const ratio=cam.aspect;
   const safeWidth=actor===D?.84:actor===G||actor===walker?.72:actor===R?.91:1.2;
   const width=Math.min(actor===G?1.39:actor===D?1.87:2.38,Math.max(1,safeWidth/ratio));
   cam.fov=2*Math.atan(Math.tan(fov*Math.PI/360)*width)*180/Math.PI;
   cam.updateProjectionMatrix();
   look.set(...target);eye.set(...a).lerp(point.set(...b),t);
   if(actor){actor.updateMatrixWorld(true);actor.localToWorld(eye);actor.localToWorld(look)}
   cam.position.copy(eye);cam.lookAt(look);
 }
 const archive=stageTape({scene,atlas,cam,D,G,body,head,jaw,neck,hand,shoulder,wrist,adultSpeech,kidSpeech,shot,act,sniper,play,escort,guard,feet,signal,walker,lina,voiceCurve,daughterMouth});
 function reset(){
   archive.stop();
   D.visible=false;rim.intensity=0;
   for(const {actor} of cast.sentries)actor.userData.awake=1
 }
 function act(t,now,walking=t!=null){
   const clock=t;
   // The extra opening seconds stay on the same world and lens. Let the
   // performers settle behind the door before their first full stride.
   if(t<0)t=0;
   kidSpeech.grief.value=adultSpeech.grief.value=0;kidSpeech.blink.value=adultSpeech.blink.value=0;browL.rotation.z=browR.rotation.z=0;
   kidSpeech.shape.value=adultSpeech.shape.value=0;kidSpeech.coat.value=0;adultSpeech.tear.value=0;
   kidSpeech.gaze.value.set(0,0);adultSpeech.gaze.value.set(0,0);
   const u=t==null?16:t,breath=Math.sin(now*2.9);
   // Accelerate inside the shelter, joining the original walking pace
   // exactly at the first radio cue. Keep the original facial cue clock.
   const lead=clock<0 ? clock+clock*clock/9 : 0;
   play(u+lead,now,walking);
   shoulder.position.set(0,.23,-.03);
   const up=smooth(9.82,10.64,u),reach=up-smooth(13.86,14.75,u);
   const turn=smooth(11.46,12.22,u)-smooth(12.32,13.18,u);
   const talk=.5*voiceCurve(sound,'daughter',u-10)+.25*voiceCurve(sound,'daughter',u-10.03)+.25*voiceCurve(sound,'daughter',u-9.967);
   shoulder.rotation.set(.043-.052*up+.014*breath,-.06*turn,.013*breath);
   neck.rotation.set(.164-.167*up+.038*turn+.026*breath,.07-.273*turn+.044*breath,-.065+.076*up-.056*turn);
   const plead=beat(u,10.41,11.18,12.12),insist=beat(u,12.07,12.61,13.62);
   hand.position.z=.174;hand.position.x=-.28;hand.position.y=-.037+.086*reach+.004*breath+.027*plead+.02*insist;
   hand.rotation.z=-.098*reach-.09*plead+.057*turn;
   hand.rotation.x=-.038*reach+.046*turn;
   brows.position.y=.251+.009*plead+.006*insist;
   neck.rotation.x+=.043*plead+.048*turn-.018*insist;
   kidSpeech.grief.value=.42*plead+.54*insist;
   kidSpeech.gaze.value.set(.0021*turn,-.0013*plead+.001*insist);
   speakLina(kidSpeech,chin,'daughter',u-10,talk);
   const key=beat(u,9.91,10.42,11.39)+beat(u,11.94,12.45,13.68);
   wrist.rotation.set(-.17*reach+.112*turn,.15*turn-.126*plead,
     .185-.274*reach-.116*key+.142*turn);
   animateGrip('call',u,reach,0,key+.23*plead);
   const wink=Math.max(0,1-Math.abs(u-6.71)/.17,1-Math.abs(u-10.38)/.1,1-Math.abs(u-12.96)/.092);
   kidSpeech.blink.value=wink;
   lidA.position.y=lidB.position.y=.228-.006*wink;
   if(walking){
     lina.speak(u,kidSpeech.value,wink,plead,insist);
     bounce.position.set(-9.6,2.86,-23.18);
     bounce.intensity=3.2;
   }else{bounce.position.set(-8.56,3.17,-25.2);bounce.intensity=.86}
   daughterMouth();
   if(t==null)return;
   sniper.visible(false);
   const parent=(t>=7.91&&t<9.98)||(t>=12.89&&t<14.5);
   D.visible=parent;rim.intensity=parent?.78:0;
   body.rotation.x=.014*breath+.032*smooth(7.9,8.6,t);
   body.rotation.z=.018*Math.cos(t*1.7);
   const alert=smooth(4.14,4.95,t),focus=smooth(5.32,6.68,t);
   head.rotation.set(.19-.19*alert+.102*focus-.046*smooth(8.19,8.84,t),-.26+.33*alert-.145*focus+.11*smooth(8.18,9.17,t),.085-.11*alert);
   adultSpeech.value=.5*voiceCurve(sound,'father',t-8.2)+.25*voiceCurve(sound,'father',t-8.226)+.25*voiceCurve(sound,'father',t-8.167);jaw.rotation.x=.091*adultSpeech.value;
   // He stops mid-breath on "saved", swallows, then picks up a new eyeline.
   const shock=beat(t,13.02,13.45,14.18),release=smooth(13.17,13.84,t);
   const swallow=beat(t,13.51,13.89,14.39),resolve=smooth(13.88,14.47,t);
   head.rotation.y+=-.087*shock+.169*resolve;
   head.rotation.x+=-.081*shock+.091*swallow-.054*resolve;
   head.rotation.z+=.064*shock-.043*resolve;
   body.rotation.x-=.043*shock-.017*release;
   adultSpeech.value+=.42*shock+.15*swallow;
   adultSpeech.gaze.value.set(-.0014*shock+.00175*smooth(13.85,14.01,t),.0007*shock-.0014*swallow);
   browL.rotation.z=.105*shock+.087*release;browR.rotation.z=-.81*browL.rotation.z;
   jaw.rotation.x+=.071*shock+.017*swallow;
   browL.position.y=.186+.0065*shock+.003*release;
   browR.position.y=.186+.0045*shock+.002*release;
   corners.position.y=.075-.001*shock+.0014*release;adultSpeech.grief.value=.72*shock+.28*release;
   const blink=Math.max(0,1-Math.abs(t-4.38)/.093,1-Math.abs(t-9.58)/.081,beat(t,13.64,13.75,13.92));
   adultSpeech.blink.value=blink;
   left.position.y=right.position.y=.168-.0037*blink+.002*shock-.0008*release;
   for(let i=0;i<3;i++){
     const actor=cast.sentries[i].actor;
     const awake=smooth(14.51+i*.27,14.94+i*.27,t);
     actor.userData.awake=.24+.76*awake;
     
   }
   
   // One uninterrupted move from the warm interior across the actual sill.
   // Keep the lower fifth clear of boots for the two lines of radio captions.
   if(t<5.43){
     const p=smooth(-1.5,6.78,clock),portrait=cam.aspect<.9;
     const wide=1-smooth(-5.28,1.81,clock);
     const z=3.77+t*.957;
     const slide=-1.74+3.5*p+7.4*wide;
     const crane=1.27+.37*p+7.6*wide*wide;
     const depth=z+7.58+.45*p+23*wide;
     shot(escort,[slide,crane,depth],[0,0,0],[.084+.15*wide,1.36+1.21*wide,z+2.65*wide],(portrait?26:38)+8*wide,0);
   }
   else if(t<6.54)sniper.aim(now,.787+.084*smooth(5.1,6.8,t));
   else if(t<7.91){
     const p=smooth(6.1,8.37,t),portrait=cam.aspect<.91;
     const z=3.78+.946*Math.min(t,7.44);
     shot(escort,[2.93,1.32,17.72],[2.01,1.54,18.38],[.034,1.395,z],
        portrait?24:35,p);
   }
   else if(t<9.98)shot(D,[-.255,.775,.79],[-.13,.786,.714],[.043,.779,.017],34,smooth(7.53,10.35,t));
   else if(t<12.89){
     // Match the dialogue scan to the eyes and radio of the standing scan.
     walker.visible=false;escort.add(G);G.visible=true;G.scale.setScalar(.705);
     G.position.set(1.008,.835,11.279);G.rotation.set(.018,-.162,.001);
     neck.rotation.x-=.069;neck.rotation.y+=.069;
     shot(G,[.457,.822,1.583],[.187,.798,1.352],[-.054,.722,.087],31,smooth(9.35,13.83,t))
   }
   else if(t<14.5)shot(D,[-.091,.796,.626],[-.061,.808,.557],[.044,.785,.03],31,smooth(12.75,14.63,t));
   else sniper.aim(now,smooth(14.5,16,t));
 }
 // Acknowledgement after the last impact. End exactly at the result framing.
 function clear(t){
   const p=cam.aspect<.86;
   const f=smooth(0,2.45,t),nod=smooth(.24,.76,t)-smooth(.92,1.64,t);
   guard.head.rotation.x+=.194*nod;guard.head.rotation.y+=.321*nod;
   guard.chest.rotation.x+=.042*nod;lina.neck.rotation.y-=.34*nod;
   sniper.visible(false);
   cam.fov=p?69:42;cam.updateProjectionMatrix();
   eye.set(1.75,1.6,16.25).lerp(point.set(-.07,1.05,17.3),f);
   look.set(.132,1.56,10.93);
   escort.localToWorld(eye);escort.localToWorld(look);
   cam.position.copy(eye);cam.lookAt(look);
 }
 function title(t){
   act(null,t);sniper.visible(false);D.visible=false;rim.intensity=0;
   const narrow=cam.aspect<.92,pan=Math.sin(t*.23);
   mask.rotation.y+=.14+.1*Math.sin(t*.5);
   mask.rotation.x+=.09+.027*Math.cos(t*.5);
   const side=Math.min(2.55,cam.aspect*1.27);
   eye.set(-8.61+pan*.5,2.12+pan*.09,-21.99+.28*Math.cos(t*.23));
   look.set(narrow?-10.24:-9.79-side,narrow?1.25:2.32,-27);
   cam.fov=narrow?59:38;cam.updateProjectionMatrix();cam.position.copy(eye);cam.lookAt(look);
 }
 // A cut changes the lens and centre of interest. The performers keep
 // playing through the reverse angles. All poses are evaluated at exact time.
 function sequence(id,t,bank,cue){
   act(null,t);sniper.visible(false);
   const final=id==='farewell',names=id==='names',choice=id==='decision';
   const voiceTime=t-cue.at;
   const talk=(voiceCurve(bank,cue.id,voiceTime-.027)+2*voiceCurve(bank,cue.id,voiceTime)+voiceCurve(bank,cue.id,voiceTime+.032))*.25;
   const his=[11,15,17].includes(cue.id),hers=[3,4,10,12,14,16].includes(cue.id);
   const parent=choice&&t>=4.02&&t<7.45 || final&&(t>=6.72&&t<9.88||t>=12.18&&t<15.89);
   const blink=(...times)=>Math.max(...times.map(x=>beat(t,x-.082,x,x+.127)));
   const breathe=Math.sin(t*2.61),wave=Math.cos(t*1.35);
   D.visible=parent;rim.intensity=parent?.86:0;
   const pain=final?beat(t,11.21,12.51,14.83):beat(t,3.77,4.75,6.2);
   const answer=final?smooth(12.66,14.83,t):smooth(5.06,6.8,t);
   adultSpeech.grief.value=final?.36+.5*pain-.33*answer:.59*pain+.15;
   body.rotation.set(.024+.009*breathe+.041*pain,-.016*wave,.012*wave);
   head.rotation.set(.045+.13*pain-.074*answer+.014*wave,-.139+.251*answer-.037*breathe,-.046+.062*answer+.024*pain);
   const swallow=final?beat(t,6.71,7.09,7.42):beat(t,4.49,4.96,5.38);
   const collect=final?beat(t,12.46,12.8,13.44):0;
   head.rotation.x+=.044*swallow+(final?-.016*pain+.012*answer+.046*collect:0);
   head.rotation.y+=final?.055*collect-.039*beat(t,13.52,13.95,14.63):0;
   head.rotation.z+=final?.096*pain-.062*answer:0;
   const resp=final?blink(7.05,8.73,15.33)+.94*beat(t,15.11,15.36,15.99)+beat(t,12.34,12.59,13.04):blink(4.6,5.24,7.13);
   adultSpeech.blink.value=Math.min(1,resp);
   const acceptance=final?smooth(13.09,15.17,t):0;
   adultSpeech.gaze.value.set(.0015*answer-.0012*pain-.0019*acceptance,-.00145*pain+.0005*smooth(12.82,12.97,t)-.0014*acceptance);
   if(final){
     adultSpeech.tear.value=smooth(12.24,15.89,t);
     head.rotation.x+=.194*acceptance-.052*beat(t,13.49,13.78,14.25);
     head.rotation.z+=.119*acceptance;
     head.rotation.y+=.244*smooth(14.27,15.94,t);
     adultSpeech.blink.value=Math.min(1,adultSpeech.blink.value+.19*acceptance);
   }
   browL.rotation.z=.038+.092*pain-.036*answer;browR.rotation.z=-.82*browL.rotation.z;
   left.position.y=right.position.y=.168-.0037*resp-.0005*pain+.0008*answer;
   browL.position.y=.186+.005*pain+.0025*swallow+.003*answer;
   browR.position.y=.186+.0037*pain+.002*answer;
   corners.position.y=.075-.0009*pain+(final?.0031:.0009)*answer+.00091*acceptance*Math.sin(19*t);
   adultSpeech.value=his?.88*talk:.24*swallow+.19*collect;
   if(final&&cue.id===17){
     // The sibilants in "let's" and "sure" are loud with very little jaw travel.
     const hiss=inside(t,13.38,13.45,.065)+inside(t,13.66,13.8,.066)+inside(t,15,15.16,.078);
     const press=beat(t,13.415,13.47,13.53)+beat(t,14.17,14.23,14.29)+beat(t,14.33,14.39,14.45);
     const vowel=beat(t,13.01,13.08,13.21)+beat(t,13.18,13.29,13.37)+beat(t,13.47,13.54,13.63)
       +beat(t,13.8,13.88,14.03)+beat(t,14.06,14.13,14.21)+beat(t,14.23,14.3,14.39)
       +beat(t,14.39,14.47,14.59)+beat(t,14.57,14.63,14.75)+beat(t,14.77,14.86,14.99);
     adultSpeech.value=(.54*talk+.42*vowel)*(1.-.55*hiss)*(1.-press);
     adultSpeech.shape.value=.72*beat(t,13.52,13.81,14.08)+.49*beat(t,14.24,14.33,14.43)-.29*vowel;
   }
   jaw.rotation.x=.063*adultSpeech.value+.011*pain+.008*acceptance;
   const lift=names?1-smooth(9.82,11.35,t):choice?1-smooth(3.85,5.21,t)+smooth(8.93,9.76,t):
     smooth(3.33,4.47,t)-smooth(5.7,6.85,t)+smooth(9.88,10.56,t)-smooth(11.73,13.05,t);
   const press=names?beat(t,0,.46,1.62)+beat(t,5.47,6.32,7.3):choice?beat(t,1.73,2.58,3.9)+beat(t,9.01,9.72,10.46):beat(t,3.91,4.36,5.31)+beat(t,10.1,10.56,11.43);
   const lookUp=names?beat(t,6.16,7.4,9.67):choice?smooth(2.75,4.71,t)-smooth(8.5,10.11,t):
      smooth(.1,1.6,t)-smooth(4.72,5.84,t)+smooth(13.7,16,t);
   const lower=names?smooth(2.11,3.67,t)-smooth(5.51,6.66,t):choice?beat(t,10.4,11.65,12.98):
      smooth(5.12,6.36,t)-smooth(10.94,12.14,t)+.24*beat(t,11.1,12.5,14.56);
   kidSpeech.grief.value=final?smooth(2.38,5.14,t)*(.78+.11*lower):choice?.54:0;
   const wince=final?beat(t,4.85,5.65,6.92)+beat(t,10.82,11.63,13.5):beat(t,1.52,2.19,3.6);
   const flinch=names?blink(1.84,3.09,7.89,10.22):choice?blink(1.44,3.42,9.77,11.42):
     blink(3.89,5.52,10.31,11.55,15.97)+.16*beat(t,11.54,11.86,12.42);
   shoulder.rotation.set(.017+.045*lower+.011*breathe,-.076*lookUp-.055*lower,.009*wave-.018*wince);
   neck.rotation.set(.017+.349*lower-.15*lookUp+.022*breathe+.071*wince,.032-.49*lookUp-.27*lower+.035*wave,-.034+.085*lookUp-.046*lower);
   const mine=final?beat(t,10.36,10.87,11.64):0;
   const falter=final?beat(t,11.09,11.47,12.01):0;
   // She leans out from the chest plate as she turns up to Six.
   const lean=final?smooth(3.19,4.16,t)-smooth(4.87,5.81,t):0;
   shoulder.position.x=.028*lean;
   shoulder.position.z=-.03+.041*lean;
   neck.rotation.x+=-.119*mine+.055*falter;
   neck.rotation.y+=.16*mine-.066*falter;
   neck.rotation.z+=.045*mine-.024*falter;
   kidSpeech.blink.value=Math.min(1,flinch);
   kidSpeech.gaze.value.set(.002*mine-.0011*lookUp,-.0021*lower+.002*mine-.0012*falter);
   lidA.position.y=lidB.position.y=.228-.006*flinch-.001*lower+.0018*mine;
   brows.position.y=.251+.004*wince+.003*lookUp+.006*mine;
   const soften=final?smooth(5.24,6.44,t)-smooth(9.96,10.62,t)+smooth(11.15,12.43,t):0;
   hand.position.y=-.043+.101*lift+.02*press+.003*breathe-.037*soften-.033*lower;
   hand.position.x=-.28-.007*lift-.019*soften-.038*lower;
   hand.position.z=.179+.09*soften+.035*lower;
   hand.rotation.set(-.048*lift+.069*lower,0,-.073*lift-.055*press+.023*wave+.138*soften+.176*lower);
   wrist.rotation.set(.12-.279*lift+.022*wave+.262*soften,.192*lower-.147*press,.21-.307*lift-.058*press+.098*soften);
   // A last reply to the three knocks in the opening. Guide the
   // transmitter toward the stamped number, let the wrist recoil on
   // each contact and hold still long enough to wait for a response.
   const reply=final?smooth(15.11,16.21,t)-smooth(17.46,18.67,t):0;
   let tap=0;
   if(reply>0){
     for(const when of [16.31,16.66,17.01])tap+=beat(t,when-.125,when,when+.192);
     hand.position.x-=.136*reply+.009*tap;
     hand.position.y+=.137*reply+.011*tap;
     hand.position.z+=.17*reply-.035*tap;
     hand.rotation.x-=.132*reply+.026*tap;
     hand.rotation.z+=.128*reply+.031*tap;
     wrist.rotation.x-=.223*reply+.19*tap;
     wrist.rotation.y+=.172*reply;
     const readNumber=smooth(15.16,15.99,t)-smooth(16.98,17.87,t);
     neck.rotation.x+=.513*readNumber+.026*tap;
     neck.rotation.y-=.178*readNumber;
     neck.rotation.z-=.082*readNumber;
     kidSpeech.gaze.value.y-=.003*readNumber;
   }
   animateGrip(id,t,lift,wince,press+tap*.8+reply*.24);
   speakLina(kidSpeech,chin,hers?cue.id:null,voiceTime,talk);
   daughterMouth();
   if(names&&t>3.17&&t<5.65)count.value=1.12-(t-3.17)*.49;
   const bow=final?smooth(3.06,4.83,t):names?beat(t,2.12,4.33,7.89):smooth(7.94,9.44,t);
   const shake=choice?beat(t,7.38,7.86,8.49)-.88*beat(t,7.86,8.49,9.27):0;
   const off=final?smooth(2.32,3.62,t):0;
   power.value=(1-off)*(1-(final?.87*beat(t,2,2.23,2.45):0));
   if(choice){
     const signal=smooth(7.77,8.03,t)-smooth(9.76,10.17,t);
     power.value=1-.967*signal;
     for(const at of [8.22,8.83,9.44])power.value+=3.8*beat(t,at-.11,at,at+.203);
   }
   mask.rotation.set(.058+.039*lookUp+.019*wave*(1-off)+(final?.31:.123)*bow,.226-.086*bow+.33*shake+.045*wave*(1-off),-.038*bow);
   spine.rotation.set(.016+(final?.048:.02)*bow,.078+.007*wave*(1-off),-.009*bow);
   function dolly(actor,a,b,target,fov,start,end,z,blur=.86){
     shot(actor,a,b,target,fov,smooth(start-.5,end+.47,t));return [z,blur]
   }
   const arm=(a,b)=>dolly(R,[-.241,.613,.536],[-.203,.592,.503],[-.166,.577,.177],19.16,a,b,1.39,.78);
   const both=(a,b)=>dolly(R,[.391,.892,.841],[.128,.838,.742],[.075,.848,.097],28,a,b,3.1,.84);
   if(names){
     if(t<3.1){
       const p=smooth(-.62,3.77,t);
       return dolly(G,[.858,.824,2.57],[.191,.813,1.412],[-.189+.143*p,.741-.01*p,.082],32,0,3.1,2.91-1.34*p,.73);
     }
     if(t<6.77)return arm(3.1,6.77);
     if(t<9.55)return both(6.77,9.55);
     return dolly(R,[-.713,.664,1.358],[-.821,.566,1.77],[.064,.658,.066],33,9.55,11.5,5.31,.62)
   }
   if(choice){
     if(t<4.02)return dolly(G,[-.381,.8,1.272],[.013,.778,1.018],[-.045,.732,.083],33,0,4.02,1.59);
     if(parent)return dolly(D,[-.341,.782,.793],[-.091,.796,.623],[.045,.774,.037],31,4.02,7.45,.97);
     if(t<10.06)return dolly(R,[.175,.886,.719],[.115,.88,.573],[.028,.894,.077],26,7.45,9.75,2.33);
     return dolly(G,[.229,.847,1.293],[.439,.801,1.544],[-.069,.72,.112],32,9.75,13,1.75)
   }
   if(t<4.24)return both(0,4.24);
   if(t<6.72){
     // Follow Lina finishing her sentence into her loss of grip. The focus
     // and the camera travel together, from her eyes to both silhouettes.
     // A portrait screen keeps both the speaker and the transmitter in
     // frame, widening with the dolly as she lowers her hand.
     const p=smooth(4.57,6.96,t),width=Math.min(1.12+.58*smooth(5.4,6.62,t),Math.max(1,.82/cam.aspect));
     const anchor=new V(-.241,.831,1.253);
     eye.copy(G.localToWorld(anchor)).lerp(R.localToWorld(new V(-.156,.778,.833)),p);
     eye.y+=.058*Math.sin(Math.PI*p);
     look.copy(G.localToWorld(new V(-.038,.732,.099))).lerp(R.localToWorld(new V(.07,.794,.086)),p);
     const portrait=1-smooth(.49,.79,cam.aspect);
     look.y+=portrait*smooth(4.65,5.69,t)*(.194-.138*p);
     cam.fov=2*Math.atan(Math.tan((31-2*p)*Math.PI/360)*width)*180/Math.PI;
     cam.updateProjectionMatrix();cam.position.copy(eye);cam.lookAt(look);
     return [eye.distanceTo(look)*1.09,.86-.17*p]
   }
   if(t<8.53)return dolly(D,[.296,.81,.706],[.222,.79,.683],[.053,.78,.016],33,6.72,8.53,.93);
   if(t<9.88){D.visible=false;rim.intensity=0;return arm(8.53,9.88)}
   if(t<12.18)return dolly(G,[.297,.796,1.089],[.216,.802,1.031],[-.025,.742,.107],32,9.88,12.18,1.31);
   if(t<15.89)return dolly(D,[-.133,.798,.619],[-.037,.78,.534],[.036+(cam.aspect<.77?.036*acceptance:0),.784,.007],31,12.18,15.89,.9);
   if(t<17.62)return dolly(R,[-.302,.746,.611],[-.112,.759,.51],[cam.aspect<.77?.052:.014,.776,.105],cam.aspect<.77?26.5:22.85,15.89,17.62,1.97,.85);
   const pull=smooth(17.02,21.53,t);
   return dolly(R,[-.48,.78,1.26],[-1.19,.432,2.39],[.058,.716-.276*pull,.053],36,17.62,21,7.98,.47)
 }
 return {act,reset,clear,title,tape:archive.tape,sequence,rescueVisible,...sniper};
}
