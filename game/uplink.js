import * as T from 'three';

const {sin,cos,PI}=Math,TAU=2*PI;
const depths=[-16.6,-36.8,-55.2];
export const commandRadii=[1.32,1.32,1.11];

// The shader, HUD and swept collision test share the same centres, radii and
// clock. Shift slows the shutters along with the round. A retry is repeatable.
export function commandTarget(i,t,out){
 if(i===0)return out.set(-2.52+.44*sin(t*1.46),6.23+.32*cos(t*1.75),depths[i]);
 if(i===1)return out.set(2.51+.42*sin(t*1.91+.48),3.43+.33*sin(t*1.28),depths[i]);
 return out.set(0,5.35,depths[2]);
}

const planeVertex=`
 varying vec2 p;
 void main(){
   p=position.xy;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`;

// A transparent honeycomb field leaves the route beyond it readable.
// Distance in the panel is in world metres, including the circular cutout.
const shieldFragment=`
 varying vec2 p;
 uniform vec2 center;
 uniform float clock,radius,opened;
 float hex(vec2 v){
   const vec2 cell=vec2(1.,1.73205);
   vec2 a=mod(v,cell)-.5*cell,b=mod(v-.5*cell,cell)-.5*cell;
   vec2 h=abs(dot(a,a)<dot(b,b)?a:b);
   return max(h.x,dot(h,vec2(.5,.866025)));
 }
 void main(){
   vec2 v=p-center;
   float r=length(v),d=r-radius-opened*15.;
   if(d<0.)discard;
   float edge=exp(-2.4*d);
   float w=clamp(fwidth(p.x)*3.,.014,.092);
   float line=smoothstep(.48-w,.5,hex(p*2.25));
   float arc=pow(max(0.,cos(atan(v.y,v.x)*3.+clock*2.1)),4.);
   float sweep=pow(.5+.5*cos(p.y*1.8-clock*3.),13.);
   float scan=pow(.5+.5*cos(r*9.-clock*5.),5.);
   float rails=exp(-2.*min(9.1-abs(p.x),5.25-abs(p.y)));
   vec3 hot=vec3(1.,.18,.055),cold=vec3(.11,.88,1.);
   vec3 tint=hot*(.09+line*(.10+.21*sweep)+.055*sweep+.29*rails);
   tint+=cold*(edge*(.42+arc+.46*scan)+1.6*exp(-35.*d));
   gl_FragColor=vec4(tint,1.-opened);
 }`;

const plasmaFragment=`
 varying vec2 p;
 uniform float clock;
 void main(){
   float r=length(p);
   float angle=atan(p.y,p.x);
   float warp=sin(angle*4.+clock*2.+r*8.)*.04;
   float waves=.5+.5*cos(clock*6.-r*22.+warp*36.);
   float corona=exp(-abs(r-1.01-warp)*7.);
   float halo=exp(-r*r*.75);
   float streak=exp(-abs(p.y)*17.-abs(p.x)*.54);
   vec3 orange=vec3(1.,.25,.035);
   vec3 light=orange*(halo*.84+streak*.76+corona*(.46+.46*waves));
   light+=vec3(1.,.85,.43)*exp(-r*r*3.2);
   gl_FragColor=vec4(light,1.-smoothstep(2.35,3.3,r));
 }`;

