import * as T from 'three';

// One repeating data map. Red stores surface wear, green stores wet
// aggregate and blue is a mask for seams, tar repairs and drain covers.
export function streetWear(blocks,small){
 const bed=blocks.parent?.children.find(o=>o.isReflector);
 const c=document.createElement('canvas');c.width=c.height=512;
 const ctx=c.getContext('2d'),img=ctx.createImageData(512,512),bytes=img.data;
 let seed=843177;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 for(let i=0;i<bytes.length;i+=4){
   const v=rand();
   bytes[i]=v<.027?10:v<.084?71:115+rand()*86;
   bytes[i+1]=v*255;bytes[i+2]=128;bytes[i+3]=255
 }
 ctx.putImageData(img,0,0);
 function fissure(x,y,angle,len,weight){
   const path=new Path2D();path.moveTo(x,y);
   for(let k=0;k<len;k++){
     const a=angle+1.73*(rand()-.5);
     x+=Math.cos(a)*(1+4*rand());y+=Math.sin(a)*(1+4*rand());
     path.lineTo(x,y);
     if(weight>1&&k%12===0)fissure(x,y,angle+1.5*(rand()<.5?-1:1),10+rand()*17,.6)
   }
   ctx.lineJoin='round';
   for(const [size,ink] of [[weight*3,'#39433642'],[weight,'#2c3c16da']]){
     ctx.lineWidth=size;ctx.strokeStyle=ink;ctx.stroke(path)
   }
 }
 for(let k=0;k<7;k++)fissure(95+rand()*322,95+rand()*322,rand()*6.28,16+rand()*51,.86+rand()*.71);
 for(const [x,y,s] of [[37,265,1],[343,21,.58]]){
   ctx.save();ctx.translate(x,y);ctx.scale(s,s);
   ctx.fillStyle='#565359af';ctx.strokeStyle='#464921';ctx.lineWidth=1.3;
   ctx.beginPath();ctx.moveTo(-3,1);ctx.lineTo(87,-2);ctx.lineTo(92,69);ctx.lineTo(0,72);ctx.closePath();ctx.fill();ctx.stroke();
   ctx.restore()
 }
 const map=new T.CanvasTexture(c);map.wrapS=map.wrapT=T.RepeatWrapping;
 map.anisotropy=small?4:8;
 if(bed){
   // Keep the district's existing mirror. Shallow tyre ruts hold longer,
   // brighter reflections while raised aggregate interrupts the image.
   bed.material.onBeforeCompile=shader=>{
     shader.uniforms.asphalt={value:map};
     shader.fragmentShader='uniform sampler2D asphalt;\n'+shader.fragmentShader
       .replace('vec2 cell=floor(p*1.7);',`
         vec2 cell=floor(p*1.7);
         vec2 edge=abs(mod(p,72.)-36.);
         float across=min(edge.x,edge.y);
         float along=max(edge.x,edge.y);
         float tread=1.-smoothstep(.11,.31,abs(abs(mod(across,4.)-2.)-.79));
         tread*=smoothstep(6.,14.,along)*(1.-smoothstep(7.1,8.6,across));
         vec3 asphaltTex=texture2D(asphalt,(mat2(.937,.35,-.35,.937)*p)/vec2(14.83,12.74)).rgb;
         float closeup=1.-smoothstep(7.,38.,dist);
         // Read the second grit scale from a rotated set of UVs so the
         // coarse aggregate does not line up with the surface seal.
         float seal=texture2D(asphalt,vec2(p.y,-p.x)*.21).g-.5;
         float coal=(asphaltTex.g-.50+seal*.38)*closeup;
         float trench=closeup*(1.-smoothstep(.18,.48,asphaltTex.b));
         float skid=tread*(.4+.6*asphaltTex.g);
         wet=clamp(wet+.28*skid+.055*coal-.3*trench,0.,1.);
         rough+=coal*.19;
       `)
       .replace('float f=1.-clamp(cameraPosition.y',`
         road*=1.+coal*.54-.34*skid-.57*trench;
         float f=1.-clamp(cameraPosition.y`)
       .replace('outCol+=glints*',`
         outCol*=1.-.13*skid-.36*trench;
         outCol+=glints*`)
   };
   bed.material.customProgramCacheKey=()=>'district-asphalt-v19'
 }
 return map
}

