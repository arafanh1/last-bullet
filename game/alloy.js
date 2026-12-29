// Micro-surface shared by Six's two imported performances. Pack the cuts,
// water menisci and mottling together so all three use the same mip level.
import * as T from 'three';
let surface;
function finishMap(){
 if(surface)return surface;
 const c=document.createElement('canvas'),n=512;
 c.width=c.height=n;
 const g=c.getContext('2d');
 let state=6139;
 function random(){state=Math.imul(state,1664525)+1013904223>>>0;return state/4294967296}
 const pixels=g.createImageData(n,n);
 for(let i=0;i<pixels.data.length;i+=4){
   pixels.data[i+2]=random()*110;
   pixels.data[i+3]=255;
 }
 g.putImageData(pixels,0,0);
 g.globalCompositeOperation='lighter';
 // Wrap at the tile edges, including the thin companion marks.
 function stamp(radius,draw){
   const x=n*random(),y=n*random();
   for(const a of [x,x<n*.5?x+n:x-n])for(const b of [y,y<n*.5?y+n:y-n]){
     if(a< -radius||b< -radius||a>n+radius||b>n+radius)continue;
     draw(a,b);
   }
 }
 for(let i=0;i<210;i++){
   const size=5+random()*46,alpha=.037+random()*.099;
   stamp(size,(x,y)=>{
     const haze=g.createRadialGradient(x,y,0,x,y,size);
     haze.addColorStop(0,'rgba(0,0,255,'+alpha+')');haze.addColorStop(1,'rgba(0,0,255,0)');
     g.fillStyle=haze;g.fillRect(x-size,y-size,size*2,size*2);
   });
 }
 for(let i=0;i<118;i++){
   const length=3+random()**3*48,angle=Math.PI*random(),width=.53+random()**4*2.6;
   const copies=random()<.17?3:1;
   stamp(length+8,(x,y)=>{
     g.save();g.translate(x,y);g.rotate(angle);
     g.fillStyle='#ef0000';
     for(let j=0;j<copies;j++){
       g.beginPath();g.moveTo(0,0);g.lineTo(length*.2,width);g.lineTo(length,-.9);
       g.lineTo(length*.34,-.35);g.fill();g.translate(3,2.9);g.scale(.69,.75);
     }
     g.restore();
   });
 }
 for(let i=0;i<830;i++){
   const r=.7+random()**3*3.9;
   stamp(r,(x,y)=>{
     const bead=g.createRadialGradient(x,y,0,x,y,r);
     bead.addColorStop(0,'#00fc00');bead.addColorStop(.67,'#009700');bead.addColorStop(1,'#000000');
     g.fillStyle=bead;g.fillRect(x-r,y-r,r*2,r*2);
   });
 }
 // Store a central difference per texel. Screen-space derivatives of
 // this fine pattern would be visibly quantized into 2x2 pixel blocks.
 const layer=g.getImageData(0,0,n,n).data;
 const height=i=>.32*layer[i+1]-.155*layer[i]+.009*layer[i+2];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const i=4*(x+y*n),d=pixels.data;
   const dx=height(i+(x===n-1?4-n*4:4))-height(i+(x===0?n*4-4:-4));
   const dy=height(i+(y===n-1?n*4-n*n*4:n*4))-height(i+(y===0?n*n*4-n*4:-n*4));
   d[i]=128+dx;d[i+1]=128+dy;d[i+2]=layer[i];d[i+3]=layer[i+2];
 }
 surface=new T.DataTexture(new Uint8Array(pixels.data.buffer),n,n);
 surface.anisotropy=4;surface.generateMipmaps=true;
 surface.minFilter=T.LinearMipmapLinearFilter;surface.magFilter=T.LinearFilter;
 surface.wrapS=surface.wrapT=T.RepeatWrapping;
 surface.needsUpdate=true;
 return surface;
}

// The hem uses the donor's original material. Isolate it before attaching
// even the serial-number shader so the yellow coat remains completely matte.
export function isolateArmour(mesh){mesh.material=mesh.material.clone()}

