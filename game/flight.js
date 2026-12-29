import * as T from 'three';
import {commandTarget,commandRadii} from './uplink.js';

const clamp=T.MathUtils.clamp;
export const cores=[new T.Vector3(0,3.29,-13.3),new T.Vector3(5,3.29,-30.3),new T.Vector3(0,3.29,-49.3)];
const forward=new T.Vector3(0,0,-1);
export class Flight{
 constructor(scene,projectile){
   this.pos=new T.Vector3();this.vel=new T.Vector2();this.dir=new T.Vector3();this.muzzle=new T.Vector3();
   this.command=false;this.line=new T.Vector2();this.crossing=new T.Vector3();
   this.echo=new T.Line(new T.BufferGeometry(),new T.LineDashedMaterial({color:0xffc279,opacity:.58,transparent:true,dashSize:.22,gapSize:.19,depthWrite:false}));
   this.echo.visible=false;
   this.model=new T.Group();
   this.shell=new T.Group();this.shell.add(projectile);
   const b=new T.Box3().setFromObject(projectile,true);
   projectile.position.sub(b.getCenter(new T.Vector3()));
   this.shell.rotation.x=-Math.PI/2;
   // Compress the back of the imported Tripo scan in its normalized frame.
   // Preserve authored UVs and the copper nose while removing the long rim.
   this.shell.scale.set(.291,.246,.291);
   projectile.updateMatrixWorld(true);
   projectile.traverse(o=>{
     if(!o.isMesh)return;
     const g=o.geometry=o.geometry.clone(),a=g.attributes.position;
     const v=new T.Vector3(),inverse=o.matrixWorld.clone().invert(),pos=new Float32Array(3*a.count);
     for(let i=0;i<a.count;i++){
       v.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);
       const u=v.y+.5;
       v.y=(u<.58?Math.max(0,u-.049)*.45:.239+(u-.58))-.329;
       if(u<.058){v.x*=.92;v.z*=.92}
       v.applyMatrix4(inverse).toArray(pos,i*3);
     }
     g.setAttribute('position',new T.BufferAttribute(pos,3));g.computeBoundingSphere();
     const m=o.material=o.material.clone();
     m.metalness=.86;m.roughness=.39;m.roughnessMap=null;
     m.color.setRGB(1.85,1.45,1.14);m.envMapIntensity=2.2;
     m.emissive.setRGB(.053,.011,.002);
     if(m.normalMap)m.normalScale.set(.35,.35);
   });
   this.model.add(this.shell);
   // The wake is a single tapered, camera-facing vapour streak.
   const strip=new T.PlaneGeometry(1,1),material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 tex;
    void main(){tex=uv;
      vec4 start=modelViewMatrix*vec4(0.,0.,.077,1.);
      vec4 stop=modelViewMatrix*vec4(0.,0.,.48,1.);
      vec4 p=mix(start,stop,uv.x);
      vec2 d=stop.xy*(-start.z)-start.xy*(-stop.z);
      vec2 normal2=vec2(-d.y,d.x)/max(.0001,length(d));
      p.xy+=normal2*(.041+.03*uv.x)*(uv.y*2.-1.);
      gl_Position=projectionMatrix*p;
    }`,
    fragmentShader:`varying vec2 tex;
    void main(){
      float w=abs(tex.y-.5);
      float a=(.23*exp(-w*w*28.)+.27*exp(-w*w*180.))*pow(1.-tex.x,2.);
      gl_FragColor=vec4(1.,.64,.29,a);
    }`
   });
   const wake=new T.Mesh(strip,material);wake.frustumCulled=false;this.model.add(wake);
   scene.add(this.model,this.echo);this.reset(true);
 }
 reset(clear=false){
    if(clear)this.echo.visible=false;
    this.model.visible=false;this.pos.set(0,6.9,2);this.vel.set(0,0);this.dir.copy(forward);
    this.hits=0;this.focus=2.6;this.path=[];this.tick=0;this.end='';this.elapsed=0;this.age=0;this.punch=0;
 }
 fire(muzzle){
   this.muzzle.copy(muzzle);this.pos.copy(muzzle);this.path=[muzzle.clone()];
   if(this.command){
     // The final round starts on a neutral trajectory down the avenue.
     // Keep this vector independent of the moving aperture.
     const travel=this.muzzle.z-cores[0].z;
     this.line.set(-muzzle.x/travel,(4.15-muzzle.y)/travel);
     this.dir.set(this.line.x,this.line.y,-1).normalize();
   }else this.dir.subVectors(cores[0],this.pos).normalize();
   this.model.visible=true;this.pose();
 }
 aimOffset(target,out=new T.Vector2()){
   const travel=this.command&&!this.hits?Math.max(0,this.pos.z-target.z):0;
   return out.set(target.x-this.pos.x-travel*this.line.x,target.y-this.pos.y-travel*this.line.y,0);
 }
 remember(){
    this.echo.geometry.dispose();this.echo.geometry=new T.BufferGeometry().setFromPoints([...this.path,this.pos.clone()]);this.echo.computeLineDistances();this.echo.visible=true;
 }
 pose(){
   this.model.position.copy(this.pos);this.model.quaternion.setFromUnitVectors(forward,this.dir);
   this.shell.rotation.y=this.age*13;
   this.model.scale.setScalar(.255+.415*T.MathUtils.smoothstep(this.age,.1,.46)+1.24*T.MathUtils.smoothstep(this.age,.54,1.68));
 }
 advance(dt,keys,slow){
   if(this.end)return;
   this.elapsed+=dt;
   const focus=slow&&this.focus>0;
   if(focus){this.focus=Math.max(0,this.focus-dt);dt*=.32}
   this.punch=Math.max(0,this.punch-dt);
   if(this.punch>0)dt*=.58;
   this.age+=dt;
   const p=this.pos,v=this.vel,k=this.hits,c=cores[k],prev=p.z,oldX=p.x,oldY=p.y;
   // Only the early chapters start aimed at the first core.
   const dx=+keys.has('KeyD')-+keys.has('KeyA'),dy=+keys.has('KeyW')-+keys.has('KeyS');
   const speed=.32+.41*T.MathUtils.smoothstep(this.age,.075,.26)+5.34*T.MathUtils.smoothstep(this.age,.32,1.22);
   const trim=T.MathUtils.smoothstep(this.age,.56,1.18);
   v.x=T.MathUtils.damp(v.x,dx*3.55*trim,dx?9:13,dt);
   v.y=T.MathUtils.damp(v.y,dy*2.8*trim,dy?9:13,dt);
   const travel=Math.max(.1,this.muzzle.z-cores[0].z);
   const vx=v.x+(k?0:speed*(this.command?this.line.x:(cores[0].x-this.muzzle.x)/travel));
   const vy=v.y+(k?0:speed*(this.command?this.line.y:(cores[0].y-this.muzzle.y)/travel));
   p.set(clamp(p.x+vx*dt,-7.7,8.1),clamp(p.y+vy*dt,.1,8.4),p.z-speed*dt);
   this.dir.set(vx,vy,-speed).normalize();
   // Sweep the whole step through the physical planes. The rendered
   // endpoint may already be beyond a target on a slow frame.
   if(!this.command&&prev>-22.8&&p.z<=-22.8){
     const f=(prev+22.8)/(prev-p.z);
     if(oldX+(p.x-oldX)*f<.23&&oldY+(p.y-oldY)*f<2.19)this.end='barrier';
   }
   if(p.y<=.12)this.end='ground';
   if(!this.end&&p.z<=c.z){
     const f=clamp((prev-c.z)/Math.max(1e-8,prev-p.z),0,1);
     // Sample both the round and the moving shield at the crossing time.
     const goal=this.command?commandTarget(k,this.age-(1-f)*dt,this.crossing):c;
     const radius=this.command?commandRadii[k]:1.02;
     const dxHit=oldX+(p.x-oldX)*f-goal.x,dyHit=oldY+(p.y-oldY)*f-goal.y;
     if(Math.hypot(dxHit,dyHit)>radius){this.miss={dx:dxHit,dy:dyHit};this.end='miss'}
     else{
       this.hits++;this.punch=.18;
       if(this.hits===3)this.end='clear';
       v.multiplyScalar(.18);
     }
   }
   this.pose();
   this.tick+=dt;if(this.tick>.045){this.path.push(p.clone());this.tick=0}
 }
}
