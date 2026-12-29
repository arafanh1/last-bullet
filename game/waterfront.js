import * as T from 'three';

// The tide reaches the road deck. One copy of the city's reflected image
// supplies all three stretches, including the smaller west pumping basin.
export function waterfront(blocks,small,nearestWall){
 const clock={value:0},items=[];
 let seed=317;
 function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
 const pixels=new Uint8Array(128*128*4);
 for(let i=0;i<pixels.length;i++)pixels[i]=rnd()*256;
 const grain=new T.DataTexture(pixels,128,128);
 grain.wrapS=grain.wrapT=T.RepeatWrapping;
 grain.generateMipmaps=true;grain.magFilter=T.LinearFilter;
 grain.minFilter=T.LinearMipmapLinearFilter;grain.needsUpdate=true;
 const common={t:clock,grain:{value:grain}};
 const field=`
   uniform float t;
   uniform sampler2D grain;
   vec3 field(vec2 p){return texture2D(grain,p/128.).rgb;}
   float lines(vec2 p){
     vec2 v=field(p*1.16+t*.41).rg+field(p*.87-t*.36).gb-1.;
     return pow(max(0.,1.-abs(v.x*v.y)*52.),4.);
   }`;
 const road=blocks.parent?.children.find(o=>o.isReflector);
 const water=new T.ShaderMaterial({
   uniforms:{...common,mirror:{value:null},lit:{value:0}},
   vertexShader:`
    varying vec3 world;
    varying vec2 city;
    uniform float t;
    void main(){
      city=position.xz;
      vec4 v=modelMatrix*vec4(position,1.);
      v.y+=.016*sin(city.x*2.+city.y*1.2-t*2.)+.01*sin(city.y*3.6+t*2.5);
      world=v.xyz;
      gl_Position=projectionMatrix*viewMatrix*v;
    }`,
   fragmentShader:`
    varying vec3 world;
    varying vec2 city;
    uniform sampler2D mirror;
    uniform mat4 projectionMatrix;
    uniform float lit;
    ${field}
    void main(){
      // Across and along the current, in metres. The smaller west basin
      // flows back in the opposite direction to the ferry reach.
      bool south=city.y>189. && city.x<189.;
      bool west=city.x<0.&&!south;
      vec2 p=south?city.yx:city;
      float across=west?-118.-p.x:p.x-189.;
      float width=west?12.:30.;
      float bank=max(0.,min(across,width-across));
      float dz=south?abs(abs(p.y+54.)-10.):west?abs(p.y-128.):abs(abs(p.y+108.)-12.);
      vec2 d=vec2((across-width+3.)*.78,max(0.,dz-2.4));
      float jet=length(d);
      vec2 uv=vec2(p.x,(west?-1.:1.)*p.y-t*1.12);
      vec3 low=field(uv*vec2(.66,1.22));
      vec3 high=field(uv*vec2(2.6,6.8)+low.xy*1.6+t*.86);
      vec3 ripples=field(uv*vec2(5.1,15.)+low.zy*2.+t*2.4);
      vec3 wave=.46*low+.34*high+.20*ripples-.5;
      float impact=(1.-smoothstep(.35,5.,jet))*(1.+.26*sin(13.*jet-12.*t));
      float foam=smoothstep(.615,.83,low.r*.32+high.g*.31+ripples.b*.37+.41*impact+.14*(1.-smoothstep(.0,1.8,bank)));
      vec3 eye=normalize(cameraPosition-world);
      vec3 normal=normalize(vec3(wave.x,.98,wave.y));
      float fresnel=pow(1.-clamp(dot(eye,normal),0.,1.),4.);
      // A horizontal plane reflects into the same screen coordinates,
      // horizontally flipped. Never sample the mirror in its own pass.
      vec4 clip=projectionMatrix*viewMatrix*vec4(world.x,0.,world.z,1.);
      vec2 ref=clip.xy/clip.w*vec2(-.5,.5)+.5;
      ref+=wave.xy*vec2(.055,.18);
      vec3 sky=vec3(.088,.23,.34);
      vec3 cityLight=mix(sky,texture2D(mirror,clamp(ref,.002,.998)).rgb,lit);
      vec3 depth=mix(vec3(.004,.022,.035),vec3(.006,.073,.093),low.b*.78+wave.y);
      float shallow=1.-smoothstep(0.,4.,bank);
      depth+=vec3(.012,.064,.057)*lines(uv*.87)*shallow;
      vec3 water=mix(depth,cityLight,.24+.57*fresnel);
      water+=vec3(.01,.06,.07)*fresnel;
      water+=vec3(.61,.85,1.)*smoothstep(.25,.36,wave.z+.15*wave.x);
      water+=vec3(.004,.095,.14)*impact;
      water=mix(water,vec3(.35,.68,.8)*(.6+low.r),foam*(.19+.54*impact));
      gl_FragColor=vec4(mix(water,vec3(.032,.08,.15),smoothstep(42.,116.,length(world-cameraPosition))),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
 });
 function reach(x,z,w,d){
   const plane=new T.PlaneGeometry(w,d,Math.ceil(w*.4),Math.ceil(d*.4));
   // Bake district coordinates into the plane so moving the street group
   // for a firing sequence also moves its shoreline and current field.
   plane.rotateX(-Math.PI/2).translate(x,.074,z);
   const river=new T.Mesh(plane,water);
   river.name='Tidal reach';
   river.renderOrder=3;
   river.onBeforeRender=(r,s,c)=>{
     const source=road&&road.parent===s&&road.camera!==c&&r.getRenderTarget()!==road.getRenderTarget();
     water.uniforms.mirror.value=source?road.getRenderTarget().texture:null;
     water.uniforms.lit.value=source?1:0;
     water.uniformsNeedUpdate=true;
   };
   blocks.add(river);items.push([river,x,z,w*.5,d*.5,98]);
 }
 reach(204,-.5,30,439);
 reach(-15.5,204,409,30);
 reach(-124,144,12,52);
 // Outflows attach to existing warehouse walls. The lip stays on the
 // facade. Gravity bends each jet out into its own patch of white water.
 const outlets=[[218.86,-120,-1,0],[218.86,-96,-1,0],[-129.91,128,1,0],[-64,218.87,0,-1],[-44,218.87,0,-1]];
 const jets=new T.PlaneGeometry(1,1,18,13);
 const falls=new T.ShaderMaterial({uniforms:common,side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
   vertexShader:`
     varying vec2 q;
     uniform float t;
     void main(){
       q=vec2(uv.x,1.-uv.y);
       float r=max(0.,(q.y-.17)/.83);
       vec3 v=vec3(position.x*(6.+1.2*r),4.52-min(.77,q.y*4.52)-3.74*r*r,r*(3.+.11*sin(q.x*72.+t*9.)));
       gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
     }`,
   fragmentShader:`
     ${field}
     varying vec2 q;
     void main(){
       vec2 flow=vec2(q.x*43.,q.y*8.-t*12.);
       vec3 stream=field(flow);
       vec3 detail=field(flow*2.46+t+stream.xy*.65);
       float g=.55*stream.x+.45*detail.r;
       float end=smoothstep(.54,1.,q.y);
       float edge=smoothstep(.0,.12,min(q.x,1.-q.x));
       float alpha=smoothstep(.22,.62,g+edge*.32)*smoothstep(.07,.81,edge+(detail.g-.5)*.46);
       vec3 col=mix(vec3(.011,.07,.11),vec3(.41,.75,.89),g*g+.32*end);
       col+=vec3(.07,.27,.33)*smoothstep(.49,.77,g);
       if(q.y<.174){
         // Submerged pump gates with warning tape and backlit slats.
         float bar=step(.27,fract(q.x*25.));
         col=vec3(.009,.027,.042)+vec3(.02,.20,.23)*bar*step(.054,q.y);
         if(q.y<.046)col=vec3(1.32,.42,.062)*step(.52,fract(q.x*18.+q.y*9.));
         alpha=1.;
       }
       gl_FragColor=vec4(col,alpha*.94);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`
 });
 const spray=[];
 for(const [x,z,dx,dz] of outlets){
   const f=new T.Mesh(jets,falls);f.position.set(x,0,z);f.rotation.y=Math.atan2(dx,dz);
   f.name='Storm overflow';blocks.add(f);items.push([f,x,z,0,0,74,nearestWall(x,z)]);
   for(let i=0;i<(small?54:132);i++){
     const w=(rnd()-.5)*6.2,a=3+rnd()*.82;
     spray.push(x+dx*a+dz*w,rnd(),z+dz*a-dx*w);
   }
 }
 jets.boundingSphere=new T.Sphere(new T.Vector3(0,2,1.5),5);
 const mist=new T.BufferGeometry();mist.setAttribute('position',new T.Float32BufferAttribute(spray,3));
 const vapor=new T.Points(mist,new T.ShaderMaterial({uniforms:{t:clock},transparent:true,depthWrite:false,
   vertexShader:`
    uniform float t;
    varying float a;
    void main(){
      float seed=position.y;
      float life=fract(seed*53.+t*(.61+seed*.73));
      vec3 p=position;
      p.xz+=vec2(cos(142.*seed),sin(142.*seed))*life*1.8;
      p.y=.18+life*(1.-life)*(1.3+seed*5.);
      vec4 v=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*v;
      gl_PointSize=clamp((seed>.42?49.:680.)*(life+.36)/max(1.,-v.z),1.,96.);
      a=(1.-life)*(seed>.42?.92:.22)*(1.-smoothstep(40.,60.,-v.z));
    }`,
   fragmentShader:`
    varying float a;
    void main(){
      vec2 p=gl_PointCoord-.5;
      gl_FragColor=vec4(.58,.85,.96,a*exp(-15.*dot(p,p)));
    }`
 }));
 vapor.name='Overflow spray';vapor.renderOrder=2;blocks.add(vapor);
 const garden=planting(blocks,small,rnd,common,field);
 return (t,p)=>{
   clock.value=t;
   vapor.visible=false;
   for(const [mesh,x,z,w,d,range,wall] of items){
     mesh.visible=(!wall||wall.visible)&&Math.abs(p.x-x)<w+range&&Math.abs(p.z-z)<d+range;
     if(mesh.visible&&mesh.material===falls)vapor.visible=true;
   }
   garden(p);
 };
}
function planting(blocks,small,rnd,common,field){
 const leaves=[];
 // One wind-swept sedge cluster. The roots fan out and each leaf folds
 // over under its own weight. We tint whole clumps in the instance buffer.
 const verts=[],tints=[];
 for(let i=0;i<(small?8:12);i++){
   const angle=i*2.4,s=Math.sin(angle),c=Math.cos(angle);
   const h=.52+rnd()*.55,r=rnd()*.23,lean=.14+rnd()*.47,w=.018+rnd()*.022;
   const base=verts.length/3;
   function point(size,y,d,tint){
     verts.push(size*s+d*c,y,size*c-d*s);
     tints.push(tint*.92,tint,tint*.8);
   }
   point(r,0,-w,.12);point(r,0,w,.2);
   point(r+lean*.31,h*.64,-w*.76,.62);point(r+lean*.31,h*.64,w*.76,.94);
   point(r+lean,h*(1.2-lean*.77),0,1.8);
   leaves.push(base,base+1,base+2,base+2,base+1,base+3,base+2,base+3,base+4);
 }
 const tuft=new T.BufferGeometry();
 tuft.setAttribute('position',new T.Float32BufferAttribute(verts,3));
 tuft.setAttribute('color',new T.Float32BufferAttribute(tints,3));tuft.setIndex(leaves);
 const sedge=new T.ShaderMaterial({uniforms:common,vertexColors:true,side:T.DoubleSide,
   vertexShader:`
     uniform float t;
     varying vec3 tint;
     void main(){
       vec4 v=instanceMatrix*vec4(position,1.);
       vec4 world=modelMatrix*v;
       float bend=(.05+.077*sin(v.z*1.45+v.x*.7+t*2.7))*position.y*position.y;
       world.x+=bend;world.z+=bend*.35;
       float near=1.-smoothstep(19.,30.,distance(world.xyz,cameraPosition));
       world.y*=near;
       tint=color*instanceColor;
       tint+=vec3(.061,.11,.12)*pow(max(0.,position.y),4.);
       gl_Position=projectionMatrix*viewMatrix*world;
     }`,
   fragmentShader:`
    varying vec3 tint;
    void main(){
      gl_FragColor=vec4(tint,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
 });
 // Angular riprap with a dark tide line, fine quartz veins, wet faces and
 // reflected underwater light. The same seeded material spans every stone.
 const rock=new T.IcosahedronGeometry(1,0);
 const stone=new T.ShaderMaterial({uniforms:common,
   vertexShader:`
    varying vec3 p,n,c;
    void main(){
      vec4 v=instanceMatrix*vec4(position,1.);
      vec4 world=modelMatrix*v;
      p=world.xyz;c=instanceColor;
      mat3 basis=mat3(instanceMatrix);
      n=normalize(basis*(normal/vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]))));
      world.y*=1.-smoothstep(32.,48.,distance(p,cameraPosition));
      gl_Position=projectionMatrix*viewMatrix*world;
    }`,
   fragmentShader:`
    varying vec3 p,n,c;
    ${field}
    void main(){
      vec2 q=p.xz+p.y*vec2(.75,1.62);
      vec3 rough=field(q*7.)*.66+field(q*33.)*.34;
      vec3 N=normalize(n+.42*(rough-.5));
      float wet=1.-smoothstep(.09,.35,p.y+.08*rough.g);
      float glint=pow(max(0.,dot(reflect(normalize(p-cameraPosition),N),normalize(vec3(.6,.76,.26)))),9.);
      float vein=(1.-smoothstep(.00,.045,abs(rough.g-.64)))*.16;
      vec3 face=c*(.5+.93*rough.r+vein)*(.48+.55*N.y)*(1.-.54*wet);
      face+=vec3(.073,.135,.19)*glint;
      face+=vec3(.019,.098,.113)*lines(q*2.)*wet;
      gl_FragColor=vec4(face,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
 });
 const bins=new Map(),obj=new T.Object3D();
 function scatter(type,x,z,w,h,d,y){
   const key=Math.floor(x/16)*64+Math.floor(z/16);
   if(!bins.has(key))bins.set(key,[]);
   obj.position.set(x,y,z);obj.rotation.y=rnd()*6.283;obj.scale.set(w,h,d);obj.updateMatrix();
   const tint=type?new T.Color(0x31393f).lerp(new T.Color(0x6a7781),rnd()):new T.Color(0x235249).lerp(new T.Color(0x7b824d),rnd());
   bins.get(key).push({type,matrix:obj.matrix.clone(),tint,x,z});
 }
 function bank(x,z,dx,dz,length){
   for(let i=0;i<length;i+=.6){
     const a=.52+rnd()*.54,b=.21+rnd()*.44;
     const u=x+dx*i,v=z+dz*i;
     scatter(1,u+dz*.32,v+dx*.32,a,b,a*.81,.005);
     if(rnd()<.66)scatter(1,u+dz*.82,v+dx*.82,.45,.13+rnd()*.24,.42,.021);
     if(rnd()<.46){
       for(let j=0;j<3;j++)scatter(0,u+dx*rnd()*.76,v+dz*rnd()*.76,.75,.37+rnd()*.78,.75,.027);
     }
   }
 }
 bank(189.43,-204,0,1,394);bank(-204,189.43,1,0,394);
 bank(-119.2,118,0,1,52);
 bank(-130,118,1,0,11.7);bank(-130,169.7,1,0,11.7);
 for(let x=-144;x<=144;x+=72)for(let z=-144;z<=144;z+=72){
   for(let side=0;side<4;side++){
     const a=side*Math.PI*.5,s=Math.sin(a),c=Math.cos(a);
     // Avoid the climbing lane, storm basin and vehicle bays.
     if(x===-144&&z===144&&side===1)continue;
     for(let along=-23+rnd()*4;along<24;along+=4+rnd()*8){
       if(Math.abs(along)<4||(x===-144&&z===144&&along>12))continue;
       const size=.19+.68*rnd();
       for(let j=0;j<7;j++){
         const r=25.78+rnd()*.43,l=along+rnd()*2.24;
         const u=x+r*s+l*c,v=z+r*c-l*s;
         scatter(0,u,v,.48,size*(.48+rnd()*.75),.5,.029);
         if(j%3===0)scatter(1,u,v,.27,.058,.25,.017);
       }
     }
   }
 }
 // Little gravel fans collect in the gutters facing the flooded inlet.
 // Use the same rock batch, leaving crossings and the guide stripe clear.
 for(const side of [-1,1])for(let z=122;z<168;z+=6+rnd()*7){
   const margin=8.95+rnd()*.38;
   for(let j=0;j<17;j++){
     const scale=.055+.25*rnd()**2;
     scatter(1,-108+side*(margin-rnd()**3*1.8),z+rnd()**2*4,scale,
       .032+scale*.39,scale*.72,.022);
   }
 }
 const foliage=new T.InstancedMesh(tuft,sedge,1220),stones=new T.InstancedMesh(rock,stone,1344);
 foliage.name='Wet sedges';stones.name='Quay riprap';
 const meshes=[foliage,stones];
 for(const m of meshes){
   m.frustumCulled=false;m.castShadow=!small;
   m.instanceMatrix.setUsage(T.DynamicDrawUsage);blocks.add(m);
 }
 // Stream a disc of nearby instances only on cell transitions. Both
 // the mirror and the main camera share the same two draw calls.
 let lastKey;
 return p=>{
   const x=Math.round(p.x/8),z=Math.round(p.z/8),key=x*128+z;
   if(lastKey===key)return;
   lastKey=key;
   for(const m of meshes)m.count=0;
   const u=Math.floor(x/2),v=Math.floor(z/2);
   for(let ix=u-4;ix<=u+4;ix++)for(let iz=v-4;iz<=v+4;iz++){
     const cell=bins.get(ix*64+iz);if(!cell)continue;
     for(const plant of cell){
       const {type,matrix,tint}=plant,m=meshes[type],r=type?56:38;
       if((plant.x-8*x)**2+(plant.z-8*z)**2>r*r||m.count>=m.instanceMatrix.count)continue;
       m.setMatrixAt(m.count,matrix);m.setColorAt(m.count++,tint);
     }
   }
   for(const m of meshes){
     m.visible=m.count>0;m.instanceMatrix.needsUpdate=true;
     if(m.instanceColor)m.instanceColor.needsUpdate=true;
   }
 };
}