export function uplink(scene,cores){
 const root=new T.Group();
 root.name='ARGUS / shield grid';root.visible=false;scene.add(root);
 const clock={value:0};
 const gunmetal=new T.MeshStandardMaterial({color:0x303e50,metalness:.67,roughness:.34});
 const alloy=new T.MeshStandardMaterial({color:0x899db1,metalness:.68,roughness:.39});
 const lamp=color=>new T.MeshBasicMaterial({color,toneMapped:false,fog:false});
 const blue=lamp(0x89faff),red=lamp(0xff5124),gold=lamp(0xffdb78),inner=lamp(0xffdb78);
 function group(parent){
   const g=new T.Group();parent.add(g);return g;
 }
 function mesh(parent,geometry,material){
   const m=new T.Mesh(geometry,material);parent.add(m);return m;
 }
 function field(parent,w,h,fragmentShader,uniforms={}){
   return mesh(parent,new T.PlaneGeometry(w,h),new T.ShaderMaterial({
     uniforms:{clock,...uniforms},vertexShader:planeVertex,fragmentShader,
     transparent:true,depthWrite:false,blending:T.AdditiveBlending
   }));
 }
 const box=new T.BoxGeometry(),dummy=new T.Object3D();
 function bank(parent,material,parts){
   const m=new T.InstancedMesh(box,material,parts.length);
   parts.forEach(([x,y,z,w,h,d,angle=0],i)=>{
     dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.z=angle;
     dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);
   });
   parent.add(m);return m;
 }
 function teeth(parent,mat,n,r,w,h,z){
   return bank(parent,mat,Array.from({length:n},(_,i)=>{
     const a=TAU*i/n;
     return [r*cos(a),r*sin(a),z,w*(i%3?1:1.6),h,.072,a];
   }));
 }
 function hoop(parent,mat,r,tube,z=0){
   const m=mesh(parent,new T.TorusGeometry(r,tube,8,72),mat);m.position.z=z;return m;
 }

 // Double uprights, service lights and a suspended top rail frame each field.
 const columns=[],plates=[],lights=[];
 for(const z of depths.slice(0,2)){
   columns.push([0,10.64,z,18.9,.55,.69]);
   plates.push([0,10.39,z+.36,18.35,.085,.085]);
   for(const side of [-1,1]){
     const x=side*9.08;
     columns.push([x,5.3,z,.62,10.6,.85],[x,.63,z,1.08,1.26,1.36],
       [side*8.25,9.75,z,.4,2.46,.42,-side*PI/4]);
     plates.push([x,5.36,z+.46,.33,8.26,.13]);
     for(let i=0;i<7;i++)lights.push([x,1.78+1.13*i,z+.54,.114,.83,.055]);
     for(let i=0;i<6;i++)lights.push([side*(1.3+.93*i),10.7,z+.37,.65,.093,.07]);
   }
 }
 bank(root,gunmetal,columns);bank(root,alloy,plates);
 bank(root,red,lights);
 const gates=depths.slice(0,2).map((z,i)=>{
   const center={value:new T.Vector2()},opened={value:0},radius=commandRadii[i];
   const panel=field(root,18.16,10.5,shieldFragment,{center,opened,radius:{value:radius}});
   panel.position.set(0,5.25,z);
   const ring=group(root),dial=group(ring);
   hoop(ring,gunmetal,radius+.142,.121);
   hoop(ring,blue,radius+.024,.027,.102);
   hoop(ring,alloy,radius+.277,.023);
   teeth(dial,blue,36,radius+.196,.09,.043,.139);
   teeth(dial,alloy,6,radius+.346,.21,.17,.012);
   return {panel,ring,dial,opened,center};
 });

 // The two links feed an armoured gyroscope. Its split face slides apart
 // after the second gate, exposing an incandescent sphere at the hit plane.
 const station=group(root);
 station.position.set(0,5.35,depths[2]);
 const support=[],vents=[];
 for(const s of [-1,1]){
   support.push([s*3.6,-1.35,0,.92,8.02,1.59],[s*3.6,-4.5,0,1.47,1.72,2.18],
      [s*2.65,-2.57,0,.91,3.15,1.12,s*.8],[s*3.62,2.35,0,1.21,1.28,1.8]);
   for(let j=0;j<16;j++)vents.push([s*3.6,-3.26+j*.367,.82,.57,.099,.07]);
 }
 bank(station,gunmetal,support);
 bank(station,red,vents);
 hoop(station,gunmetal,3.17,.36);
 hoop(station,alloy,3.11,.11,.34);
 const relay=group(station);
 teeth(relay,alloy,48,2.96,.33,.195,.22);
 teeth(relay,red,48,2.91,.19,.077,.36);
 const gyros=[0,1].map(i=>{
   const g=group(station),r=i?2.12:2.55;
   hoop(g,alloy,r,.143);
   hoop(g,i?inner:red,r+.008,.043,.143);
   teeth(g,gunmetal,12,r,.46,.27,.05);
   return g;
 });
 const shutters=[-1,1].map(side=>{
   const g=group(station);
   const start=side>0?-PI/2:PI/2;
   mesh(g,new T.CircleGeometry(1.86,36,start,PI),gunmetal).position.z=1.14;
   mesh(g,new T.RingGeometry(1.44,1.68,36,1,start,PI),alloy).position.z=1.15;
   mesh(g,new T.RingGeometry(1.53,1.57,36,1,start,PI),red).position.z=1.16;
   bank(g,red,[[side*.08,0,1.165,.06,2.61,.05]]);
   return g;
 });
 const heart=group(station);
 mesh(heart,new T.IcosahedronGeometry(.93,2),gold);
 const cage=mesh(heart,new T.IcosahedronGeometry(commandRadii[2],1),
   new T.MeshBasicMaterial({color:0xfff8c0,wireframe:true,toneMapped:false}));
 const flare=field(heart,6.6,6.6,plasmaFragment);flare.position.z=.94;
 const pulse=hoop(station,gold,1.18,.07);
 const broken=[null,null,null];
 function hit(i){broken[i]=clock.value}
 function update(active,t,hits){
   root.visible=!!active;
   if(!active)return;
   clock.value=t;
   for(let i=0;i<3;i++){
     if(i>=hits)broken[i]=null;
     else if(broken[i]===null)broken[i]=t;
     commandTarget(i,t,cores[i]);
   }
   gates.forEach(({panel,ring,center,opened,dial},i)=>{
     const age=broken[i]===null?0:Math.max(0,t-broken[i]);
     const center3=cores[i];
     center.value.set(center3.x,center3.y-5.25);
     ring.position.copy(center3);
     dial.rotation.z=t*(i?-1.16:1.06);
     opened.value=T.MathUtils.smoothstep(age,0,.52);
     panel.visible=age<.52;
     ring.visible=age<.19;
     ring.scale.setScalar(1+age*age*53);
   });
   const open=hits<2?0:T.MathUtils.smoothstep(t-broken[1],0,.64);
   const death=hits<3?0:Math.max(0,t-broken[2]);
   shutters.forEach((part,i)=>{
     part.position.x=(i?1:-1)*(open*2.25);
     part.rotation.y=(i?-1:1)*open*1.22;
   });
   const spin=t+Math.min(death,.8)*2.4;
   relay.rotation.z=-.28*spin;
   gyros[0].rotation.set(.57*sin(spin*1.34),.47*cos(spin),spin);
   gyros[1].rotation.set(-.47*cos(spin*1.57),.45*sin(spin*1.7),-spin);
   cage.rotation.set(t,.68*t,.37*t);
   heart.visible=hits===2;
   flare.scale.setScalar(.98+.044*sin(t*8));
   pulse.visible=hits===3&&death<.6;
   pulse.scale.setScalar(1+11*death);
   // All status lamps lose power together, without changing shaders on impact.
   red.color.setHex(hits===3?0x381e19:0xff5124);
   inner.color.setHex(hits===3?0x432f24:0xffdb78);
 }
 return {update,hit};
}
