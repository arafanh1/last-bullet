// The Tripo airport SUV is a single continuous scan. Split its actual panels
// on the factory seams, interpolating UVs and normals along each cut. Keep
// the wheels and the shared source asset completely untouched.
import * as T from 'three';
import {glb} from './cast.js';
import {pedestrian} from './travel.js';

const {sin,cos,atan2,hypot,abs,PI,min,max}=Math;
const {clamp,lerp,smoothstep:S}=T.MathUtils, V=T.Vector3;
const duration=8.8;
const local=(x,z)=>new V(x,0,z);
const delta=(a,b)=>atan2(sin(b-a),cos(b-a));
const face=(a,b)=>atan2(b.x-a.x,b.z-a.z);
function cutDoors(travel){
 if(!travel)return null;
 let car;
 travel.traverse(m=>{if(m.isMesh&&m.geometry.index?.count>40000&&m.geometry.attributes.uv)car=m});
 if(!car)return null;
 // Dimensions of the full-length rendered car. Work in metres for all cuts.
 const g=car.geometry,scale=4.76154583,y0=.9614492;
 const pos=g.attributes.position,uv=g.attributes.uv,normal=g.attributes.normal;
 const xyz=[],tex=[],norm=[],frame=[],bins=[[],[],[],[]];
 for(let i=0;i<pos.count;i++){
   xyz.push(pos.getX(i),pos.getY(i),pos.getZ(i));tex.push(uv.getX(i),uv.getY(i));norm.push(normal.getX(i),normal.getY(i),normal.getZ(i))
 }
 function point(a,b,t){
   const k=xyz.length/3;
   for(const list of [xyz,norm,tex]){
     const d=list===tex?2:3;
     for(let i=0;i<d;i++)list.push(lerp(list[a*d+i],list[b*d+i],t))
   }
   return k
 }
 function emit(p,bin){
   for(let i=2;i<p.length;i++)bin.push(p[0],p[i-1],p[i])
 }
 function peel(p,planes,bin,rest){
   for(const [x,y,z,d] of planes){
     let a=p.at(-1),da=xyz[3*a]*x+xyz[3*a+1]*y+xyz[3*a+2]*z+d;
     const inside=[],outside=[];
     for(const b of p){
       const db=xyz[3*b]*x+xyz[3*b+1]*y+xyz[3*b+2]*z+d;
       if((db>=0)!==(da>=0)){
         const j=point(a,b,da/(da-db));inside.push(j);outside.push(j)
       }
       (db>=0?inside:outside).push(b);
       a=b;da=db
     }
     if(outside.length>=3)rest(outside);
     if(inside.length<3)return;
     p=inside
   }
   emit(p,bin)
 }
 const front=[[0,0,-1,.20],[0,0,1,.83],[0,-1,1,1.98]];
 const rear=[[0,0,1,-.20],[0,0,-1,1.149],[0,.71,-1,.355]];
 const specs=[-1,1].map(side=>[front,rear].map(planes=>[
   [side,0,0,-.662],[0,1,0,-.49],[0,-1,0,1.773],...planes
 ].map(([x,y,z,d])=>[x*scale,y*scale,z*scale,d+y0*y])));
 const body=p=>emit(p,frame);
 for(let i=0;i<g.index.count;i+=3){
   const p=[g.index.getX(i),g.index.getX(i+1),g.index.getX(i+2)];
   const x=pos.getX(p[0]),y=pos.getY(p[0]),z=pos.getZ(p[0]),s=+(x>0);
   if(abs(x)<.08||y<-.16||z<-.27||z>.33){body(p);continue}
   peel(p,specs[s][0],bins[2*s],rest=>peel(rest,specs[s][1],bins[2*s+1],body))
 }
 const attributes={
   position:new T.Float32BufferAttribute(xyz,3),normal:new T.Float32BufferAttribute(norm,3),uv:new T.Float32BufferAttribute(tex,2)
 };
 function section(indices){
   const mesh=new T.BufferGeometry();
   for(const k in attributes)mesh.setAttribute(k,attributes[k]);
   mesh.setIndex(indices);return mesh
 }
 const doors=bins.map((bin,i)=>{
   const s=i<2?-1:1,h=new T.Group();
   h.position.set(s*.90,0,i%2?.20:-.83).divideScalar(scale);
   const panel=new T.Mesh(section(bin),car.material);
   panel.position.copy(h.position).negate();h.add(panel);car.add(h);
   const inner=new T.Mesh(panel.geometry,new T.MeshBasicMaterial({color:0x8597ab,map:car.material.map,side:T.BackSide}));
   inner.position.copy(panel.position);inner.position.x-=s*.008;h.add(inner);
   return h
 });
 const shell=new T.Mesh(section([...frame,...bins.flat()]),new T.MeshBasicMaterial({color:0x566278,map:car.material.map,side:T.DoubleSide}));
 shell.scale.x=.34;
 shell.scale.y=.95;car.add(shell);
 const cut=section(frame);
 return function update(side=1,front=0,rear=0,other=0){
   const open=front+rear+other>0;
   car.geometry=open?cut:g;
   shell.visible=open;
   for(let i=0;i<4;i++){
     const s=i<2?-1:1,angle=s===side?(i%2?rear:front):(i%2?other:0);
     doors[i].visible=open;doors[i].rotation.y=s*angle
   }
 }
}

