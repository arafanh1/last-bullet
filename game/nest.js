import * as T from 'three';
import {glb,scaled} from './cast.js';
import {cores} from './flight.js';
const V=T.Vector3,sm=T.MathUtils.smoothstep;
export async function nest(scene,cam,rig){
 const roof=scaled(await glb('shelter'),10,Math.PI/2,3.09,1.718,3.99);
 // The vent bank is offset from the stance. The deck sits at 5.40 m,
 // leaving the shooter and every weapon/camera transform unchanged.
 roof.scale.y=6;
 roof.traverse(m=>{
   if(!m.isMesh)return;
   m.material=m.material.clone();m.material.color.setScalar(.36);
   m.material.onBeforeCompile=s=>{
     s.vertexShader='varying vec3 deck;\n'+s.vertexShader.replace('#include <project_vertex>',
       '#include <project_vertex>\ndeck=(modelMatrix*vec4(transformed,1.)).xyz;');
     s.fragmentShader='varying vec3 deck;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
       vec2 a=(deck.xz-vec2(-.215,2.804))*vec2(8.,4.5);
       vec2 b=(deck.xz-vec2(.003,3.369))*vec2(6.,7.);
       float contact=exp(-dot(a,a))+exp(-dot(b,b));
       vec2 body=(deck.xz-vec2(-.11,3.1))*vec2(2.4,1.8);
       float ao=.38*exp(-dot(body,body))+.78*contact;
       outgoingLight*=1.-min(.94,ao)*(1.-smoothstep(.03,.18,abs(deck.y-5.4)));
       #include <opaque_fragment>
     `);
   };
 });
 scene.add(roof);
 const man=rig(await glb('marksman'),0,[
  ['hips',0,0,.29],['torso',0,0,.29],['legL',.07,-.029,.29],['legR',-.07,-.029,.29],
  ['kneeL',.07,-.24,.21,2],['kneeR',-.07,-.24,.38,3],['footL',.07,-.426,.16,4],['footR',-.07,-.426,.404,5]
 ],(x,y,z)=>[[1,sm(y,-.042,.123)],[z<.27?6:7,1-sm(y,-.45,-.39)],[z<.27?4:5,1-sm(y,-.27,-.21)],[z<.27?2:3,1-sm(y,-.081,-.035)]]);
 const M=man.root,B=man.bones[1],tip=new V(.0464,.3452,-.4588),muzzle=new V(),end=new V(),look=new V();
 M.scale.setScalar(1.91);M.position.set(-.09,6.35,2.62);scene.add(M);
 const rim=new T.PointLight(0xffaf68,0,3,1.7);rim.position.set(-.72,7.45,3.91);scene.add(rim);
 function visible(on){M.visible=roof.visible=on;rim.intensity=on?1.3:0}
 let pitch=0,yaw=0;
 function aim(t,f=1){
   visible(true);
   pitch=-Math.atan2(3.7,1.75-cores[0].z);
   yaw=-Math.atan2(cores[0].x,1.75-cores[0].z);
   B.rotation.set(pitch-(t>=14.45?.276:.087)*(1-f),yaw-.085*(1-f),0,'YXZ');B.position.set(0,0,0);
   B.localToWorld(muzzle.copy(tip).sub(new V(0,0,.29)));
   const phone=cam.aspect<.85;
   end.set(phone?.52:.89,phone?7.51:7.35,phone?5.15:4.68);
   // Hold radius while circling the shoulder. A straight line accelerates
   // angular velocity just as the stock fills the lens.
   const startAngle=Math.atan2(2.55,1.28-2.68);
   const angle=T.MathUtils.lerp(startAngle,Math.atan2(end.x,end.z-2.68),f);
   const radius=T.MathUtils.lerp(Math.hypot(2.55,1.4),Math.hypot(end.x,end.z-2.68),f);
   cam.position.set(Math.sin(angle)*radius,6.89+(end.y-6.89)*f+.121*Math.sin(f*Math.PI),2.68+Math.cos(angle)*radius);
   look.set(0,6.67,2.7).lerp(new V(phone?.08:.37,phone?5.71:6.05,-.37),f);
   cam.fov=(phone?67:42)+6*(1-f);cam.updateProjectionMatrix();cam.lookAt(look)
 }
 function recoil(t){
   const k=sm(t,.046,.31)*(1-sm(t,.31,.73));
   B.rotation.x=pitch+.041*k;B.position.z=.05*k;
   if(t>=1.28)visible(false)
 }
 return {aim,recoil,visible,muzzle}
}

