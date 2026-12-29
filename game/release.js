import * as T from 'three';
import {pedestrian} from './travel.js';
import {glb} from './cast.js';
import {exitFloor} from './gait.js';

// The final camera returns to the exact threshold used in the cold open.
// Keep it under the yard layer so that it cannot appear over street scenes.
const {smoothstep:S,lerp}=T.MathUtils,V=T.Vector3;
export const afterTime=8.7;
export async function makeRelease(root){
 const [adult,small]=await Promise.all([glb('operative'),glb('civilian')]);
 const exit=new T.Group();exit.visible=false;exit.name='Shelter / release';
 exit.position.set(-19.6,0,-32.9);exit.rotation.y=Math.PI/2-.77;root.add(exit);
 const c=document.createElement('canvas');c.width=c.height=64;
 const ctx=c.getContext('2d'),grad=ctx.createRadialGradient(32,32,0,32,32,32);
 grad.addColorStop(0,'#000');grad.addColorStop(.3,'#000b');grad.addColorStop(1,'#0000');
 ctx.fillStyle=grad;ctx.fillRect(0,0,64,64);
 const tex=new T.CanvasTexture(c);
 const floor=new T.PlaneGeometry(1.3,1.1),material=new T.MeshBasicMaterial({map:tex,transparent:true,opacity:.81,depthWrite:false});
 const beam=new T.PointLight(0xffd08d,21,10,1.75);beam.position.set(-.28,3.2,6.2);exit.add(beam);
 const fill=new T.PointLight(0xc2e5ff,11,10,1.93);fill.position.set(1.15,3.32,12.04);exit.add(fill);
 const crowd=[
  // launch, lateral offset, pace, height, coat
  [0,-.66,1.38,1.78,[1.82,.88,.62]],
  [2.01,.16,1.34,1.09,[1,1,1]],
  [.36,.95,1.49,1.9,[.31,.66,1.15]],
  [2.97,-.59,1.69,1.63,[1.9,.45,.31]],
  [4.98,.64,1.42,1.82,[.5,1.29,1.22]]
 ].map(([delay,x,speed,h,tint],i)=>{
   const kid=h<1.4,model=pedestrian((kid?small:adult).clone(),kid);
   model.scale.setScalar(h);
   const mesh=model.children.find(o=>o.isSkinnedMesh);
   const g=mesh.geometry,xyz=g.attributes.position,col=new T.Float32BufferAttribute(new Float32Array(xyz.count*3),3);
   for(let j=0;j<xyz.count;j++){
     const y=xyz.getY(j),weight=S(y,kid?.34:.46,kid?.44:.52)*(1-S(y,kid?.69:.81,kid?.76:.86));
     const z=xyz.getZ(j),hair=kid?0:S(y+(z<-.018?.063:0),.943,.973);
     const build=[.97,1,1.115,.89,.99][i];
     if(!kid){
       const mid=S(y,.42,.5)*(1-S(y,.78,.84));
       xyz.setX(j,xyz.getX(j)*lerp(1,build,mid));
       if(i===3&&z<.015)xyz.setY(j,y-hair*S(-z,.011,.055)*.064);
     }
     for(let k=0;k<3;k++)col.array[j*3+k]=lerp(lerp(1,tint[k],weight),
       i===2?[5.4,6,6.5][k]:i===3?[2.33,.68,.24][k]:.58,hair);
   }
   g.setAttribute('color',col);mesh.material=mesh.material.clone();mesh.material.vertexColors=true;
   if(kid){
     // Recolour only the yellow waterproofing on this instance. Lina's
     // own texture, the child's skin and the shelter lights stay unchanged.
     mesh.material.onBeforeCompile=shader=>{
       shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
         #include <map_fragment>
         vec3 cloth = diffuseColor.rgb;
         float gold = smoothstep(.26,.49,cloth.g / max(.005,cloth.r))
                    * (1.-smoothstep(.32,.6,cloth.b / max(.005,cloth.g)));
         diffuseColor.rgb = mix(cloth,vec3(.046,.54,1.08)*cloth.r,gold);
       `);
     };
     mesh.material.customProgramCacheKey=()=>'shelter-blue-coat';
   }
   const shadow=new T.Mesh(floor,material);shadow.rotation.x=-Math.PI/2;
   exit.add(model,shadow);
   return {model,shadow,delay,x,speed,kid,bones:mesh.skeleton.bones}
 });
 const eye=new V(),at=new V();
 function frame(t,dt,cam){
   exit.visible=true;
   const arc=S(t,-.5,afterTime+.45),narrow=1-S(cam.aspect,.58,1.4);
   for(const [i,{model,shadow,delay,x,speed,kid,bones}] of crowd.entries()){
     const clock=t-delay;
     const z=5.54+clock*speed;
     const lateral=(i===0?-1:i===1?.46:i%2?-.69:1.18),f=S(z,8.5,16);
     model.visible=shadow.visible=z>3.62;
     if(!model.visible)continue;
     const y=exitFloor(z);
     model.position.set(x+f*lateral,y+.018,z);
     shadow.position.set(model.position.x,y+.029,z);
     model.rotation.y=Math.atan2(lateral*6*f*(1-f),7.5);
     model.animate(dt,t+delay,speed,false,0);
     if(kid){
       // Let the child carry the handset down by the seam of their coat.
       bones[6].rotation.x=.67+.053*Math.sin(clock*5.3);
       bones[7].rotation.x=.56;
       bones[6].rotation.y=-.22;
       bones[6].rotation.z=-.086;
       bones[2].rotation.y-=.62;
     }
     // The first parent checks the child emerging alongside, then turns
     // back and beckons to the people waiting inside.
     const check=S(clock,.38,1.44)*(1-S(clock,2,2.98));
     if(i<2){
       bones[2].rotation.y+=check*(kid?-.77:.82);
       bones[2].rotation.x+=check*(kid?-.25:.21);
       bones[1].rotation.y+=check*(kid?-.15:.21);
     }
     if(i===2){
       const wave=S(clock,1.84,2.54)*(1-S(clock,3.47,4.33));
       bones[2].rotation.y-=wave*.76;
       bones[1].rotation.y-=wave*.34;
       bones[6].rotation.z-=wave*(2.16+.15*Math.sin(clock*7))
     }
   }
   // A low tracking shot widening into the established shelter silhouette.
   eye.set(lerp(1.54,-3.4,arc),lerp(1.26,4.93,arc),11.3+arc*11.94+narrow*(1.4+arc*2.4));
   at.set(.04+.31*arc,1.32+arc*.6,5.92+arc*6.85);
   exit.localToWorld(eye);exit.localToWorld(at);
   cam.fov=33+arc*12+narrow*20;cam.updateProjectionMatrix();
   cam.position.copy(eye);cam.lookAt(at);cam.updateMatrixWorld();
 }
 return {frame,hide(){exit.visible=false}}
}
