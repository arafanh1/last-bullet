import * as T from 'three';

const {smoothstep}=T.MathUtils;

// All three source files are shared with other shots. Select triangles on
// private geometries and retain the original UVs, normals and PBR textures.
function subset(g,inside){
 const p=g.attributes.position,ix=g.index.array,faces=[];
 const keep=new Uint8Array(p.count);
 for(let i=0;i<p.count;i++)keep[i]=inside(p.getX(i),p.getY(i),p.getZ(i));
 for(let i=0;i<ix.length;i+=3){
   const a=ix[i],b=ix[i+1],c=ix[i+2];
   if(keep[a]&&keep[b]&&keep[c])faces.push(a,b,c);
 }
 g.setIndex(faces);
}

// The standing scan supplies trousers, boots and the narrow jacket hem under
// the armour. Tuck that hem inside the vest, even at full forward lean.
export function trousers(g){
 subset(g,(x,y)=>y<.616&&(y<.392||Math.abs(x)<.126));
 const p=g.attributes.position;
 for(let i=0;i<p.count;i++){
   const k=smoothstep(p.getY(i),.525,.598);
   p.setX(i,p.getX(i)*(1-.21*k));
   p.setZ(i,p.getZ(i)*(1-.32*k));
 }
}

// Keep the same face, hood and rear armour on the motorbike and ladder.
// The loose sleeves of the standing scan are free to reach the grips/rungs.
// Both cut edges roll inside the fabric of the adjacent mesh.
export function freeSleeves(g){
 subset(g,(x,y)=>y<.824);
 const p=g.attributes.position;
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   const collar=smoothstep(y,.776,.82);
   p.setXYZ(i,x*(1-.48*collar),y,z*(1-.53*collar));
 }
}

function vest(g){
 const p=g.attributes.position;
 const boundary=(x,y,z)=>Math.min(.092+.027*smoothstep(y,.638,.768)-Math.abs(x),Math.max(y-.754,-.037-z));
 subset(g,(x,y,z)=>boundary(x,y,z)>0);
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   const k=1-smoothstep(boundary(x,y,z),0,.033);
   p.setXYZ(i,x*(1-.4*k),y,z*(1-.53*k));
 }
}

// Both hands, receiver and stock belong to the speaking scan. The cropped
// fore-end continues into the handguard and barrel from the rooftop shot.
export function cityFather(father,marksman=null){
 const portrait=new T.Group(),barrel=new T.Group();
 portrait.add(father);portrait.rotation.y=-Math.PI/2;
 portrait.scale.setScalar(.454);portrait.position.set(-.006,.546,.032);
 const dir=new T.Vector3(.742,-.613,.27).normalize();
 const across=new T.Vector3().crossVectors(dir,new T.Vector3(0,1,0)).normalize();
 const up=new T.Vector3().crossVectors(across,dir);
 const basis=new T.Matrix4().makeBasis(dir,up,across);
 if(marksman){
   barrel.add(marksman);marksman.rotation.y=-Math.PI/2;
   barrel.quaternion.setFromRotationMatrix(basis);
   barrel.scale.setScalar(.91);
   barrel.position.set(.129,.546,.161).sub(new T.Vector3(.20,.344,.046).applyMatrix4(basis).multiplyScalar(.91));
 }
 portrait.updateMatrixWorld(true);barrel.updateMatrixWorld(true);
 function bind(g,gun,hip,torso,neck,carry,ids,weights){
   const p=g.attributes.position;
   if(!marksman)vest(g);
   if(gun)subset(g,(x,y,z)=>
      (x-barrel.position.x)*dir.x+(y-barrel.position.y)*dir.y+(z-barrel.position.z)*dir.z>.149);
   for(let i=0;i<p.count;i++){
     const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
     const head=smoothstep(y,.823,.872)*(1-smoothstep(Math.abs(x-.012),.054,.093));
     const reach=!marksman?0:gun?1:Math.max(smoothstep(z,.069,.11),smoothstep(Math.abs(x),.107,.154))*(1-smoothstep(y,.69,.802));
     const waist=(1-reach)*(1-smoothstep(y,.519,.645));
     ids[4*i]=hip.slot;ids[4*i+1]=torso.slot;ids[4*i+2]=neck.slot;ids[4*i+3]=carry.slot;
     weights[4*i]=waist;weights[4*i+1]=1-head-reach-waist;weights[4*i+2]=head;weights[4*i+3]=reach;
   }
 }
 return {portrait,barrel,bind,free:!marksman};
}