// Public-service display lettering is painted once. In the street each
// face shares a single atlas and the lamps share one static vertex buffer.
function advisoryAtlas(){
 const c=document.createElement('canvas');c.width=1024;c.height=1024;
 const g=c.getContext('2d');
 const ice='#b1edff',amber='#ffbe5a',teal='#69ffda',red='#ff5642';
 const rows=[
  ['SHELTER  06','MUNICIPAL  EVACUATION',teal,'right'],
  ['SHELTER  06','FAMILY  PICKUP',teal,'group'],
  ['EAST  PIER','FERRY  SHUTTLE',ice,'ferry'],
  ['TRAM  DEPOT','SERVICE  ENTRANCE',amber,'tram'],
  ['FREIGHT','TRANSMITTER    04',ice,'tower'],
  ['ARGUS','PRIORITY     SERVER  POWER',red,'eye'],
  ['GATES  SEALED','ARGUS    /    LOCKDOWN',red,'lock'],
  ['EAST  BANK','CIVIL  EVACUATION',amber,'up'],
  ['06','DISTRICT',teal,'group'],
  ['01','DISTRICT',red,'eye'],
  ['02','DISTRICT',ice,'ferry'],
  ['04','DISTRICT',ice,'tower'],
  ['POWER','DIVERTED  TO  ARGUS',red,'lock'],
  ['FERRY','PASSENGER  TERMINAL',ice,'ferry'],
  ['GRID  7','ACCESS  CONTROL',amber,'tram'],
  ['CHECKPOINT','ARGUS    /    SECURITY',amber,'eye']
 ];
 rows.forEach(([name,kicker,col,icon],i)=>{
   g.save();g.translate(i%2*512,Math.floor(i/2)*128);
   g.fillStyle='#071018';g.fillRect(0,0,512,128);
   g.fillStyle=col+'1c';g.fillRect(4,7,504,114);
   g.fillStyle=col;g.fillRect(5,6,5,116);g.fillRect(17,7,489,2);g.fillRect(17,119,489,2);
   g.font='700 23px Arial';g.fillText(kicker,25,38,351);
   g.font='900 59px Arial';g.fillStyle='#f6fcff';g.fillText(name,22,98,367);
   g.save();g.translate(450,64);g.fillStyle=g.strokeStyle=col;g.lineCap='round';g.lineJoin='round';
   g.lineWidth=4;g.beginPath();g.roundRect(-45,-44,90,88,8);g.stroke();
   const disc=(x,y,r)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()};
   const line=d=>g.stroke(new Path2D(d));
   g.lineWidth=6;
   if(icon==='up'||icon==='right'){
     if(icon==='up')g.rotate(-Math.PI/2);
     g.lineWidth=10;line('M-28 0H25M5 -20L25 0L5 20')
   }else if(icon==='eye'){
     line('M-35 0Q0 -40 35 0Q0 40 -35 0Z');disc(0,0,10)
   }else if(icon==='lock'){
     g.fillRect(-20,-3,40,29);line('M-14 -4V-15A14 14 0 0 1 14 -15V-4')
   }else if(icon==='group'){
     for(const x of [-22,22,0]){const y=x?-7:-17;disc(x,y,8);g.fillRect(x-8,y+11,16,24)}
   }else if(icon==='tram'){
     line('M-24 29L-11 16M24 29L11 16M-20 15V-22H20V15ZM-20 -2H20');disc(-9,7,4);disc(9,7,4)
   }else if(icon==='ferry'){
     line('M-27 18L-33 0L0 -9L33 0L27 18M-20 -5V-21H20V-5M0 -9V18M-34 26Q-25 20 -16 26T0 26T16 26T32 26')
   }else{
     disc(0,-9,7);line('M-13 30L0 0L13 30M-18 5Q-27 -9 -18 -23M18 5Q27 -9 18 -23M-29 11Q-43 -9 -29 -29M29 11Q43 -9 29 -29')
   }
   g.restore();g.fillStyle='#03070b61';
   for(let j=10;j<=120;j+=4)g.fillRect(14,j,490,1);
   g.restore()
 });
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
 return t
}

