import * as T from 'three'
import {cores} from './flight.js'
import {ignitionAssets,bindDamage} from './impactSurface.js'

// One draw per camera for the entire event. A segment is a camera-facing
// strip from a to b. A puff uses the same quad, centered on a, with a spin.
const vertexShader = `
  attribute vec4 a, b, tint, style;
  varying vec2 st;
  varying vec4 ink;
  varying vec3 fx;
  void main() {
    vec3 p = (modelViewMatrix * vec4(a.xyz, 1.)).xyz;
    vec2 xy = position.xy;
    if (style.x > 7.5) {
      p=(modelViewMatrix*vec4(a.xyz+vec3(xy.x*a.w,0.,xy.y*b.w),1.)).xyz;
    } else if (style.x < .5 || (style.x > 3.5 && style.x < 6.5)) {
      vec3 q = (modelViewMatrix * vec4(b.xyz, 1.)).xyz;
      vec2 d = q.xy * (-p.z) - p.xy * (-q.z);
      vec2 axis = d / max(length(d), .00001);
      p = mix(p, q, xy.x * .5 + .5);
      p.xy += a.w * (vec2(-axis.y,axis.x)*xy.y + axis*xy.x*style.w);
    } else {
      float s = sin(style.z), c = cos(style.z);
      p.xy += mat2(c,s,-s,c) * (xy * vec2(a.w,b.w));
    }
    st = xy;
    ink = vec4(tint.rgb, tint.a*smoothstep(style.y*.25,style.y,-p.z));
    fx = vec3(style.x,style.z,b.w);
    gl_Position = projectionMatrix * vec4(p,1.);
  }
`
const fragmentShader = `
  uniform sampler2D jet;
  varying vec2 st;
  varying vec4 ink;
  varying vec3 fx;
  float hash(vec2 p) {
    vec3 h = fract(p.xyx*vec3(.1031,.11369,.13787));
    h += dot(h,h.yzx+19.19);
    return fract((h.x+h.y)*h.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
               mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }
  float gas(float frame) {
    vec2 tile=vec2(mod(frame,4.),floor(frame*.25));
    return texture2D(jet,(64.*tile+vec2(.5)+(st*.5+.5)*63.)/256.).r;
  }
  void main() {
    float kind = fx.x, d = abs(st.y), r2 = dot(st,st), x = st.x*.5+.5;
    float power;
    vec3 rgb = ink.rgb;
    if (kind < .5) {
      // A hot head with a tapering streak behind it.
      power = (exp(-d*d*32.) + .21*exp(-d*d*4.)) * x * (1.-smoothstep(.85,1.,x));
    } else if (kind < 1.5) {
      power = exp(-5.*r2)*.52 + exp(-29.*r2)*.48;
    } else if (kind > 7.5) {
      // An elongated hot scrape through the wet surface. All other quads
      // contribute light only. This one also attenuates the reflection.
      float grain=noise(st*74.);
      float r=sqrt(r2)+.23*noise(st*6.)+.14*grain;
      float soot=ink.a*(1.-smoothstep(.43,1.,r))*(.6+.4*grain);
      float ember=(1.-smoothstep(.02,.11,abs(r-.47)))*grain*exp(-fx.y*8.);
      gl_FragColor=vec4(vec3(.006,.005,.003)*soot+rgb*ember,soot);
      return;
    } else if (kind > 6.5) {
      float radius=sqrt(r2)+.009*noise(21.*st+fx.y);
      power=(1.-smoothstep(.001,.023,abs(radius-.78)))*smoothstep(.27,.87,noise(st*8.));
    } else if (kind > 5.5) {
      float t=clamp(fx.y,0.,15.);
      float density=mix(gas(floor(t)),gas(min(15.,floor(t)+1.)),fract(t));
      power=smoothstep(.045,.73,density)*(.46+.8*density);
      rgb=mix(rgb*vec3(1.35,.59,.31),vec3(1.85,1.12,.43),smoothstep(.32,.79,density));
    } else if (kind < 2.5) {
      vec2 p=st*2.28+fx.y;
      float f=noise(p)*.55+noise(2.8*p)*.3+noise(6.7*p)*.15;
      power=(1.-smoothstep(.0,1.,r2))*smoothstep(.20,.74,f);
    } else if (kind < 3.5) {
      // Spinning metal fragments catch light on only one facet.
      power = 1.-smoothstep(.73,1.,abs(st.x+.22*st.y)+abs(st.y));
      rgb *= st.y < .24*st.x ? .43 : 1.;
    } else {
      power = exp(-d*d*64.) + .21*exp(-d*d*4.);
    }
    gl_FragColor = vec4(rgb*ink.a*power,0.);
  }
`

