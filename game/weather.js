import {motorPool} from './cast.js';
import {district} from './district.js';
import {cores} from './flight.js';
import * as T from 'three';
import {Reflector} from './vendor/Reflector.js';
const noiseGLSL=`
float hash(vec2 p) {
 vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float n(vec2 p) {
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
`;
// One local shadow volume per district. The static skyline and the
// hundreds of instanced windows stay outside the caster list.
export function castLocal(scene){
  function mark(o){
    if(!o.isMesh||o.material?.transparent||o.material?.isShaderMaterial)return;
    o.castShadow=true;
    // Portraits have baked shading. Avoid doubling it around the eyelids.
    if(!o.isSkinnedMesh)o.receiveShadow=true;
  }
  scene.traverse(o=>{
    if(o.isSkinnedMesh)mark(o);
    if(o.name?.startsWith('Travel / ')||o.name==='Evacuation')o.traverse(mark);
  });
}

export function weather(scene,renderer,coarse,city=false){
  const clock={value:0};
  const fogColor=0x32506c;
  scene.fog=new T.FogExp2(fogColor,.0111);
  if(!city)district(scene,clock,coarse);
  const sky=new T.Mesh(new T.SphereGeometry(305,36,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{time:clock,mist:{value:scene.fog.color}},
    vertexShader:`varying vec3 dir;
      void main(){
        dir=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);
      }`,
    fragmentShader:`varying vec3 dir; uniform float time; uniform vec3 mist;
    ${noiseGLSL}
    float storm(vec2 p){
      mat2 m=mat2(1.69,1.21,-1.21,1.69);
      float b=.50*n(p);p=m*p;
      b+=.25*n(p);p=m*p;b+=.135*n(p);p=m*p;
      b+=.072*n(p);p=m*p;b+=.043*n(p);return b;
    }
    void main(){
      vec3 d=normalize(dir);
      vec2 wind=vec2(.016,-.006)*time;
      vec2 p=d.xz/(max(0.,d.y)+.105);
      float a=storm(p*1.22-wind);
      float wisps=storm(p*3.7+vec2(a*.48)-wind*2.3);
      float density=smoothstep(.19,.83,a*.77+wisps*.32);
      float moon=max(0.,dot(d,normalize(vec3(.24,.25,-1.))));
      float front=pow(moon,13.);
      float fork=pow(max(.0,sin(time*.83-1.)),78.);
      float flash=fork*(.6+.4*cos(37.*time));
      vec3 cloud=mix(vec3(.008,.018,.042),vec3(.063,.107,.156),density);
      cloud+=vec3(.071,.132,.215)*(front+flash)*(.7+1.2*wisps)*(1.-density);
      vec3 halo=mist+vec3(.03,.061,.098)*front;
      halo+=vec3(.065,.024,.003)*pow(max(0.,dot(d,normalize(vec3(-.57,.04,-1.)))),22.);
      vec3 sky=mix(mist,halo,smoothstep(.003,.064,d.y));
      sky=mix(sky,cloud,smoothstep(.022,.165,d.y));
      gl_FragColor=vec4(sky,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));
  sky.renderOrder=5;sky.frustumCulled=false;scene.add(sky);
  const hemi=new T.HemisphereLight(0xc2e0ff,0x607081,1.58);
  const sun=new T.DirectionalLight(0xc2defb,2.4); sun.position.set(11,14,-17);
  const key=new T.DirectionalLight(0xffead0,1.14);key.position.set(-12,7,9);
  scene.add(hemi,sun,key,sun.target);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  sun.castShadow=true;
  const extent=city?18:32,res=coarse?512:1024;
  Object.assign(sun.shadow.camera,{left:-extent,right:extent,bottom:-extent,top:extent,near:.1,far:123});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(res,res);
  sun.shadow.normalBias=.023;sun.shadow.bias=-.00034;sun.shadow.radius=1.48;
  const axis=sun.position.clone().normalize().multiplyScalar(62);
  function keyAt(x,z){
    sun.target.position.set(Math.round(x*4)/4,0,Math.round(z*4)/4);
    sun.position.copy(sun.target.position).add(axis);
  }
  keyAt(-5,-27);
  scene.userData.rainLight=sun;

  // A small custom studio environment places long soft reflections in metal.
  const env=new T.Scene();env.background=new T.Color(0x4b637c);
  for(const [x,y,z,k] of [[-5,3,-1,4],[6,5,3,2.4],[0,7,-5,5],[0,4,8,1.7]]){
    const panel=new T.Mesh(new T.PlaneGeometry(9,1.7),new T.MeshBasicMaterial({color:new T.Color(0xbddcfb).multiplyScalar(k)}));
    panel.position.set(x,y,z);panel.lookAt(0,0,0);env.add(panel);
  }
  const gen=new T.PMREMGenerator(renderer);
  scene.environment=gen.fromScene(env,.04,.1,30,{size:64}).texture;
  gen.dispose();env.children.forEach(o=>{o.geometry.dispose();o.material.dispose()});
  scene.environmentIntensity=.83;
  const canReflect=renderer.extensions.has('EXT_color_buffer_float');
  if(canReflect){
    const shader={...Reflector.ReflectorShader,uniforms:{...Reflector.ReflectorShader.uniforms,t:{value:0}}};
    shader.vertexShader='varying vec2 p;\n'+shader.vertexShader.replace('vUv =','p=(modelMatrix*vec4(position,1.)).xz; vUv =');
    shader.fragmentShader=`
    varying vec4 vUv; varying vec2 p; uniform sampler2D tDiffuse;uniform float t;
    ${noiseGLSL}
    #include <packing>
    uniform sampler2D shadeDepth;
    uniform mat4 shadeMatrix;
    uniform float shadeStep;
    float shade(vec2 road){
      vec3 q=(shadeMatrix*vec4(road.x,.032,road.y,1.)).xyz;
      float edge=max(abs(q.x-.5),abs(q.y-.5));
      if(edge>.5||q.z<.0||q.z>1.)return 0.;
      float coverage=0.;
      for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
        float d=unpackRGBAToDepth(textureLod(shadeDepth,q.xy+vec2(float(x),float(y))*shadeStep,0.));
        coverage+=smoothstep(.00045,.0014,q.z-d);
      }
      return coverage*(1.-smoothstep(.39,.49,edge))/9.;
    }
    void main(){
      float dist=length(p-cameraPosition.xz);
      // Resolve each patch of tarmac in world units. A grazing pixel can
      // cover dozens of grains, so discard only the unresolved octave.
      vec2 coverageXZ=fwidth(p);
      float footprint=max(coverageXZ.x,coverageXZ.y);
      float grain=.5+(n(p*81.)-.5)*(1.-smoothstep(.004,.021,footprint));
      float wet=smoothstep(.29,.81,n(p*.52)*.5+n(p*1.47)*.27+n(p*3.3)*.13+grain*.1);
      float rough=(n(p*vec2(8.,28.))-.5)*(1.-smoothstep(.019,.103,footprint));
      vec2 cell=floor(p*1.7);
      vec2 jitter=vec2(hash(cell+1.5),hash(cell+3.8))-.5;
      float radial=length(fract(p*1.7)-.5-jitter*.3);
      float phase=fract(t*1.25+hash(floor(p*1.7)));
      float ring=sin(90.*(radial-phase*.34))*max(0.,1.-21.*abs(radial-phase*.34))*(1.-phase)*(1.-smoothstep(.012,.055,footprint));
      vec2 uv=vUv.xy/vUv.w;
      vec2 off=vec2(grain-.5,rough)*vec2(.0024,.014)*(1.06-wet*.89)+.0027*ring;
      vec3 reflected=texture2D(tDiffuse,uv+off).rgb;
      float blur=(1.-wet)*.0048;
      reflected=mix(reflected,(texture2D(tDiffuse,uv+off+vec2(0.,blur)).rgb+
                               texture2D(tDiffuse,uv+off-vec2(0.,blur)).rgb)*.5,.55);
      vec3 road=vec3(.03,.044,.061)*(.62+grain*.38+rough*.14+n(p*3.)*.3);
      road+=vec3(.142,.064,.028)*(1.-smoothstep(0.,12.,length((p-vec2(-15.,-27.))*vec2(.7,1.))));
      vec2 seam=abs(fract(p/vec2(5.7,4.1))-.5);
      float seamWidth=max(.005,footprint*.11);
      road*=1.-.2*(1.-smoothstep(0.,seamWidth,min(seam.x,seam.y)))*(.005/seamWidth);
      float f=1.-clamp(cameraPosition.y/max(dist,.1),0.,1.);
      // Capillary waves on the standing water redistribute the reflected sky.
      float flow=sin(12.*p.x+8.*p.y+t*1.8)+sin(9.*p.y-t*1.17)+.48*sin(23.*p.x+4.*rough);
      float pools=smoothstep(.57,.85,wet);
      float glints=pow(max(0.,1.-abs(flow)),5.)*pools*(1.-smoothstep(9.,34.,dist))*(1.-smoothstep(.024,.13,footprint));
      float fresnel=pow(f,4.);
      vec3 outCol=mix(road,reflected*.92,.06+f*f*(.23+.44*wet)+.08*fresnel);
      outCol+=glints*(vec3(.006,.009,.011)+.18*reflected);

      outCol*=1.-.38*shade(p);
      gl_FragColor=vec4(mix(outCol,vec3(.0319,.0802,.1499),smoothstep(42.,169.,dist)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
    const ground=new Reflector(new T.PlaneGeometry(505,505),{shader,textureWidth:coarse?512:1024,textureHeight:coarse?320:576,multisample:0,clipBias:.002});
    const u=ground.material.uniforms;
    u.shadeDepth={value:null};u.shadeMatrix={value:sun.shadow.matrix};u.shadeStep={value:1.14/res};
    const reflect=ground.onBeforeRender;
    ground.onBeforeRender=function(...args){
      reflect.apply(this,args);
      u.shadeDepth.value=sun.shadow.map?.texture||null;
    };
    ground.rotation.x=-Math.PI/2;ground.position.z=city?0:-35;scene.add(ground);sky.userData.road=ground;
  }else{
    const road=new T.Mesh(new T.PlaneGeometry(505,505),new T.MeshStandardMaterial({color:0x394752,roughness:.31,metalness:.4}));
    road.receiveShadow=true;road.rotation.x=-Math.PI/2;road.position.z=city?0:-35;scene.add(road);
  }
  const count=coarse?1550:3600;
  const geo=new T.BufferGeometry(),pos=new Float32Array(count*6),drops=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    const x=(Math.random()-.5)*40,y=Math.random()*21,z=7-Math.random()*68;
    pos.set([x,y,z,x+.036,y-.38,z+.02],i*6);drops.set([0,1],i*2);
  }
  geo.setAttribute('position',new T.BufferAttribute(pos,3));
  geo.setAttribute('end',new T.BufferAttribute(drops,1));
  const rain=new T.LineSegments(geo,new T.ShaderMaterial({
    uniforms:{t:{value:0},speed:{value:1}},depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    vertexShader:`uniform float t,speed; attribute float end;varying float a;
    void main(){vec3 v=position; v.y=mod(v.y+.38*end-t*14.,21.)-.38*end;v.x+=sin(v.z+t)*.15;v.y+=end*.32*(1.-speed);v.x-=end*.032*(1.-speed);
    a=smoothstep(.71,2.2,distance(v+modelMatrix[3].xyz,cameraPosition))*(.04+end*.14)*smoothstep(.0,.45,v.y)*(1.-smoothstep(18.,20.,v.y))*clamp(20./distance(v+modelMatrix[3].xyz,cameraPosition),0.,1.);
    ${city?'':`vec2 rel=v.xz+vec2(19.6,32.9);
      if(v.y<4.18 && abs(dot(rel,vec2(.696,-.718)))<3.98 && dot(rel,vec2(.718,.696))<7.42) a=0.;`}
    gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);}`,
    fragmentShader:`varying float a;void main(){gl_FragColor=vec4(.64,.85,1.,a);}`}));
  rain.frustumCulled=false;scene.add(rain);
  // During bullet time the same rain heads refract the high lights. Their
  // world-space clock already follows the projectile's time scale.
  const beads=new T.BufferGeometry();
  beads.setAttribute('position',new T.InterleavedBufferAttribute(new T.InterleavedBuffer(pos,6),3,0));
  const droplets=new T.Points(beads,new T.ShaderMaterial({
    uniforms:rain.material.uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`uniform float t,speed;varying float glow;
      void main(){
        vec3 v=position;v.y=mod(v.y-t*14.,21.);v.x+=sin(v.z+t)*.15;
        float d=length(v-cameraPosition);
        glow=(1.-speed)*smoothstep(.35,.88,d)*(1.-smoothstep(4.,13.,d))*smoothstep(0.,.2,v.y);
        glow*=.59+.31*sin(53.*v.x+v.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
        gl_PointSize=clamp(15./d,1.9,19.);
      }`,
    fragmentShader:`varying float glow;
      void main(){
        vec2 uv=(gl_PointCoord-.5)*vec2(2.7,2.);
        float rim=exp(-100.*pow(abs(length(uv)-.72),2.))*.4;
        float spark=exp(-13.*dot(uv+vec2(.24,.36),uv+vec2(.24,.36)));
        gl_FragColor=vec4(.7,.88,1.,glow*(rim+spark));
      }`
  }));
  droplets.frustumCulled=false;scene.add(droplets);
  if(city){
    scene.fog.density=.013;
    return (t,target)=>{
      keyAt(target.x,target.z);
      rain.position.set(target.x,0,target.z+26);
      clock.value=rain.material.uniforms.t.value=t;droplets.visible=false;
      sun.intensity=1.38+Math.pow(Math.max(0,Math.sin(t*.75)),99);
      if(canReflect)sky.userData.road.material.uniforms.t.value=t;
    }
  }
  const tex=document.createElement('canvas');tex.width=tex.height=128;const c=tex.getContext('2d');
  const grad=c.createRadialGradient(64,64,0,64,64,64);for(const [p,v] of [[0,1],[.1,.8],[.4,.31],[1,0]])grad.addColorStop(p,'rgba(255,255,255,'+v+')');
  c.fillStyle=grad;c.fillRect(0,0,128,128);const fade=new T.CanvasTexture(tex);
  function bloom(x,y,z,w,rgb,opacity){
    const s=new T.Sprite(new T.SpriteMaterial({map:fade,color:rgb,blending:T.AdditiveBlending,transparent:true,opacity,depthWrite:false}));
    s.position.set(x,y,z);s.scale.set(w,w,1);scene.add(s);return s
  }
  const halos=[[0,-14],[5,-31],[0,-50]].map(([x,z])=>bloom(x,3.29,z+1.12,2.3,0x28aaff,.68));

  bloom(-13.2,3.65,-26,12,0xff9236,.44);
  // Bands of drifting spray at road level, thin enough to read silhouettes.
  const veil=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time:clock},
    vertexShader:`varying vec3 world;varying vec2 tex;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;tex=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`varying vec3 world;varying vec2 tex;uniform float time;
      ${noiseGLSL}
      void main(){
        vec2 p=world.xy*vec2(.12,.29)+world.z*.27;
        float b=n(p-vec2(time*.19,0.))*.65+n(p*2.82-vec2(time*.28,.04*time))*.35;
        float edge=smoothstep(0.,.23,min(tex.x,1.-tex.x));
        float height=smoothstep(.0,.18,tex.y)*(1.-smoothstep(.18,1.,tex.y));
        gl_FragColor=vec4(.31,.49,.64,b*b*edge*height*.61);
      }`
  });
  const curtain=new T.PlaneGeometry(1,1);
  for(const [x,z,w,h,yaw] of [[-2,-64,50,7,.1],[8,-89,62,20,-.16],[-14,-44,21,4,.44],[14,-30,19,3,-.33]]){
    const layer=new T.Mesh(curtain,veil);layer.position.set(x,h*.48,z);layer.scale.set(w,h,1);layer.rotation.y=yaw;scene.add(layer);
  }
  const shadow=new T.MeshBasicMaterial({map:fade,color:0x020610,transparent:true,depthWrite:false,opacity:.97});
  const plane=new T.PlaneGeometry(1,1);
  for(const {x,z,yaw,length} of motorPool){
     const cm=new T.Mesh(plane,shadow);
     cm.rotation.set(-Math.PI/2,yaw,0,'YXZ');
     cm.scale.set(length*1.4,length*.54,1);cm.position.set(x,.036,z);
     cm.name='Evacuation';scene.add(cm);
  }
  const contacts=[],sole=new T.Vector3();
  for(const {x,z} of cores){
    const group=new T.Group();scene.add(group);contacts.push(group);group.position.set(x,0,z);
    for(const i of [0,-1,1]){
      const m=new T.Mesh(plane,i?shadow.clone():shadow);m.rotation.x=-Math.PI/2;m.scale.set(i?1.8:5,i?2.6:4,1);m.position.set(i*.51,.025,.2);group.add(m);
    }
    const fallen=new T.Mesh(plane,shadow.clone());fallen.visible=false;
    fallen.rotation.x=-Math.PI/2;fallen.scale.set(6.1,2.75,1);group.add(fallen);
  }
  return (t,hits,sentries,speed=1)=>{
    rain.material.uniforms.speed.value=speed;
    sentries?.forEach(({actor,rig,delay},i)=>{
      contacts[i].position.set(cores[i].x,0,cores[i].z-.5);contacts[i].visible=actor.visible;
      // Chest contact follows the core through a knockdown. Project each
      // articulated ankle independently so shadows stay under planted feet.
      rig?.legs.forEach(({foot},j)=>{
        const pad=contacts[i].children[j+1];
        foot.getWorldPosition(sole);
        const lift=Math.max(0,sole.y-actor.scale.y*foot.userData.bind.y);
        pad.position.set(sole.x-contacts[i].position.x,.024,sole.z-contacts[i].position.z+.09);
        pad.material.opacity=.98/(1+3*lift);
        pad.scale.set(1.56+lift,2.16+lift,1);
      });
      const fallen=contacts[i].children[3];
      fallen.visible=hits>i&&delay>.24;
      if(fallen.visible){
        rig.hips.getWorldPosition(sole);
        fallen.position.set(sole.x-contacts[i].position.x,.019,sole.z-contacts[i].position.z);
        fallen.material.opacity=.97*T.MathUtils.smoothstep(delay,.24,.82);
      }
      halos[i].position.copy(cores[i]);halos[i].position.z+=.16;
    });
    rain.material.uniforms.t.value=clock.value=t;droplets.visible=speed<.8;
    const flash=Math.pow(Math.max(0,Math.sin(t*.83-1)),78);
    sun.intensity=2.4+flash*(.6+.4*Math.cos(37*t));
    if(canReflect)sky.userData.road.material.uniforms.t.value=t;
    halos.forEach((o,i)=>{o.visible=hits<=i;o.material.opacity=.68*(sentries?.[i].actor.userData.awake??1)});
  };
}
