import * as T from 'three'

// Sixteen time samples of a venting jet. Bake the turbulent density field once
// and interpolate adjacent tiles in the particle shader, even during slow motion.
export function ignitionAssets() {
  const tile=64, width=4*tile
  const pixels=new Uint8Array(width*width), field=new Float32Array(128*128)
  let seed=1327
  for(let i=0;i<field.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    field[i]=seed/4294967296
  }
  function noise(x,y){
    const i=Math.floor(x), j=Math.floor(y)
    let u=x-i, v=y-j
    u*=u*(3-2*u); v*=v*(3-2*v)
    const a=i&127, b=(i+1)&127, c=(j&127)*128, d=((j+1)&127)*128
    return (1-v)*((1-u)*field[c+a]+u*field[c+b])+v*((1-u)*field[d+a]+u*field[d+b])
  }
  for(let f=0;f<16;f++){
    const t=f/15, offset=(f%4)*tile+(f>>2)*tile*width
    for(let j=0;j<tile;j++)for(let i=0;i<tile;i++){
      const x=i/(tile-1), y=2*j/(tile-1)-1
      const u=x*4-4.8*t, v=y*3
      // Advect the small eddies along the barrel, and let the leading edge fray.
      const a=u+1.6*noise(u*.83,v*.69), b=v+1.7*noise(v*.78,u*.61)
      const gas=.52*noise(a,b)+.29*noise(2.3*a,2.3*b)+.19*noise(6*a,6*b)
      const diameter=.075+.61*T.MathUtils.smoothstep(x,0,.47)
      const envelope=diameter*(1-T.MathUtils.smoothstep(x,.43,1))
      const edge=envelope*(.01+1.83*gas)-Math.abs(y+.22*(gas-.5))
      const burn=T.MathUtils.smoothstep(edge-.35*t*t*x,-.14,.43)
      pixels[offset+j*width+i]=255*burn*(1-T.MathUtils.smoothstep(x,.64,1))*Math.min(1,.2+gas)
    }
  }
  const texture=new T.DataTexture(pixels,width,width,T.RedFormat)
  texture.minFilter=texture.magFilter=T.LinearFilter
  texture.needsUpdate=true
  return {texture,noise}
}

// Read the unskinned surface coordinates so the coolant and char travel with
// the exact plate, including its bevels and apertures, through the knockdown.
export function bindDamage(sentries) {
  for(const {surface,actor} of sentries) {
    const age={value:-1}
    actor.userData.impactAge=age
    for(const material of surface) {
      const previous=material.onBeforeCompile
      material.onBeforeCompile=function(shader,renderer){
        previous.call(this,shader,renderer)
        shader.uniforms.impactAge=age
        shader.vertexShader='varying vec3 plate;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\nplate=(position-vec3(-.007,.803,.067))*4.22;')
        shader.fragmentShader=`
          varying vec3 plate;
          uniform float impactAge;
          float grit(vec2 q) {
            vec3 v=fract(q.xyx*vec3(.1031,.1030,.0973));
            v+=dot(v,v.yzx+33.33);
            return fract((v.x+v.y)*v.z);
          }
          float dust(vec2 p){
            vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
            return mix(mix(grit(i),grit(i+vec2(1,0)),f.x),
                       mix(grit(i+vec2(0,1)),grit(i+1.),f.x),f.y);
          }
          `+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          if (impactAge>=0. && dot(plate,plate)<.49) {
            vec2 xy=plate.xy+plate.z*vec2(.19,-.21);
            float grain=dust(xy*167.);
            float vein=dust(xy*23.+.86*dust(xy*34.));
            float r=length(plate*vec3(1.,1.,.86))+.12*(vein-.5)+.047*(grain-.5);
            float ash=1.-smoothstep(.097,.198,r);
            float reach=.12+.27*smoothstep(.01,.31,impactAge)-.17*smoothstep(.40,1.27,impactAge);
            float spread=(1.-smoothstep(reach-.083,reach,r))*smoothstep(.084,.25,r);
            float crystals=1.-smoothstep(.0,.09,abs(vein-.53));
            float frost=spread*clamp(.08+grain*.41+.27*crystals-.29*vein,0.,1.);
            float heat=(1.-smoothstep(.001,.023,abs(r-.127)))*(1.-smoothstep(.05,.42,impactAge));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.007,.005,.004),ash);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.35,.62,.72),frost);
            roughnessFactor=mix(roughnessFactor,.84,frost+ash*.72);
            metalnessFactor*=1.-max(ash,frost);
            totalEmissiveRadiance+=vec3(2.1,.36,.026)*heat*grain;
            totalEmissiveRadiance+=vec3(.11,.34,.48)*frost*(1.-smoothstep(.26,.8,impactAge));
          }`)
      }
      material.needsUpdate=true
    }
  }
}