export function impacts(scene, coarse) {
  const geometry = new T.InstancedBufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(
    [-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3))
  geometry.setIndex([0,1,2,0,2,3])
  const data = new Float32Array(16 * 288)
  const buffer = new T.InstancedInterleavedBuffer(data,16).setUsage(T.DynamicDrawUsage)
  for (const [i,name] of ['a','b','tint','style'].entries()) {
    geometry.setAttribute(name,new T.InterleavedBufferAttribute(buffer,4,i*4))
  }
  const {texture,noise}=ignitionAssets()
  const material = new T.ShaderMaterial({
    vertexShader, fragmentShader, transparent:true,
    uniforms:{jet:{value:texture}},
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
    toneMapped:false, depthWrite:false, side:T.DoubleSide, forceSinglePass:true
  })
  const batch = new T.Mesh(geometry,material)
  const light = new T.PointLight(0xffb366,0,3,1.8)
  batch.frustumCulled = false
  batch.renderOrder = 2
  geometry.instanceCount = 0
  scene.add(light,batch)

  // Keep the light count fixed. Warm the shared shader behind the title,
  // then remove the empty batch from subsequent render lists.
  let warm = false, active = false, core = false, t = 0, at = 0
  let sentries=[], hits=0, collision='', charging=false
  const anchor=new T.Vector3(), inverse=new T.Quaternion()
  batch.onAfterRender = () => {
    warm = true
    if (!active) batch.visible = false
  }
  const motes = Array.from({length:coarse ? 43 : 83},(_,i)=>{
    const angle = i*2.39996 + Math.random()*.45
    return { x:Math.cos(angle), y:Math.sin(angle), z:Math.random()-.36,
      speed:.45+Math.random(), seed:Math.random(), spin:(Math.random()-.5)*18 }
  })
  const orange = [1,.32,.045], gold = [1,.72,.27], frost = [.24,.82,1]
  const cobalt = [.034,.33,1], plasma = [.49,.94,1], vapor = [.53,.64,.78]
  function quad(kind, color, alpha, x,y,z, w,h, spin=0, x2=0,y2=0,z2=0) {
    data[at++]=x; data[at++]=y; data[at++]=z; data[at++]=w
    data[at++]=x2; data[at++]=y2; data[at++]=z2; data[at++]=h
    data[at++]=color[0]; data[at++]=color[1]; data[at++]=color[2]; data[at++]=alpha
    data[at++]=kind; data[at++]=core ? 1.48 : .44; data[at++]=spin; data[at++]=kind===4 ? .13 : 0
  }
  const fade = (start,end) => 1-T.MathUtils.smoothstep(t,start,end)

  // Take the curl of a scalar noise potential. Offset samples by age
  // rather than the frame number so the eddies are smooth at any rate.
  function vaporPuff(m,alpha,x,y,z,size,age) {
    const u=m.spin+age*2.4, v=m.seed*19-age*1.7
    const dx=(noise(u,v+.1)-noise(u,v-.1))*5
    const dy=(noise(u-.1,v)-noise(u+.1,v))*5
    quad(2,vapor,alpha,x+size*.48*dx,y+size*.48*dy,z,
      size,size*.78,m.spin+age*m.speed*1.9)
  }

  function muzzle() {
    const flash = fade(.035,.158)
    const plume = .78*fade(.12,.54)
    const reach = .085+.16*(1-Math.exp(-t*22))
    light.intensity = flash*2.25 + plume*.15
    if (flash > 0) {
      quad(6,orange,flash*1.33,0,0,0,.061,0,t*94, .008,.003,reach)
      quad(1,orange,.48*flash,0,0,.075,.29,.24)
      quad(1,gold,.68*flash,0,0,.057,.105,.083)
      quad(1,gold,.22*flash,0,0,.058,.44,.006)
      for (let i=0;i<5;i++) {
        const m=motes[i]
        quad(6,orange,.42*flash,0,0,.014,.012+.009*m.seed,0,t*73+m.seed*3,
          m.x*.065,m.y*.065,.052+.082*m.speed)
      }
    }
    for (let i=0;i<(coarse?6:10);i++) {
      const m=motes[i], r=.019+t*.25, size=.046+t*.32
      const x=m.x*r+.084*t*t, y=m.y*r+.27*t*t, z=.044+m.speed*(.048+t*.43)
      vaporPuff(m,.105*plume,x,y,z,size,t)
      if (flash>0) quad(2,orange,.177*flash,x,y,z,size,size*.9,m.spin+t*m.speed)
    }
  }
  function surge() {
    // Electrical paths follow the falling power supply, but the pressure
    // front, shrapnel and initial flash stay at the point of entry.
    anchor.copy(cores[hits-1]).sub(batch.position).applyQuaternion(inverse)
    const cx=anchor.x, cy=anchor.y, cz=anchor.z-.075
    const burn = fade(.018,.17)
    const size=.22+2.48*(1-Math.exp(-7*t))
    if(t<.32)quad(7,plasma,.135*fade(.019,.32),0,0,0,size,size,t*3)

    light.intensity = 7.3*burn + fade(.07,.34)*1.6
    light.position.copy(cores[hits-1]);light.position.z+=.42
    if(burn>0){
      quad(1,cobalt,.51*burn,0,0,-.17,1.37,1.16)
      quad(1,gold,1.38*fade(0,.089),0,0,-.16,.41,.32)
      quad(1,plasma,.66*burn,cx,cy,cz,.48,.36)
      quad(1,frost,.39*burn,cx,cy,cz,1.72,.028)
    }
    for (let i=0;i<(coarse?5:9);i++) {
      const m=motes[i], r=.08+.55*t, size=.11+t*.42
      const vent=T.MathUtils.smoothstep(t,.045,.19)*fade(.28,.82)
      if(vent>0)vaporPuff(m,.18*vent,cx+m.x*r,cy+m.y*r+t*.42,cz-.08-t*.33,size,t)
      const charge = fade(.042+m.seed*.12,.31) * (.75+.24*Math.sin(t*75+m.spin))
      if (charge <= 0) continue
      let x = cx+m.x*.081, y = cy+m.y*.081, z = cz
      const reach = (.35+.33*m.speed)*(1-Math.exp(-(t+.038)*19))
      const jitter=Math.floor(t*22+m.seed)*1.82
      for (let j=1;j<=8;j++) {
        const u=j/8, bend=Math.sin(j*4.4+m.spin+jitter)*.042+Math.sin(j*7.5+m.seed*33)*.048
        const dx=cx+m.x*u*reach-m.y*bend, dy=cy+m.y*u*reach+m.x*bend, dz=z-.012*m.speed
        quad(4,plasma,charge*(1.83-1.38*u),x,y,z,.025-.012*u,0,0,dx,dy,dz)
        if(j===4&&i%2===0){
          let bx=dx,by=dy
          for(let k=1;k<=4;k++){
            const drift=.042*k,along=.027*k+.029*Math.sin(4*k+jitter)
            const nx=dx+m.y*drift+m.x*along,ny=dy-m.x*drift+m.y*along
            quad(4,frost,charge*(1.1-.18*k),bx,by,dz,.013,0,0,nx,ny,dz)
            bx=nx;by=ny
          }
        }
        x=dx; y=dy; z=dz
      }
    }
  }
  function ricochet(){
    const floor=collision==='ground', flash=fade(.012,.128)
    light.intensity=flash*4
    if(floor)quad(8,orange,.95,0,.016,.21,.31,.79,t)
    if(flash>0){
      quad(1,orange,.93*flash,0,.08,0,.86,.46)
      quad(1,gold,1.74*flash,0,.053,0,.31,.21)
    }
    for(let i=0;i<(coarse?24:47);i++){
      const m=motes[i], life=.26+.23*m.seed
      if(t>=life)continue
      const a=fade(.04,life), travel=m.speed*(1-Math.exp(-4*t))
      const x=m.x*travel*1.24
      const vy=floor?.88+2.67*m.seed:m.y*4
      const y=.024+vy*t-4.9*t*t
      const z=floor?(.4+1.47*m.seed)*travel:-travel*(.41+m.seed)
      const prev=Math.max(t-.024,0), ratio=prev/(t+.001)
      const py=.024+vy*prev-4.9*prev*prev
      if(floor&&y<0)continue
      quad(0,i%4?gold:orange,a*2,x*ratio,py,z*ratio,.014,0,0,x,y,z)
      if(i<8)vaporPuff(m,.24*a,x*.26,.07+t*m.speed,z*.31,.11+t*.66,t)
    }
  }
  function draw() {
    at = 0
    if (collision) ricochet()
    else if (core) surge()
    else muzzle()
    const count = collision ? 0 : core ? motes.length : coarse ? 16 : 32
    for (let i=0;i<count;i++) {
      const m=motes[i], time=t-m.seed*(core?.048:.023)
      if (time<=0) continue
      const life=core ? .37+m.speed*.31 : .16+m.speed*.18
      const a=1-T.MathUtils.smoothstep(time,life*.24,life)
      if (a<=0) continue
      // Fast initial kick, followed by suspended debris in a crosswind.
      const distance=(1-Math.exp(-time*3.7))*m.speed
      const radius=(core ? 1.44 : .181)*distance
      const x=m.x*radius + time*time*(core?.36:.12)
      const y=m.y*radius - time*time*(core?1.08:.27)
      const z=core ? -.16 + m.z*distance*1.82 : .032 + distance*(.38+.31*m.z)
      const color=core ? (i%3===0 ? gold : i%5===0 ? orange : plasma) : (i%3===0 ? gold : orange)
      if (core && i%4===0) {
        const width=.015+m.seed*.036
        quad(3,color,a*(.57+.42*Math.sin(m.spin*3+t*28)),x,y,z,width,width*.34,m.spin*(t+1))
        quad(1,color,a*.24,x,y,z,width*1.9,width*1.9)
      } else {
        const tail=Math.min(.83,.022/(time+.002))
        quad(0,color,a*1.64, x-m.x*radius*tail,y-(m.y*radius-time*time)*tail,z-(z+(core?.16:-.032))*tail,
          core ? .014+.011*m.seed : .0037,0,0,x,y,z)
      }
    }
    geometry.instanceCount = at/16
    buffer.needsUpdate = true
  }
  const aim = new T.Vector3()
  function burst(pos,dir,hit,contact='') {
    core=hit
    collision=contact
    charging=false
    if(core)hits++
    t=0
    batch.position.copy(pos)
    if(contact==='ground')batch.position.y=0
    if(contact==='barrier'){
      // The collision volume includes a small allowance for the projectile's
      // radius at the right end of the rail. Keep its flash on the steel.
      batch.position.x=Math.min(pos.x,-.20)
      batch.position.z=-22.50
    }
    if(contact)batch.rotation.set(0,Math.atan2(dir.x,dir.z),0)
    else batch.lookAt(aim.copy(batch.position).add(dir))
    inverse.copy(batch.quaternion).invert()
    active=batch.visible=true
    light.color.setHex(core ? 0x239fff : 0xffae54)
    light.position.copy(batch.position).addScaledVector(dir,core || contact ? -.38 : .17)
    light.distance=core ? 4.6 : 2.3
    draw()
  }
  function sleep() {
    charging=active=false
    light.intensity=geometry.instanceCount=0
    batch.visible=!warm
  }
  function reset(){
    sleep()
    hits=0
    for(const s of sentries)s.actor.userData.impactAge.value=-1
  }
  function anticipate(flight){
    const target=flight&&cores[flight.hits]
    if(!target||target.distanceToSquared(flight.pos)>4){
      if(charging)sleep()
      return
    }
    const ramp=1-T.MathUtils.smoothstep(target.distanceTo(flight.pos),.14,2)
    charging=true
    light.color.setHex(0x72dbff)
    light.distance=1.72
    light.position.copy(target);light.position.z+=.35
    light.intensity=ramp*(.72+.17*Math.sin(57*flight.age))
  }
  return {
    reset,
    bind(guards){sentries=guards;bindDamage(guards)},
    fire(pos,dir){ burst(pos,dir,false) },
    hit(pos,dir){ burst(pos,dir,true) },
    strike(pos,dir,contact){burst(pos,dir,false,contact)},
    update(dt,flight) {
      for(let i=0;i<hits&&i<sentries.length;i++){
        const s=sentries[i]
        s.actor.userData.impactAge.value=s.delay
      }
      if (!active) return anticipate(flight)
      t+=dt
      if (t >= (core ? .84 : .55)) sleep()
      else draw()
    }
  }
}
