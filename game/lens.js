import * as T from 'three';

// The negative is scene-linear. Only surfaces behind the focal range scatter,
// and foreground samples are rejected at silhouettes (hood, visor and round).
export function makeLens(renderer,scene,camera,small){
 const render=(_d,_a,world=scene)=>renderer.render(world,camera);
 if(!renderer.extensions.has('EXT_color_buffer_float'))return render;
 const frame=new T.WebGLRenderTarget(1,1,{
   type:T.HalfFloatType,samples:small?0:2,
   depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
 });
 const screen=new T.Scene(),flat=new T.OrthographicCamera(-1,1,1,-1,0,2);
 const size=new T.Vector2(),focus={value:1},radius={value:new T.Vector2()};
 // Gather bright reflected light at quarter resolution. Alpha carries
 // integrated haze along the same ray, so both share a separable blur.
 const create=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
 const a=create(),b=create();
 const vertexShader=`varying vec2 tex;
   void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}`;
 const stepUV={value:new T.Vector2()},toWorld={value:new T.Matrix4()};
 const shadow={value:null},sun={value:new T.Matrix4()},eye={value:new T.Vector3()};
 const gather=new T.ShaderMaterial({
   depthWrite:false,depthTest:false,vertexShader,uniforms:{
     image:{value:frame.texture},zMap:{value:frame.depthTexture},stepUV,toWorld,shadowTex:shadow,sun,eye},
   fragmentShader:`
    #include <packing>
    varying vec2 tex;
    uniform sampler2D image,zMap,shadowTex;
    uniform vec2 stepUV;
    uniform mat4 toWorld,sun;
    uniform vec3 eye;
    vec3 glow(vec2 p){
      vec3 c=min(texture2D(image,p).rgb,vec3(9.));
      return c*smoothstep(.79,1.86,max(c.r,max(c.g,c.b)));
    }
    void main(){
      vec2 dx=stepUV*.25,dy=dx*vec2(1.,-1.);
      vec3 bright=.25*(glow(tex+dx)+glow(tex-dx)+glow(tex+dy)+glow(tex-dy));
      float z=texture2D(zMap,tex).x;
      vec4 back=toWorld*vec4(2.*vec3(tex,z)-1.,1.);
      vec3 ray=back.xyz/back.w-eye;
      float len=length(ray),reach=min(46.,len);
      vec3 delta=ray*(reach/max(len,.01));
      float light=0.;
      float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      for(int j=0;j<${small?4:8};j++){
        float w=(float(j)+dither)/${small?'4.':'8.'};
        vec3 v=eye+w*delta;
        vec3 q=(sun*vec4(v,1.)).xyz;
        float edge=max(abs(q.x-.5),abs(q.y-.5));
        float open=step(q.z-.0008,unpackRGBAToDepth(texture2D(shadowTex,q.xy)));
        float mist=1.-smoothstep(1.,12.,v.y);
        light+=mist*mix(.47,open,1.-smoothstep(.38,.5,edge));
      }
      gl_FragColor=vec4(bright,light*(reach/${small?'184.':'368.'}));
    }`});
 const blur=new T.ShaderMaterial({
   depthWrite:false,depthTest:false,vertexShader,uniforms:{image:{value:a.texture},stepUV},
   fragmentShader:`varying vec2 tex;uniform sampler2D image;uniform vec2 stepUV;
    void main(){
      vec2 d=1.384615*stepUV,e=3.230769*stepUV;
      gl_FragColor=.227027*texture2D(image,tex)+.316216*(texture2D(image,tex+d)+texture2D(image,tex-d))
         +.070270*(texture2D(image,tex+e)+texture2D(image,tex-e));
    }`});
 const pulse={value:new T.Vector4()},aspect={value:1};
 const filter=new T.ShaderMaterial({
   depthWrite:false,depthTest:false,
   uniforms:{image:{value:frame.texture},zMap:{value:frame.depthTexture},focus,radius,lightMap13:{value:a.texture},pulse,aspect,
     clips:{value:new T.Vector2(camera.near,camera.far)}},
   vertexShader:`varying vec2 tex;
    void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`varying vec2 tex;
    uniform sampler2D image,zMap,lightMap13;
    uniform vec4 pulse;uniform float aspect;
    uniform float focus;
    uniform vec2 clips,radius;
    float defocus(vec2 tap){
      float z=texture2D(zMap,tap).x;
      float distanceToLens=clips.x*clips.y/(clips.y-z*(clips.y-clips.x));
      return smoothstep(focus*1.12,focus*2.55,distanceToLens);
    }
    void main(){
      vec2 uv=tex;
      if(pulse.w>0.){
        vec2 radial=(tex-pulse.xy)*vec2(aspect,1.);
        float dist=length(radial);
        float ring=(dist-pulse.z)/max(.016,.095*pulse.z);
        uv-=pulse.w*ring*exp(-ring*ring)*radial/(max(.001,dist)*vec2(aspect,1.));
      }
      vec3 rgb=texture2D(image,uv).rgb;
      float spread=focus>0.?defocus(uv):0.;
      if(spread>.015){
        vec3 accum=rgb;
        float weight=1.;
        vec2 spoke=radius*spread;
        for(int i=0;i<12;i++){
           float n=float(i)+.5;
           float a=n*2.399963;
           vec2 tap=uv+spoke*sqrt(n/12.)*vec2(cos(a),sin(a));
           float w=smoothstep(.01,.34,defocus(tap));
           vec3 sampleRGB=texture2D(image,tap).rgb;
           accum+=sampleRGB*w;weight+=w;
        }
        rgb=accum/weight;
      }
      vec4 mist=texture2D(lightMap13,uv);
      rgb+=.094*mist.rgb+vec3(.010,.016,.024)*mist.a;
      // Cool shadows, a soft warm shoulder and gentle falloff at frame edges.
      float luma=dot(rgb,vec3(.2126,.7152,.0722));
      vec2 film=2.*tex-1.;
      rgb=mix(vec3(luma),rgb,.956)*mix(vec3(.963,1.,1.034),vec3(1.051,1.015,.973),smoothstep(.04,.72,luma));
      rgb*=1.034-.217*smoothstep(.19,1.88,dot(film,film));
      gl_FragColor=vec4(rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
 });
 const screenQuad=new T.Mesh(new T.PlaneGeometry(2,2),filter);
 screenQuad.frustumCulled=false;screen.add(screenQuad);
 const point=new T.Vector3(),viewPoint=new T.Vector3();
 let age=1;
 function lens(depth=0,amount=0,world=scene){
   renderer.getDrawingBufferSize(size);
   if(frame.width!==size.x||frame.height!==size.y){
     frame.setSize(size.x,size.y);
     const scale=small?5:4;
     a.setSize(Math.ceil(size.x/scale),Math.ceil(size.y/scale));
     b.setSize(a.width,a.height);
   }
   focus.value=amount>.015 ? depth : 0;
   const r=amount*Math.min(.0065,6/size.y);
   radius.value.set(r*size.y/size.x,r);
   renderer.setRenderTarget(frame);renderer.render(world,camera);
   const light=world.userData.rainLight;
   shadow.value=light?.shadow.map?.texture||null;
   if(light)sun.value.copy(light.shadow.matrix);
   toWorld.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
   eye.value.setFromMatrixPosition(camera.matrixWorld);
   stepUV.value.set(1/a.width,1/a.height);
   screenQuad.material=gather;
   renderer.setRenderTarget(a);renderer.render(screen,flat);
   screenQuad.material=blur;
   blur.uniforms.image.value=a.texture;stepUV.value.set(1.36/a.width,0);
   renderer.setRenderTarget(b);renderer.render(screen,flat);
   blur.uniforms.image.value=b.texture;stepUV.value.set(0,1.36/a.height);
   renderer.setRenderTarget(a);renderer.render(screen,flat);
   pulse.value.w=0;aspect.value=camera.aspect;
   if(age<.32&&world===scene){
      viewPoint.copy(point).applyMatrix4(camera.matrixWorldInverse);
      const distance=-viewPoint.z;
      if(distance>.06){
        viewPoint.applyMatrix4(camera.projectionMatrix);
        const radiusM=.78*(.22+2.48*(1-Math.exp(-7*age)));
        pulse.value.set(.5+.5*viewPoint.x,.5+.5*viewPoint.y,
          .5*camera.projectionMatrix.elements[5]*radiusM/distance,.029*(1-age/.32));
      }
   }
   screenQuad.material=filter;renderer.setRenderTarget(null);renderer.render(screen,flat);
 }
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 lens.hit=p=>{if(!reduced.matches){age=0;point.copy(p)}};
 lens.step=(dt,follow)=>{
   age=follow?age+dt:1;
   if(age<.32){
     // The chase pose is rebuilt every tick. No accumulated drift.
     const energy=Math.exp(-age*14);
     camera.rotateX(.016*energy*Math.sin(age*78));
     camera.rotateZ(.021*energy*Math.cos(age*61));
   }
 };
 return lens;
}
