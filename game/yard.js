import * as T from 'three';
import {finishShelter} from './shelterFinish.js';
import {glb,scaled,motorPool} from './cast.js';

// All physical props are sourced GLBs. Only lighting and road paint are drawn here.
export async function makeYard(scene) {
  const [base,stop]=await Promise.all([glb('shelter'),glb('barricade')]);
  const front=scaled(base.clone(),18,-.77,-19.6,-.1,-32.9);
  front.scale.z=21;
  scene.add(front);
  const east=scaled(base.clone(),22,Math.PI*.25,23,-.35,-74);
  const west=scaled(base.clone(),16,.35,-18,-.15,-65);
  east.scale.y=15;west.scale.y=18;scene.add(east,west);
  for(const obj of [east,west,front]){
    obj.traverse(m=>{if(m.isMesh){m.frustumCulled=true;m.material=m.material.clone();m.material.color.setScalar(obj===front?.65:.41)}});
  }
  finishShelter(front);
  const block=scaled(stop,10.25,-Math.PI/2,-4.99,0,-23);block.scale.y=4.86;block.scale.x=5.2;scene.add(block);
  const light=new T.PointLight(0xffac67,16,15,1.85);light.position.set(-13.25,3.8,-26.5);scene.add(light);
  const backlight=new T.PointLight(0xff973f,14,10,1.7);backlight.position.set(-18.5,3.64,-31.3);scene.add(backlight);
  // Pavement lane paint and standby lights.
  const paint=new T.MeshStandardMaterial({color:0xa5a8a1,roughness:.34,transparent:true,opacity:.56,depthWrite:false});
  const lines=new T.InstancedMesh(new T.PlaneGeometry(1,1),paint,36);
  const d=new T.Object3D();d.rotation.x=-Math.PI/2;let j=0;
  function mark(x,z,w,l){d.position.set(x,.012,z);d.scale.set(w,l,1);d.updateMatrix();lines.setMatrixAt(j++,d.matrix)}
  for(const x of [-12,8.6])mark(x,-29,.095,77);
  for(let z=6;z>-58;z-=6)for(const x of [-3.8,3.8])mark(x,z,.112,3.22);
  for(let z=-10;z>-59;z-=6)mark(15,z,12,.09);
  lines.count=j;scene.add(lines);
  const flare=document.createElement('canvas');flare.width=flare.height=128;
  const pen=flare.getContext('2d'),g=pen.createRadialGradient(64,64,0,64,64,64);
  [[0,'#fff'],[.025,'#ffffffee'],[.07,'#fff8'],[.22,'#fff4'],[.58,'#fff1'],[1,'#fff0']].forEach(([p,c])=>g.addColorStop(p,c));
  pen.fillStyle=g;pen.fillRect(0,0,128,128);
  const lightMap=new T.CanvasTexture(flare);
  function lamp(x,y,z,r,color,k=1){
    const o=new T.Sprite(new T.SpriteMaterial({map:lightMap,color,transparent:true,opacity:k,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending}));
    o.position.set(x,y,z);o.scale.setScalar(r);scene.add(o);return o;
  }
  for(const {x,z,yaw,length,marker} of motorPool){
     if(!marker)continue;
     const c=Math.cos(yaw),s=Math.sin(yaw),end=-Math.sign(c)*length*.501;
     for(const side of [-1,1]){
       const across=side*length*.094;
       lamp(x+end*c+across*s,length*(c<0?.091:.098),z-end*s+across*c,1.54,marker,1.42);
     }
  }
  for(let i=-3;i<=3;i++)lamp(i*3,1.8,-84,1.45,0xffad62,.84);
  const warn=lamp(-12.5,5.4,-25.8,4,0xff8022);
  return {atlas:front.userData.doorAtlas,update(t,dt,closeup){block.visible=!closeup||(t>=5.43&&t<6.54);warn.material.opacity=.8+.17*Math.cos(t*5)}};
}

