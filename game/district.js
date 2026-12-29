import * as T from 'three';
import {glb} from './cast.js';

// Stock Tripo geometry in three staggered depth bands. Keep their materials
// private so changing the windows here doesn't tint the hero building or buses.
export async function district(scene,clock,coarse) {
  const [building,bus,gate]=await Promise.all(['shelter','coach','barricade'].map(glb));
  const q=new T.Object3D();
  const sparks=[];
  function field(asset,placements,shade,windows=false){
    asset.updateMatrixWorld(true);
    asset.traverse(m=>{
      if(!m.isMesh)return;
      const mat=m.material.clone();
      mat.color.setScalar(shade);mat.roughness=.85;
      if(windows){
        // Use the cyan glass in the original albedo as the light mask. Each
        // bank is independently occupied, leaving most of the compound dark.
        mat.onBeforeCompile=s=>{
          s.vertexShader='varying vec3 world;\n'+s.vertexShader.replace('#include <project_vertex>',
            '#include <project_vertex>\nworld=(modelMatrix*vec4(transformed,1.)).xyz;');
          s.fragmentShader='varying vec3 world;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`
            #include <emissivemap_fragment>
            float glass=smoothstep(.002,.011,diffuseColor.b-diffuseColor.r)
                      *smoothstep(.002,.009,diffuseColor.g-diffuseColor.r);
            vec2 addr=floor(world.xz*.32);
            float on=fract(sin(dot(addr,vec2(4.217,9.344)))*2232.);
            float blinds=.68+.32*smoothstep(.27,.56,fract(world.y*1.6));
            float mottling=clamp(diffuseColor.g*83.,.22,1.3);
            totalEmissiveRadiance+=glass*step(.53,on)*mix(vec3(.08,.24,.46),vec3(.81,.345,.072),step(.80,on))*blinds*mottling;
          `);
        };
      }
      // Individually culled meshes share one geometry and material. The
      // reflection camera sees a different subset of the compound.
      const lamps=[];
      if(asset===gate){
        const points=m.geometry.attributes.position;
        for(const side of [-1,1]){
          const box=new T.Box3(),point=new T.Vector3();
          for(let i=0;i<points.count;i++){
            point.fromBufferAttribute(points,i).applyMatrix4(m.matrixWorld);
            if(point.y>.40 && point.z*side>0)box.expandByPoint(point);
          }
          if(!box.isEmpty())lamps.push(box.getCenter(new T.Vector3()));
        }
      }
      for(const [x,z,turn,w,h=w,d=w,y=-.08] of placements){
        q.position.set(x,y,z);q.rotation.y=turn;q.scale.set(w,h,d);q.updateMatrix();
        const mesh=new T.Mesh(m.geometry,mat);
        mesh.matrixAutoUpdate=false;
        mesh.matrix.multiplyMatrices(q.matrix,m.matrixWorld);
        scene.add(mesh);
        for(const bulb of lamps){
          const v=bulb.clone().applyMatrix4(q.matrix);
          sparks.push([v.x,v.y,v.z+.17,0xff9b34,2.4,2]);
        }
      }
    });
  }
  const buildings=[
    [36,-30,1.57,21,19,25],[-37,-8,-.46,19,14,28],
    [-42,-61,-.08,22,31,29],[53,-74,-.32,31,23,38],
    [-24,-98,1.31,30,20,34],[19,-115,-1.54,26,24,22],
    [39,-117,-.12,29,15,30],[-18,-163,-.48,36,29,42],
    [-64,-124,.48,41,52,38],[74,-145,1.64,33,63,41],
    [43,12,1.12,33,27,32],[-17,54,-.51,35,19,29],[22,78,-1.3,31,24,34],
  ];
  // Reverse angle from the sniper roof looks west across the motor pool.
  // Stagger these blocks so the gaps stay filled as the lens pans south.
  const west=[
    [-50,29,-.18,24,15,26],[-76,12,1.16,29,22,31],
    [-62,63,-.77,32,24,27],[-95,40,.24,27,36,32],
    [-70,-27,.33,31,19,36],
  ];
  field(building,[...(coarse?buildings.slice(0,8):buildings),...west],.22,true);
  field(bus,[
    [-12.8,-49.7,1.11,11.7],[6.4,-79.1,-1.94,11.7],
    [-5.5,-87.1,1.78,11.7],[30,-52.6,-.99,11.7],
    [-21,2.6,.96,11.7],[14,10.5,2.89,11.7],
  ],.19);
  field(gate,[
    [-5.5,-67.3,-1.72,5.8,5.1,9.4],[6.3,-67.7,-1.36,5.8,5.1,9.6],
    [-11.7,-55,1.76,5,4.7,6.9],[-10,-13.4,.1,5,5,9.8],
    [24,-25,.11,5,6,10],[23,-36.6,-.13,5,6,11],
  ],.48);

  // A soft cone of illuminated rain below the watch platforms. These
  // are light volumes, independent of the sky and anchored to the roofs.
  const beams=[
    [-13,9.6,-58.6, 7,-9.6,5],[15.8,8.4,-62.5,-4,-8.4,6],
    [29,11,-34,-13,-11,-3],[-9,13.3,-95,11,-13.3,4],
  ];
  const shape=new T.ConeGeometry(1,1,16,1,true);
  shape.translate(0,-.5,0);
  const shader=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{time:clock},
    vertexShader:`
      varying vec3 vNormalW,vRay; varying float radius;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        vNormalW=normalMatrix*normal;vRay=-v.xyz;
        radius=-position.y;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec3 vNormalW,vRay; varying float radius;
      uniform float time;
      void main(){
        float facing=max(0.,dot(normalize(vNormalW),normalize(vRay)));
        float radial=facing*facing;
        float rays=1.+.13*sin(radius*31.-time*4.);
        float alpha=radial*rays*.16*pow(max(0.,1.-radius*.78),2.);
        gl_FragColor=vec4(.45,.74,1.,alpha);
      }`
  });
  const down=new T.Vector3(0,-1,0);
  for(const [x,y,z,dx,dy,dz] of beams){
    const beam=new T.Mesh(shape,shader);
    const dir=new T.Vector3(dx,dy,dz);
    beam.position.set(x,y,z);beam.scale.set(2.9,dir.length(),2.9);
    beam.quaternion.setFromUnitVectors(down,dir.normalize());scene.add(beam);
    sparks.push([x,y,z,0x99deff,7,0],[x,y,z,0xc2efff,1.8,0]);
  }
  for(const [x,y,z] of [[18,18,-115],[-42,24,-61],[36,14,-30],[-21,15,-98],[52,17,-74],[-17,22,-163]]){
    sparks.push([x,y,z,0xff3914,2.4,1]);
  }
  // One pass for the lamps, including independently timed warning lights.
  const geo=new T.BufferGeometry(),colors=[],centers=[],params=[];
  for(const [x,y,z,hex,w,pulse] of sparks){
    centers.push(x,y,z);colors.push(...new T.Color(hex).toArray());params.push(w,pulse);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(centers,3));
  geo.setAttribute('tint',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('power',new T.Float32BufferAttribute(params,2));
  const lights=new T.Points(geo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{time:clock},
    vertexShader:`attribute vec3 tint;attribute vec2 power;uniform float time;
      varying vec3 radiance;varying float spread;
      void main(){
        float phase=.5+.5*cos(position.x+time*4.);
        float pulse=power.y==0.?1.:(power.y<1.5?.16+.84*pow(phase,8.):.69+.31*phase);
        radiance=tint*pulse;spread=power.x;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=clamp(power.x*850./gl_Position.w,4.,144.);
      }`,
    fragmentShader:`varying vec3 radiance;varying float spread;
      void main(){
        float d=length(gl_PointCoord-.5);
        float k=exp(-d*9.)*.65+2.*exp(-d*d*(spread>4.?2400.:420.));
        gl_FragColor=vec4(radiance,k);
      }`
  }));
  scene.add(lights);
}
