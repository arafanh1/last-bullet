import * as T from 'three';

// Keep full skinning close to the camera. A single lower-detail walk texture
// serves every distant patrol, including the road reflection pass.
export function patrolLod(rigs){
 const first=rigs[0],body=first.root.children.find(o=>o.isSkinnedMesh);
 const g=body.geometry,P=g.attributes.position,src=g.index.array;
 const ids=[],tri=[],cells=new Map(),remap=new Uint32Array(P.count);
 for(let i=0;i<P.count;i++){
   const key=Math.round(P.getX(i)*49)+256*Math.round(P.getY(i)*49)+65536*Math.round(P.getZ(i)*49);
   if(!cells.has(key)){cells.set(key,ids.length);ids.push(i)}
   remap[i]=cells.get(key)
 }
 for(let i=0;i<src.length;i+=3){
   const a=remap[src[i]],b=remap[src[i+1]],c=remap[src[i+2]];
   if(a!==b&&b!==c&&c!==a)tri.push(a,b,c)
 }
 const low=new T.BufferGeometry();low.setIndex(tri);
 for(const key of ['position','normal','uv']){
   const a=g.attributes[key],b=new T.BufferAttribute(new Float32Array(ids.length*a.itemSize),a.itemSize);
   ids.forEach((id,i)=>a.itemSize===2?b.setXY(i,a.getX(id),a.getY(id)):b.setXYZ(i,a.getX(id),a.getY(id),a.getZ(id)));low.setAttribute(key,b);
 }
 low.boundingSphere=new T.Sphere(new T.Vector3(0,.5,0),1.1);
 const rows=Math.ceil(ids.length/512),frames=16;
 const data=new Float32Array(512*rows*frames*4),v=new T.Vector3();
 const size=first.root.scale.x;first.root.scale.setScalar(1);
 for(let i=0;i<frames;i++){
   first.walk(i/(frames-1),.09);first.root.updateMatrixWorld(true);
   for(let j=0;j<ids.length;j++)body.getVertexPosition(ids[j],v).toArray(data,4*(j+512*rows*i))
 }
 first.root.scale.setScalar(size);
 const poses=new T.DataTexture(data,512,rows*frames,T.RGBAFormat,T.FloatType);poses.needsUpdate=true;
 for(const rig of rigs){
   const full=rig.root.children.filter(o=>o.isSkinnedMesh);
   const material=body.material.clone(),frame={value:0};
   material.onBeforeCompile=s=>{
     s.uniforms.patrolMap={value:poses};s.uniforms.poseTime=frame;
     s.vertexShader='uniform highp sampler2D patrolMap;uniform float poseTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        ivec2 p=ivec2(gl_VertexID%512,gl_VertexID/512+int(poseTime)*${rows});
        vec3 transformed=mix(texelFetch(patrolMap,p,0).xyz,texelFetch(patrolMap,p+ivec2(0,${rows}),0).xyz,fract(poseTime));`)
   };
   const far=new T.Mesh(low,material);rig.root.add(far);
   let distant=false;
   rig.distancePose=(step,d)=>{
     // Hysteresis avoids alternating materials and poses at the seam.
     distant=d>(distant?29:34);
     for(const o of full)o.visible=!distant;
     far.visible=distant;
     if(distant)frame.value=step*(frames-1);
     else rig.walk(step,.09);
   };
   rig.root.userData.lodTriangles=tri.length/3
 }
}