// The lane edges are at +/-9.8 m. Every upright sits behind that plane.
// Overhead spans start at 5.4 m, safely above the chase and scope cameras.
export function evacuationRoute(blocks,small,glow){
 const positions=[],uvs=[],colors=[],indices=[];
 const dark=0x253442,steel=0x465667,white=0xc7efff,gold=0xffb045;
 const ink=new T.Color();
 let x0,z0,cos,sin;
 function origin(x,z,a){x0=x;z0=z;cos=Math.cos(a);sin=Math.sin(a)}
 function point(x,y,z){return [x0+cos*x+sin*z,y,z0-sin*x+cos*z]}
 function tint(color,k=1){return ink.set(color).multiplyScalar(k).toArray()}
 function face(a,b,c,d,rgb,tile=-1){
   const f=positions.length/3;
   positions.push(...a,...b,...c,...d);
   indices.push(f,f+1,f+2,f+2,f+3,f);
   for(let k=0;k<4;k++)colors.push(...rgb);
   if(tile<0)uvs.push(-1,0,-1,0,-1,0,-1,0);
   else{
     const u=tile%2*.5,v=1-(Math.floor(tile/2)+1)/8;
     uvs.push(u+.002,v+.003,u+.498,v+.003,u+.498,v+.122,u+.002,v+.122)
   }
 }
 function card(x,y,z,w,h,rgb,id=-1){
   face(point(x-w/2,y-h/2,z),point(x+w/2,y-h/2,z),point(x+w/2,y+h/2,z),point(x-w/2,y+h/2,z),rgb,id)
 }
 // Rectangular channel or insulated wire. Opposite sides have different
 // baked values so posts remain solid from the reverse approach.
 function bar(x1,y1,x2,y2,z,w,d,color,k=1){
   const q=w*.5/Math.hypot(x2-x1,y2-y1),vx=(y2-y1)*q,vy=(x1-x2)*q;
   const a=point(x1-vx,y1-vy,z+d*.5),b=point(x2-vx,y2-vy,z+d*.5),
         c=point(x2+vx,y2+vy,z+d*.5),e=point(x1+vx,y1+vy,z+d*.5),
         h=point(x1-vx,y1-vy,z-d*.5),i=point(x2-vx,y2-vy,z-d*.5),
         j=point(x2+vx,y2+vy,z-d*.5),l=point(x1+vx,y1+vy,z-d*.5);
   face(a,b,c,e,tint(color,k));face(e,c,j,l,tint(color,k*.53));
   face(l,j,i,h,tint(color,k*.84));face(h,i,b,a,tint(color,k*1.18));
   if(w>.08){face(b,i,j,c,tint(color,k*1.36));face(h,a,e,l,tint(color,k*.48))}
 }
 function wire(height,sag,z,thick){
   let px=-10.1,py=height;
   for(let i=1;i<=12;i++){
     const u=i/6-1,x=u*10.1,y=height-sag*(1-u*u);
     bar(px,py,x,y,z,thick,thick,0x151d23);
     px=x;py=y;
   }
 }
 function lampGlow(x,y,z,w,h,a,hex,power){
   const v=point(x,y,z);
   glow(...v,w,h,a,new T.Color(hex).multiplyScalar(power))
 }
 function mast(s,a,h,col,gantry){
   const x=s*10.1;
   bar(x,.04,x,h+.11,0,.15,.15,steel);
   bar(x,.04,x,1.12,0,.28,.3,dark);
   for(const y of [.29,.55,.81])bar(x,y,x,y+.1,0,.282,.31,gold,.75);
   bar(x,1.08,x,1.18,0,.26,.28,white,1.6);
   bar(x,4.12,x-s*1.25,5.66,0,.115,.12,steel);
   bar(x,5.66,x-s*3.03,5.66,0,.14,.19,dark);
   bar(x-s*1.74,5.64,x-s*3.22,5.64,0,.22,.43,steel);
   bar(x-s*1.89,5.52,x-s*3.08,5.52,0,.083,.37,col,6.4);
   const anchor=x-s*2.48;
   for(const k of [-1,1]){
      lampGlow(anchor,5.52,k*.235,5.5,2.3,a+(k<0?Math.PI:0),col,.38);
   }
   lampGlow(anchor,0.055,.02,6.2,9.2,null,col,.064);
   if(gantry){
     bar(x,h-.63,x,h-.29,0,.174,.17,col,1.64);
     bar(x-s*2.16,6.24,x-s*2.16,5.55,0,.095,.12,steel);
     const led=s*5.77;
     bar(led,6.5,led,5.09,0,.57,.54,dark);
     for(const y of [5.34,5.79,6.24])bar(led-.139,y,led+.139,y,0,.24,.583,0x171519);
     bar(led-.133,6.24,led+.133,6.24,0,.226,.59,gantry,5.2);
     for(const k of [-1,1]){
       lampGlow(led,6.24,k*.312,2.3,2.3,a+(k<0?Math.PI:0),gantry,.65)
     }
   }
 }
 // The first sign is seen from the motor pool. Only this one carries a
 // turn instruction. The other faces identify the place directly below.
 function span(x,z,a,id,reverse,col,amber=gold){
   origin(x,z,a);
   for(const s of [-1,1])mast(s,a,8.45,col,amber);
   wire(8.43,1.18,-.08,.052);
   wire(8.18,1.27,-.15,.031);
   if(!small)wire(8.21,.57,.22,.024);
   bar(-10.15,6.55,10.15,6.55,0,.146,.32,steel);
   for(const s of [-1,1]){
     bar(s*10,5.7,s*7.33,6.55,0,.13,.16,steel);
     bar(s*3.11,6.6,s*3.11,7.85,0,.07,.095,steel)
   }
   bar(-4.24,6.51,4.24,6.51,0,2.17,.36,dark);
   card(0,6.51,.192,8.19,2.06,[1.69,1.69,1.69],id);
   origin(x,z,a+Math.PI);
   card(0,6.51,.192,8.19,2.06,[1.39,1.39,1.39],reverse)
 }
 const turn=Math.PI/2;
 // The west sidewalk at the culvert is underwater. Keep the first
 // landing clear of that basin and free of the vans on the far side.
 span(-108,117.84,0,0,14,0x97edff);
 span(-48.8,108,-turn,1,8,0x80ffea);
 span(-36,120.4,0,1,8,0x80ffea);
 span(108,52,0,15,7,white,0xff532d);
 span(165,-108,-turn,2,13,0xbceaff);
 span(-108,-23.4,0,3,14,0xffcb88);
 span(36,169.6,Math.PI,4,11,white);
 span(108,-165,0,5,9,0xffc9ac,0xff281b);
 span(108,-54,0,12,6,0xffb183,0xff542b);
 span(52,-108,turn,6,12,0xffc6b4,0xff5736);
 // Regular street lights stagger at alternate blocks. Keep bus bays,
 // the flood channel and the middle of intersections clear.
 const centres=[-144,-72,0,72,144],roads=[-108,-36,36,108];
 for(const x of roads)for(const z of centres){
   if(x===-108&&z===144)continue;
   const s=Math.round((x+36+z)/72)%2===0?1:-1;
   origin(x,z+s*4.9,0);mast(s,0,5.72,x===36?0xffd596:white);
 }
 for(const z of roads)for(const x of centres){
   const s=Math.round((z+36+x)/72)%2===0?-1:1;
   origin(x-s*4.9, z,turn);mast(s,turn,5.72,z===-108?0xffcb86:0x95deff);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));g.setIndex(indices);
 const m=new T.ShaderMaterial({
   uniforms:{signs:{value:advisoryAtlas()}},vertexColors:true,side:T.DoubleSide,
   vertexShader:`
     varying vec3 ink;
     varying vec2 mapPos;
     varying float depth;
     void main(){
       vec4 v=modelViewMatrix*vec4(position,1.);
       ink=color;mapPos=uv;depth=-v.z;
       gl_Position=projectionMatrix*v;
     }`,
   fragmentShader:`
     varying vec3 ink;
     varying vec2 mapPos;
     varying float depth;
     uniform sampler2D signs;
     void main(){
       vec3 tint=ink;
       if(mapPos.x>=0.)tint*=texture2D(signs,mapPos).rgb;
       vec3 haze=vec3(.032,.08,.15);
       gl_FragColor=vec4(mix(tint,haze,smoothstep(18.,109.,depth)),1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`
 });
 const deck=new T.Mesh(g,m);deck.name='Evacuation lanes';blocks.add(deck);
 return active=>{deck.visible=active}
}