export function alloy(shader,walking){
 shader.uniforms.alloyMap={value:finishMap()};
 const position=walking?'pose':'helmetPos';
 shader.fragmentShader='uniform sampler2D alloyMap;\n'+shader.fragmentShader
 .replace('#include <lights_physical_fragment>',`
    // Stable object-space projection in the original unskinned scan.
    vec3 bindPoint=${position};
    vec3 axis=abs(cross(dFdx(bindPoint),dFdy(bindPoint)));
    axis/=max(1.e-12,max(axis.x,max(axis.y,axis.z)));
    axis*=axis;axis*=axis;axis/=max(.0001,dot(axis,vec3(1.)));
    vec3 tile=bindPoint*3.87;
    vec4 az=texture2D(alloyMap,tile.xy)-vec4(.502,.502,0.,0.);
    vec4 ax=texture2D(alloyMap,tile.zy)-vec4(.502,.502,0.,0.);
    vec4 ay=texture2D(alloyMap,tile.xz)-vec4(.502,.502,0.,0.);
    vec3 slopeBind=vec3(az.xy,0.)*axis.z+vec3(0.,ax.yx)*axis.x
                  +vec3(ay.x,0.,ay.y)*axis.y;
    vec2 patina=az.zw*axis.z+ax.zw*axis.x+ay.zw*axis.y;
    float gouge=smoothstep(.055,.48,patina.x);
    float water=smoothstep(.018,.195,length(slopeBind));
    float tone=dot(diffuseColor.rgb,vec3(.25,.62,.13));
    float shell=smoothstep(.043,.295,tone);
    float cavity=smoothstep(.004,.10,tone);
    float safetyPaint=smoothstep(.05,.25,diffuseColor.r-1.26*diffuseColor.b);
    vec3 white=diffuseColor.rgb*${walking?'vec3(.93,1.05,1.26)':'vec3(1.05,1.06,1.07)'};
    white=mix(white,diffuseColor.rgb,safetyPaint);
    vec3 iron=vec3(.78,.94,1.10)*(tone*.9+.026*cavity);
    diffuseColor.rgb=mix(iron,white,max(shell,safetyPaint));
    diffuseColor.rgb*=1.08-.211*patina.y;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.119,.139,.157),gouge*.90);
    // Preserve the scan's roughness variation while correcting the near-
    // dielectric metal map. Smooth broken enamel exposes polished edges.
    metalnessFactor=clamp(mix(.87,.48,shell)+.38*gouge+.31*metalnessFactor,.28,.96);
    roughnessFactor=clamp(.102+.268*roughnessFactor+.082*(patina.y-.40)
                       +.062*(1.-shell)-.056*water-.079*gouge,.17,.52);
    ${walking?'':'roughnessFactor=mix(roughnessFactor,.26+.42*channel,bare);'}
    vec3 dpX=dFdx(-vViewPosition),dpY=dFdy(-vViewPosition);
    vec3 tangentU=cross(dpY,normal),tangentV=cross(normal,dpX);
    float surfaceDet=dot(dpX,tangentU);
    vec3 ripple=4.2*(dot(dFdx(bindPoint),slopeBind)*tangentU+
                     dot(dFdy(bindPoint),slopeBind)*tangentV);
    normal=normalize(normal-ripple*sign(surfaceDet)/max(abs(surfaceDet),1.e-10));
    #include <lights_physical_fragment>
 `)
 .replace('#include <aomap_fragment>',`
    #include <aomap_fragment>
    // The scene's PMREM supplies the broad illumination. Two narrow
    // doorway strips add the cool exterior and warm shelter glints.
    vec3 look=normalize(vViewPosition);
    vec3 ray=inverseTransformDirection(reflect(-look,normal),viewMatrix);
    float grazing=pow(1.-saturate(dot(look,normal)),5.);
    float spread=roughnessFactor*roughnessFactor;
    float ice=1.-smoothstep(.022,.071+spread,abs(ray.y-.45+.19*ray.x));
    float brass=1.-smoothstep(.014,.063+spread,abs(ray.x+.82));
    vec3 bank=vec3(.81,1.28,1.82)*ice*smoothstep(-.78,.28,ray.z)
             +vec3(1.75,.84,.32)*brass*smoothstep(-.24,.38,ray.y);
    reflectedLight.indirectSpecular+=bank*(.15+.64*grazing+.21*water)*(.23+.77*cavity);
    reflectedLight.indirectDiffuse+=vec3(.008,.012,.018)*(1.-shell)*smoothstep(.001,.027,tone);
 `)
 .replace('#include <opaque_fragment>',`
    ${walking?`
    // Keep the serial legible even when the polished insert faces away
    // from both doorway sources.
    vec2 edge06=abs(tag-.5);
    float plate06=(1.-smoothstep(.319,.363,edge06.x))*
                  (1.-smoothstep(.306,.363,edge06.y))*smoothstep(.068,.09,pose.z);
    outgoingLight=max(outgoingLight,vec3(.41,.35,.207)*plate06*(1.-number));
    `:''}
    // The visor's glass edge remains dark even during a pulse. Follow
    // the existing animation track, including the final loss of power.
    vec2 optic=bindPoint.xy-${walking?'vec2(.005,.917)':'vec2(-.001,.906)'};
    optic.y+=${walking?'-.02':'.056'}*optic.x;
    float glass=smoothstep(${walking?'.099,.114':'.021,.032'},bindPoint.z)
               *(1.-smoothstep(.040,.054,abs(optic.x)));
    float lit=glass*(1.-smoothstep(.004,.0125,abs(optic.y)));
    float response=${walking?'signal':'max(0.,visorPower-1.)*.35'};
    float standby=${walking?'1.':'min(1.,visorPower)'};
    float core=1.-smoothstep(.0006,.0047,abs(optic.y));
    vec3 bulb=vec3(1.,.359,.027)*(.88+.91*core)*standby
             +vec3(1.,.465,.07)*response*(3.2+8.*core);
    outgoingLight=mix(outgoingLight,bulb,lit);
    outgoingLight+=vec3(.77,.29,.041)*glass*response*(1.-smoothstep(.005,.031,abs(optic.y)));
    #include <opaque_fragment>
 `);
}