function contact(scene){
 const c=document.createElement('canvas');c.width=c.height=64;
 const ctx=c.getContext('2d'),r=ctx.createRadialGradient(32,32,1,32,32,32);
 r.addColorStop(0,'#000');r.addColorStop(.32,'rgba(0,0,0,.88)');r.addColorStop(1,'transparent');ctx.fillStyle=r;ctx.fillRect(0,0,64,64);
 const patch=new T.Mesh(new T.PlaneGeometry(1.25,.91),new T.MeshBasicMaterial({transparent:true,map:new T.CanvasTexture(c),depthWrite:false}));
 patch.rotation.x=-PI*.5;scene.add(patch);return patch
}
function survivor(scene,source,hood,i){
 const root=pedestrian(source.clone(),false),shadow=contact(scene);
 root.name=['Anya','Noor','Ravi'][i];
 const height=[1.69,1.61,1.86][i],width=[.91,.93,1.055][i];
 root.scale.set(height*width,height,height);scene.add(root);
 const m=root.children.find(a=>a.isSkinnedMesh),g=m.geometry,p=g.attributes.position;
 const jacket=[[4.3,1.95,.32],[3.34,.27,.21],[.5,1.59,1.1]][i];
 const shade=[[1.34,.65,.38],[.69,.42,.27],[.63,.35,.24]][i];
 const colors=new T.Float32BufferAttribute(new Float32Array(p.count*3),3);
 for(let j=0;j<p.count;j++){
   const y=p.getY(j),x=p.getX(j),z=p.getZ(j);
   const a=S(y,.451,.485)*(1-S(y,.807,.857));
   const hair=S(y+(z<-.008?.052:0),.958,.975),skin=S(y,.831,.868);
   const trim=1-S(y,.79,.84),torso=S(y,.34,.49)*trim;
   p.setX(j,x*(1+(i<2?-.054:.044)*torso));
   if(i<2)p.setZ(j,z-.004*skin);
   if(i===0&&y>.852){
     const fall=S(-z,.013,.06)*S(y,.896,.923)*(1-S(y,.931,.982));
     p.setX(j,p.getX(j)*(.9+.32*fall+.11*S(y,.91,.931)));
     p.setY(j,y-.084*fall);p.setZ(j,z-.029*fall)
   }
   for(let k=0;k<3;k++){
     let v=lerp(1,jacket[k],a);
     v=lerp(v,shade[k],skin);
     v=lerp(v,(i===2?[5.4,6.1,6.9]:[1.85,.63,.22])[k],hair);
     colors.array[j*3+k]=v
   }
 }
 g.setAttribute('color',colors);m.material.vertexColors=true;
 const [hip,torso,neck]=m.skeleton.bones;
 const arms=[m.skeleton.bones[6],m.skeleton.bones[11]];
 if(i===1){
   // The civilian hood and portrait fitted to the adult jacket.
   const person=pedestrian(hood.clone(),true),src=person.children.find(o=>o.isSkinnedMesh);
   const head=src.geometry,xyz=head.attributes.position;
   function filter(geo,keep){
     const ix=geo.index,list=[];
     for(let i=0;i<ix.count;i+=3){
       const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
       if(keep(a)&&keep(b)&&keep(c))list.push(a,b,c)
     }
     geo.setIndex(list)
   }
   filter(g,j=>p.getY(j)<.847);
   filter(head,j=>xyz.getY(j)>.691&&abs(xyz.getX(j)+.032)<.18&&
     !(xyz.getX(j)<-.09&&xyz.getZ(j)>.062&&xyz.getY(j)<.804));
   head.translate(.032,-.691,0);head.scale(.64,.648,.676);
   const face=new T.Mesh(head,src.material.clone());face.position.y=-.042;
   face.material.color.setRGB(1,.93,.92);
   face.material.onBeforeCompile=shader=>{
     shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
       #include <map_fragment>
       float shell=1.-smoothstep(.14,.43,diffuseColor.b/max(.0001,diffuseColor.g));
       diffuseColor.rgb*=mix(vec3(1.),vec3(1.,.16,.28),shell);
     `);
   };neck.add(face);
 }
 const offset=new V();
 function pose(x,z,yaw,time,dt,speed,wave,reach,bend,side,sit=0){
   root.position.set(x,.028,z);root.rotation.y=yaw;
   root.animate(dt,time,speed,false,0);
   torso.rotation.x+=bend*.63;hip.position.y-=bend*.106;
   neck.rotation.x+=.19*bend+.092*reach;
   if(speed<.05){neck.rotation.y+=.19*sin(time*.98+2.1*i);torso.rotation.y+=.067*sin(time*.82+i)}
   const active=arms[side>0?0:1];
   active.rotation.x-=1.14*reach;
   active.rotation.z-=.10*side*reach;
   if(wave>0){
     arms[1].rotation.z+=wave*(2.27+.17*sin(time*6.7));
     arms[1].rotation.x-=wave*.33
   }
   if(sit>0){
     for(const j of [3,8]){
       const thigh=m.skeleton.bones[j],shin=m.skeleton.bones[j+1],foot=m.skeleton.bones[j+2];
       thigh.rotation.x=lerp(thigh.rotation.x,-1.38,sit);
       shin.rotation.x=lerp(shin.rotation.x,1.65,sit);
       foot.rotation.x=lerp(foot.rotation.x,-.25,sit)
     }
     hip.position.y+=.068*sit
   }
   shadow.visible=sit<.9;shadow.position.set(x,.054,z);shadow.rotation.z=yaw
 }
 function visible(show){root.visible=shadow.visible=show}
 return {root,pose,visible}
}

// The kerb and the ferry desk are fixed locations. The paths around the
// vehicle are rebuilt once per stop for the driver's actual heading.
const shelter=[local(-30.6,100.5),local(-29.5,99.8),local(-28.4,100.3)];
const pier=[local(187.4,-103.7),local(186.8,-102.6),local(187.4,-101.5)];
const axis=new V(0,1,0);
function route(points){
 const line=new T.CurvePath();
 for(let i=1;i<points.length;i++)line.add(new T.LineCurve3(points[i-1],points[i]));
 let L=line.getLength();
 return {L,at:t=>line.getPoint(clamp(t,0,1))}
}
function walkPath(start,dest,side,front){
 const points=[start];
 const x=start.x*side;
 if(x<1.55){
   const z=start.z>0?2.96:-2.96;
   if(x<-1.54&&abs(start.z)<2.89)points.push(local(-2.2*side,z));
   points.push(local((front?2.72:2.17)*side,z))
 }
 if(front&&start.z<-.67)points.push(local(2.38*side,-.63));
 if(!front&&start.z<.6)points.push(local(2.32*side,.71));
 points.push(dest);return route(points)
}
function eased(t){
 const q=clamp(t,0,1);
 return q<.15?q*q/.255:q>.85?1-(1-q)**2/.255:(q-.075)/.85
}

export async function evacuees(scene){
 const [adult,hood,bus]=await Promise.all(['operative','civilian','coach'].map(glb));
 const actors=[0,1,2].map(i=>survivor(scene,adult,hood,i));
 const coach=new T.Group();coach.add(bus);
 const bounds=new T.Box3().setFromObject(bus,true),dim=bounds.getSize(new V()),mid=bounds.getCenter(new V());
 bus.position.set(-mid.x,-bounds.min.y,-mid.z);
 coach.scale.set(11.5/dim.x,3.4/dim.y,3.1/dim.z);
 coach.position.set(185.7,.02,-90.37);coach.rotation.y=PI*1.5;scene.add(coach);coach.visible=false;
 const label=document.createElement('canvas');label.width=512;label.height=144;
 const pen=label.getContext('2d');pen.fillStyle='rgba(2,22,31,.9)';pen.fillRect(20,2,472,90);
 pen.fillStyle='#9effdc';pen.fillRect(20,1,472,5);
 pen.beginPath();pen.moveTo(230,103);pen.lineTo(256,132);pen.lineTo(282,103);pen.fill();
 pen.textAlign='center';pen.font='600 54px Rail, sans-serif';pen.fillText('3 SURVIVORS',256,66,418);
 const image=new T.CanvasTexture(label);image.colorSpace=T.SRGBColorSpace;image.anisotropy=4;
 const beacon=new T.Sprite(new T.SpriteMaterial({map:image,transparent:true,depthWrite:false,toneMapped:false,fog:false}));
 beacon.visible=false;scene.add(beacon);
 const soft=new T.PointLight(0xffd9a0,16,10,1.8);
 soft.visible=false;scene.add(soft);
 let doors,previous='',center,heading,paths=[],near=1;
 const dir=new V(),aim=new V(),eye=new V();
 function begin(phase,pos,yaw){
   center=pos.clone();heading=yaw;
   const departure=phase==='depart',queue=phase==='board'?shelter:pier;
   if(departure){
     paths=actors.map((a,i)=>route([pier[i],local(182.1+i*.71,-97.34),local(182.2+i*.54,-92.64),local(183.5-(2-i)*.11,-86.57-(2-i)*1.12)]));
     return
   }
   const spots=queue.map(q=>q.clone().sub(center).applyAxisAngle(axis,-heading));
   near=spots[1].x>=0?1:-1;
   paths=spots.map((p,i)=>{
     const s=i===2?-near:near;
     return walkPath(p,local(1.53*s,i?1.23:.27),s,!i)
   })
 }
 const world=p=>p.applyAxisAngle(axis,heading).add(center);
 function lens(cam,point,look,fov){
   cam.position.copy(point);cam.lookAt(look);cam.fov=fov+clamp((1.53-cam.aspect)*29,0,34);
   cam.updateProjectionMatrix();cam.updateMatrixWorld()
 }
 function update({n,pos,yaw,cam,time,dt,phase='',elapsed=0,body}){
   doors??=cutDoors(scene.getObjectByName('Travel / car'));
   const board=phase==='board',unload=phase==='unload',depart=phase==='depart';
   const active=board||unload||depart;
   const roof=n<2?shelter:pier;
   const nearby=(n<2||n>=3&&n<=6)&&roof[1].distanceTo(pos)<68;
   coach.visible=(n>=4&&n<=6||depart)&&pos.distanceTo(pier[1])<75;
   if(active&&previous!==phase)begin(phase,pos,yaw);
   previous=phase;
   const range=cam.position.distanceTo(roof[1]);
   beacon.visible=n===1&&!active&&nearby;
   if(beacon.visible){
     const width=clamp(range*.156,2.26,8.9);
     beacon.scale.set(width,width*.281,1);beacon.position.copy(roof[1]);
     beacon.position.y=2.51+width*.147+.05*sin(time*3);
   }
   soft.visible=active||nearby&&pos.distanceTo(roof[1])<48;
   if(!active){
     doors?.();
     for(let i=0;i<3;i++){
       actors[i].visible(nearby);
       if(!nearby)continue;
       const at=roof[i];
       actors[i].pose(at.x,at.z,face(at,pos),time+i*2,dt,0,i===0?.86:0,0,0,1)
     }
     soft.position.copy(roof[1]);soft.position.y=3.4;soft.position.z+=1.93;
     return
   }
   if(depart){
     doors?.();
     for(let i=0;i<3;i++){
       const t=(elapsed-.31*i)/8.13,path=paths[2-i],q=eased(t);
       const p=path.at(q),a=path.at(q-.01),b=path.at(q+.01);
       actors[2-i].visible(true);
       actors[2-i].pose(p.x,p.z,face(a,b),time+i,dt,path.L*(eased(t+.001)-q)/.00814,i===2?1-S(elapsed,.3,1.2):0,0,0,1)
     }
     const t=elapsed/duration,p=paths[1].at(eased(t));
     soft.position.copy(p);soft.position.y=3.7;soft.position.z-=1.5;
     aim.copy(p);aim.y=1.18;aim.x+=.15;
     eye.set(178-t*1.4,2.15+1.54*t,-103+12*t);
     lens(cam,eye,aim,36+6*t);return
   }
   const reverse=unload,clock=reverse?duration-elapsed:elapsed;
   const angles=[];
   for(let i=0;i<3;i++){
     const actor=actors[i],path=paths[i],s=i===2?-near:near;
     const door=[4.05,6.35,5.67][i],span=door-.12*i;
     const p=(clock-.12*i)/span,q=eased(p),u=clock-door;
     const angle=1.08*S(u,.08,.51)*(1-S(u,1.44,2.01));
     angles.push(angle);
     const hidden=u>1.999;actor.visible(!hidden);
     if(hidden)continue;
     const at=path.at(q),before=path.at(q-.025),after=path.at(q+.025);
     const dist=path.L*(eased(p+.001)-q)/(.001*span);
     let theta=face(before,after)+(reverse?PI:0);
     const toward=-PI*.5*s;
     theta+=delta(theta,toward)*S(p,.84,.991);
     const inward=S(u,.51,1.49);
     at.x=lerp(at.x+.31*s*S(angle,0,.78),.46*s,inward);at.z=lerp(at.z,i?.63:-.2,S(u,.34,1.22));
     world(at);
     const bend=S(u,.57,1.29),reach=S(u,-.29,.06)*(1-S(u,.24,.54));
     actor.pose(at.x,at.z,heading+theta-delta(toward,0)*S(u,1.06,1.48),time+i,dt,dist+1.26*sin(inward*PI),0,reach,bend,s,S(u,.73,1.15));
   }
   doors?.(near,...angles);
   const queue=board?shelter:pier;
   const first=queue[1],d=first.distanceTo(center),mid=S(clock,.45,4.4);
   const offset=world(local(5.5*near,2.47+clock*.32));
   aim.copy(center).lerp(first,(1-mid)*.48);aim.y=1.16;
   eye.copy(offset);
   if(mid<1){
     dir.copy(first).sub(center).normalize();
     const side=dir.x*(offset.z-center.z)-dir.z*(offset.x-center.x)>0?1:-1;
     const width=6+d*.43;
     eye.lerp(new V(aim.x-dir.z*side*width,0,aim.z+dir.x*side*width),1-mid)
   }
   eye.y=lerp(3.48,1.65,mid);
   soft.position.copy(offset).lerp(center,.47);soft.position.y=3.29;
   lens(cam,eye,aim,lerp(48,36+2.4*S(clock,7,8.7),mid))
 }
 return {update,duration}
}
