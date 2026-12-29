import * as T from 'three';
const V=T.Vector3;

// Bind imported scans in actor-local metres. Decode quantized positions and normals
// before assigning joint weights, preserving Tripo UVs and tangent-space maps.
export function rig(file,turn,specs,weights){
 const root=new T.Group(),pivot=new T.Group();
 pivot.rotation.y=turn;pivot.add(file);pivot.updateMatrixWorld(true);
 const bones=specs.map(([name,x,y,z])=>{const b=new T.Bone();b.name=name;b.position.set(x,y,z);return b});
 for(let i=1;i<bones.length;i++){
   const j=specs[i][4]||0;
   bones[i].position.sub(new V(...specs[j].slice(1,4)));bones[j].add(bones[i])
 }
 root.add(bones[0]);root.updateMatrixWorld(true);
 const sk=new T.Skeleton(bones),v=new V();
 pivot.traverse(m=>{
   if(!m.isMesh)return;
   const g=new T.BufferGeometry(),src=m.geometry,n=src.attributes.position.count;
   for(const id of ['position','normal']){
     const attr=src.attributes[id],out=new T.BufferAttribute(new Float32Array(3*n),3);
     for(let j=0;j<n;j++)out.setXYZ(j,attr.getX(j),attr.getY(j),attr.getZ(j));
     g.setAttribute(id,out);
   }
   g.setIndex(src.index);g.setAttribute('uv',src.attributes.uv);g.applyMatrix4(m.matrixWorld);
   const indices=new Uint16Array(n*4),values=new Float32Array(n*4);
   for(let j=0;j<n;j++){
      v.fromBufferAttribute(g.attributes.position,j);
      const pairs=weights(v.x,v.y,v.z);let total=0,k=0;
      for(const [id,w] of pairs){
        if(w<=0)continue;
        const val=Math.min(w,1-total);indices[4*j+k]=id;values[4*j+k]=val;total+=val;k++;
        if(total>=1||k===3)break;
      }
      values[4*j+k]=1-total;
   }
   g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(values,4));
   const o=new T.SkinnedMesh(g,m.material.clone());o.frustumCulled=false;root.add(o);o.bind(sk,new T.Matrix4());
 });
 return {root,bones}
}
