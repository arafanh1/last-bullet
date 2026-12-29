import {streetWear,evacuationRoute} from './evacArt.js';
import {highrise} from './fleet.js';
import * as T from 'three';
import {glb} from './cast.js';
import {waterfront} from './waterfront.js';

// Surface graphics only. Every physical structure uses the original Tripo mesh.
const inks=[0xff422b,0x99daff,0xffae50,0x4df5cb,0xfec278,0x77ccff,0x873e31,0xeffaff];
// Each district has a single silhouette visible from its approach road.
// The marks occupy two extra rows of the existing sign texture.
function landmarks(c){
 const red='#f73824',ice='#91ddff',mint='#4df5cb',gold='#ffb74a',navy='#0b1924';
 function panel(i,color,paint,round=false){
   c.save();c.translate(8+336*(i%3)+168,2048+336*Math.floor(i/3)+168);
   c.beginPath();
   if(round)c.arc(0,0,158,0,2*Math.PI);
   else c.rect(-165,-165,330,330);
   c.clip();
   const fill=c.createRadialGradient(0,-35,10,0,0,212);
   fill.addColorStop(0,color+'42');fill.addColorStop(1,color+'09');
   c.fillStyle=navy;c.fill();c.fillStyle=fill;c.fill();
   c.fillStyle=c.strokeStyle=color;
   if(!round){
     c.fillRect(-165,-160,330,5);c.fillRect(-165,155,330,5);
     for(let x=-150;x<160;x+=12)c.fillRect(x,140,6,3)
   }
   paint();
   c.fillStyle='#040a1477';
   for(let y=-166;y<166;y+=6)c.fillRect(-166,y,332,1);
   for(let x=-118;x<120;x+=59)c.fillRect(x,-166,1,332);
   c.restore()
 }
 function ring(r,w){c.lineWidth=w;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke()}
 function path(d){c.fill(new Path2D(d))}
 panel(0,mint,()=>{
   // South hospital. A pulse breaks through the negative space in the cross.
   c.fillRect(-31,-109,62,210);c.fillRect(-105,-34,210,62);
   c.strokeStyle=navy;c.lineWidth=10;
   c.stroke(new Path2D('M-129 6H-42L-22 -15L-5 26L12 -33L28 6H129'));
   c.fillStyle='#d8fff6';c.fillRect(-143,2,38,6);c.fillRect(105,2,38,6)
 });
 panel(1,gold,()=>{
   // The stopped clock on the interchange.
   ring(150,6);ring(138,2);ring(110,2);
   for(let i=0;i<60;i++){
     c.rotate(Math.PI/30);
     if(i%5===4)c.fillRect(-4,-133,8,29);
     else c.fillRect(-1.6,-133,3.2,10)
   }
   c.fillStyle='#ffe0aa';
   path('M-81 -47L2 -7L85 -80L9 4L-2 9Z');
   ring(10,9)
 },true);
 panel(2,red,()=>{
   path('M-149 0Q0 -152 149 0Q0 152 -149 0M-115 0Q0 110 115 0Q0 -110 -115 0');
   ring(42,9);ring(14,19);
   for(let i=0;i<2;i++){
     path('M-95 -66L-61 -99H61L95 -66L55 -84H-55Z');c.rotate(Math.PI)
   }
 });
 panel(3,gold,()=>{
   // Tram terminus, with converging rails below the carriage.
   path('M0 -139L54 -116L0 -92L-54 -116ZM0 -129L-30 -116L0 -103L30 -116Z');
   c.beginPath();c.roundRect(-82,-93,164,155,22);c.fill();
   path('M-55 70H-32L-62 119H-98ZM55 70H32L62 119H98Z');
   c.fillStyle=navy;
   c.fillRect(-65,-67,60,65);c.fillRect(5,-67,60,65);
   for(const x of [-48,48]){c.beginPath();c.arc(x,29,12,0,Math.PI*2);c.fill()}
   c.fillRect(-28,-85,56,8)
 });
 panel(4,ice,()=>{
   path('M-100 31L-113 -21L0 -53L113 -21L100 31L14 61V-24L0 -33L-14 -24V61Z');
   path('M-86 -42V-94H-16V-126H16V-94H86V-42L67 -48V-76H-67V-48Z');
   for(const y of [72,103])for(let x=-128;x<128;x+=64){
     c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+32,y+24,x+64,y);c.lineWidth=10;c.stroke()
   }
 });
 panel(5,ice,()=>{
   for(let i=0;i<4;i++){
     c.save();c.translate(0,-74+i*49);c.lineWidth=16;
     c.stroke(new Path2D('M-169 0C-90 90 -44 -90 40 0Q100 61 169 -6'));
     c.restore()
   }
 });
}
function signAtlas(){
 const labels=['CONTROL   /   01','VOLT   HOTEL','NORTH   BANK','MEDICAL   +','MARKET   24','STATION   6','ORION   PLAZA','LUMEN','GRAND   ARCADE','BAY   FREIGHT','TRANSIT   •   03','EAST   POWER','RIVER   WORKS','CUSTOMS','CIVIL   DEFENCE','CITY   RECORDS'];
 const a=document.createElement('canvas');a.width=1024;a.height=2720;
 const c=a.getContext('2d');
 labels.forEach((v,i)=>{
   const y=i*128;
   c.fillStyle='#05090e';c.fillRect(0,y,1024,128);
   c.fillStyle='#'+inks[i%inks.length].toString(16);
   c.fillRect(0,y+8,1024,4);
   for(let k=0;k<4;k++)for(const side of [-1,1])c.fillRect(505+side*(380+k*27),y+35,15,66);
   c.font='bold 75px Arial';c.textAlign='center';c.fillText(v,512,y+96,690);
 });
 landmarks(c);
 const atlas=new T.CanvasTexture(a);atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4;
 return atlas;
}

export async function streets(scene,small){
 // CC0 ambientCG Facade021A. Its 16 bays by 12 storeys repeat at a
 // fixed architectural scale, independently of each mesh's stretch.
 const [assets,facade]=await Promise.all([
   Promise.all(['shelter',highrise?'tower':'shelter','coach','barricade','sedan'].map(glb)),
   new T.TextureLoader().loadAsync(new URL('./models/Facade021A_1K-JPG_Color.jpg',import.meta.url).href)
 ]);
 facade.wrapS=facade.wrapT=T.RepeatWrapping;
 facade.anisotropy=small?4:8;facade.colorSpace=T.SRGBColorSpace;
 const tarmac=streetWear(scene,small);
 const atlas=signAtlas(), batches=new Map(), chunks=[], signs=[], paints=[], lights=[],glows=[],shadows=[];
 let seed=8321;
 function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 const M=new T.Object3D(), plane=new T.PlaneGeometry(1,1), turn=Math.PI/2;
 function matrix(x,y,z,w,h,d=1,ry=0,rx=0){
   M.position.set(x,y,z);M.scale.set(w,h,d);M.rotation.set(rx,ry,0,'YXZ');M.updateMatrix();
   return M.matrix.clone();
 }
 function flat(group,x,z,w,d,color,y=.024){group.push([matrix(x,y,z,w,d,1,0,-turn),new T.Color(color)])}
 function batch(geometry,material,items){
   const b=new T.InstancedMesh(geometry,material,items.length);
   items.forEach(([mat,c],i)=>{b.setMatrixAt(i,mat);b.setColorAt(i,c)});
   scene.add(b);return b;
 }
 const models=assets.map((root,type)=>{
   root.updateMatrixWorld(true);
   const box=new T.Box3().setFromObject(root),s=box.getSize(new T.Vector3()),mid=box.getCenter(new T.Vector3());
   const norm=new T.Matrix4().makeScale(1/s.x,1/s.y,1/s.z).multiply(new T.Matrix4().makeTranslation(-mid.x,-box.min.y,-mid.z));
   const parts=[];
   root.traverse(o=>{
    if(!o.isMesh)return;
    const mat=o.material.clone();
    mat.color.setScalar(type===3||type===4?.69:.47);mat.roughness=type===4?.41:.73;
    if(type<2){
      const origin=mid.clone().applyMatrix4(o.matrixWorld.clone().invert());
      mat.onBeforeCompile=p=>{
       p.uniforms.facade={value:facade};p.uniforms.plaster19={value:tarmac};p.uniforms.localCenter={value:origin};
       const vars='varying vec3 city; varying vec3 offsetCity; varying float blockSeed;\n';
       p.vertexShader=vars+'uniform vec3 localCenter;\n'+p.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        city=(instanceMatrix*vec4(transformed,1.)).xyz;
        vec3 middle=(instanceMatrix*vec4(localCenter,1.)).xyz;
        // Set the projecting canopy flush with the service wall where the
        // climber passes it. Keep the original canopy along the flanks.
        if(abs(middle.x+72.)<1. && abs(middle.z+69.52)<1. && city.z>-47.){
          float recess=1.-smoothstep(2.,5.,abs(city.x+72.));
          city.z=mix(city.z,-46.18,recess);
          mvPosition=modelViewMatrix*vec4(city,1.);
          gl_Position=projectionMatrix*mvPosition;
        }
        offsetCity=(city-middle)/max(.1,middle.y);
        blockSeed=fract(dot(middle,vec3(.412,.291,.657)));
       `);
       p.fragmentShader=vars+'uniform sampler2D facade,plaster19;\n'+p.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        vec3 baseWall=diffuseColor.rgb;
        // Weathered panels in metres rather than stretched warehouse UVs.
        if(abs(city.x+72.)<15.&&abs(city.z+46.)<3.8&&city.y<10.8){
          vec2 panel=city.xy*vec2(.71,1.81);
          vec2 border=min(fract(panel),1.-fract(panel));
          float seam=smoothstep(.004,.021,min(border.x,border.y));
          float bolt=1.-smoothstep(.009,.015,length((border-vec2(.043,.076))*vec2(1.,.4)));
          float drip=fract(sin(floor(city.x*68.))*4532.);
          float dirt=.77+.13*sin(city.x*15.)+.09*drip+.13*sin(city.y*4.7);
          baseWall=vec3(.091,.129,.17)*dirt*(.18+seam*.82)+vec3(.084)*bolt;
        }
        // Select the nearest face in building space instead of following
        // small bevels, vents or dents in the original low-rise mesh.
        float along=mix(city.x,city.z,step(abs(offsetCity.z),abs(offsetCity.x)));
        float bay=mix(2.14,3.32,blockSeed);
        float coastal=max(step(108.,city.z),step(city.x,-108.));
        vec2 paneUV=vec2(along/bay+.5,(city.y-3.45)/mix(3.06,3.78,blockSeed));
        vec2 uv=(paneUV+floor(blockSeed*12.))/vec2(16.,12.);
        vec3 surface=texture2D(facade,uv).rgb;
        vec2 cell=floor(paneUV);
        vec3 h=fract(vec3(cell.x,cell.y,blockSeed*121.)*vec3(.1031,.1030,.0973));
        h+=dot(h,h.yzx+33.33);
        float n=fract((h.x+h.y)*h.z);
        float zone=step(108.,city.x)*step(city.z,-108.);
        vec3 light=mix(vec3(.51,.83,1.),vec3(1.,.57,.24),step(.61+.22*blockSeed,n));
        // Copper apartment strips north of the exchange, cool office cores downtown.
        float housing=step(city.z,-108.)*(1.-zone)*(1.-coastal);
        float offices=step(-36.,city.x)*step(city.x,108.)*step(abs(city.z+36.),72.);
        light=mix(light,vec3(1.,.56,.27),housing*.72);
        light=mix(light,vec3(.17,.87,1.),offices*.54);
        light=mix(light,vec3(1.,.14,.05),zone);
        vec2 unit=fract(paneUV);
        vec2 halfPane=abs(unit-.5);
        vec2 aa=clamp(fwidth(paneUV)*.45,vec2(.009),vec2(.15));
        vec2 frame=1.-smoothstep(vec2(.246,.414)-aa,vec2(.246,.414)+aa,halfPane);
        float pane=frame.x*frame.y;
        // Silhouettes and blinds in the texture modulate the room lights.
        float room=pane*clamp((surface.g-.006)*45.,0.,1.);
        float blind=1.-.64*smoothstep(.091,.20,surface.g);
        vec2 mullion=vec2(.010,.016);
        vec2 bars=(1.-smoothstep(mullion-aa,mullion+aa,halfPane))*min(vec2(1.),mullion/aa);
        float divider=(1.-bars.x)*(1.-bars.y);
        float lit=step(.56+blockSeed*.19,n)*(.31+.89*fract(n*27.));
        vec3 windows=light*lit*room*blind*divider*(.42+.58*unit.y);
        // Distinguish pale stone offices, blue metal towers and freight sheds.
        vec3 stone=surface*mix(vec3(.54,.6,.63),vec3(.12,.26,.44),blockSeed);
        float lintel=1.-smoothstep(.026,.061,min(unit.y,1.-unit.y));
        stone*=1.-lintel*.57;
        stone=mix(stone,stone.g*vec3(1.08,.88,.71),housing*.81);
        float accent=offices*step(.8,fract(cell.x*.25+.14));
        stone=mix(stone,vec3(.014,.038,.057),.84*accent);
        windows+=accent*vec3(.035,.26,.31)*lintel;
        float industrial=max(coastal,step(.77,blockSeed));
        float band=step(.5,fract(cell.y*.5))*industrial;
        stone=mix(stone,stone.g*vec3(.48,.69,.82),industrial*.7);
        vec2 sheet=vec2(along*.8,city.y*1.68);
        vec2 seamDist=abs(fract(sheet)-.5);
        vec2 span=clamp(fwidth(sheet)*.5,vec2(.015),vec2(.45));
        vec2 joint=smoothstep(.478-span,.478+span,seamDist)*min(vec2(1.),.034/span);
        float seam=max(joint.x,joint.y);
        vec3 metal=mix(vec3(.033,.047,.06),vec3(.081,.115,.14),blockSeed);
        float rain=.86+.08*sin(along*3.)+.065*sin(along*24.+city.y*.34);
        metal*=rain*(1.-.66*seam);
        stone=mix(stone,metal,band);
        windows*=1.-band;
        // Colour belongs to the building. Continuous illuminated mullions
        // wrap the hospital corner, while the station has horizontal ribs.
        if(city.z>45. && city.z<99.){
          if(city.x < -45. && city.x > -99.){
            float trim=(1.-smoothstep(.025,.055,halfPane.x))*step(.5,fract(cell.x*.5));
            windows=windows*vec3(.31,1.,.91)+vec3(.025,.53,.38)*trim;
            stone*=vec3(.56,1.,.91);
          }
          if(city.x>45. && city.x<99.){
            float trim=lintel*step(.66,fract(cell.y/3.+.15));
            windows=windows*vec3(1.,.72,.35)+vec3(.71,.30,.052)*trim;
            stone=mix(stone,stone.g*vec3(1.,.74,.58),.72);
          }
        }
        if(abs(city.x)>198. && abs(city.z+108.)<23.){
          vec3 dye=city.x<0.?vec3(1.,.46,.075):vec3(.13,.76,1.);
          windows=windows*dye+dye*.49*lintel*step(6.,city.y);
        }
        // Preserve doors and vents but break up oversized texels at street level.
        float frontage=1.-smoothstep(3.4,4.2,city.y);
        baseWall=mix(baseWall,metal,frontage*.52);
        baseWall*=1.-.36*seam*frontage;
        float face=smoothstep(3.41,3.57,city.y)*(1.-smoothstep(.58,.83,offsetCity.y));
        face*=1.-smoothstep(.71,.94,abs(inverseTransformDirection(normal,viewMatrix).y));
        // Street-facing bays get storm shutters or a backlit entrance.
        // Keep the original wall surface visible between doors, and leave
        // the service corridor in the Exchange clear for the close shot.
        vec2 corner=abs(mod(city.xz+36.,72.)-36.);
        float trimFace=smoothstep(18.,22.,max(corner.x,corner.y))*
                       (1.-smoothstep(.22,.56,abs(inverseTransformDirection(normal,viewMatrix).y)));
        if(city.y<3.39 && trimFace>.001 && length(vViewPosition)<66. &&
           !(abs(city.x+72.)<4. && abs(city.z+46.)<6.)){
          float bayIndex=along*.193+blockSeed;
          float category=fract(sin(floor(bayIndex)*69.18+blockSeed*310.7)*1594.6);
          float bayX=fract(bayIndex)-.5,side=abs(bayX);
          float border=1.-smoothstep(.401,.41,side);
          float bottom=smoothstep(.15,.21,city.y);
          float opening=border*bottom*(1.-smoothstep(2.91,2.97,city.y));
          float density=trimFace*(1.-smoothstep(34.,66.,length(vViewPosition)));
          float top=(1.-smoothstep(.037,.069,abs(city.y-3.03)))*(1.-smoothstep(.34,.37,side));
          float split=1.-smoothstep(.001,.012,abs(side-.364));
          float frame=1.-smoothstep(.002,.012,min(side,abs(side-.188)));
          float row=city.y*6.5;
          float rung=1.-smoothstep(.24,.47,abs(fract(row)-.5));
          float slats=mix(.78,rung,1.-smoothstep(.24,.92,span.y*7.74));
          float isDoor=step(.655,category);
          float division=max(frame,1.-smoothstep(.019,.044,abs(city.y-2.27)));
          float paneMask=(1.-division)*(1.-smoothstep(.359,.372,side));
          float shade=1.-.76*smoothstep(.46,.72,fract((bayX+.7)*4.3+category*3.7))*step(city.y,1.1);
          vec3 warmth=mix(vec3(.066,.264,.332),vec3(.59,.247,.059),step(.825,category));
          warmth=mix(warmth,vec3(.01,.245,.184),step(45.,city.z)*step(city.z,99.)*step(-99.,city.x)*step(city.x,-45.));
          float activeBay=step(.31,category);
          vec3 gateColor=mix(vec3(.012,.022,.031)*(.52+.8*slats),vec3(.012,.029,.037)*(.39+.61*paneMask),isDoor);
          float ribs=1.-.79*split;
          baseWall=mix(baseWall,gateColor*ribs,density*.78*opening);
          vec3 backlight=warmth*isDoor*paneMask*shade*(.12+.52*smoothstep(.6,2.95,city.y));
          float halfLamp=1.-smoothstep(.03,.057,abs(city.y-2.71));
          backlight+=warmth*halfLamp*(1.-smoothstep(.19,.23,side))*isDoor;
          totalEmissiveRadiance+=density*activeBay*(top*warmth*.93+backlight*ribs*opening);
          // Emergency strips on closed utility bays.
          float safety=smoothstep(.056,.133,abs(fract(along*.91+city.y*.66)-.5));
          safety*=1.-smoothstep(.036,.061,abs(city.y-.70));
          baseWall+=vec3(.153,.071,.009)*safety*density*opening*step(category,.304);
        }
        // The exchange's service bay runs up to the accessible roof.
        // Stencilled amber guides mark the ascent in the rain.
        float across=abs(city.x+72.);
        if(across<3.25 && abs(city.z+46.)<6. && city.y<9.1){
          float seam=fract(city.y/.45);
          float groove=smoothstep(.012,.068,seam)*(1.-smoothstep(.93,.99,seam));
          float stripe=(1.-smoothstep(.067,.081,abs(across-1.02)))*step(.13,city.y);
          float chevron=1.-smoothstep(.046,.074,abs(fract((city.y+across*.68)*.38)-.53));
          stripe+=chevron*(1.-smoothstep(.29,.35,across));
          baseWall=baseWall*.61+vec3(.022,.043,.064)*groove;
          baseWall*=.47+.53*groove;
          baseWall+=stripe*vec3(.78,.34,.043)*(.32+.68*groove);
          totalEmissiveRadiance+=stripe*vec3(.21,.094,.014);
          face=0.;
        }
        diffuseColor.rgb=mix(baseWall,stone,face);
        // Wall-space wear is shared by colour, micro-normal and wetness.
        float deposits=texture2D(facade,vec2(along*.048,city.y*.008)+blockSeed).g;
        float runoff=clamp(.3+.57*deposits+.08*sin(along*14.+.16*city.y),0.,1.);
        float jointAO=(1.-pane)*(.06+.18*seam)+.15*(1.-smoothstep(.0,.72,city.y));
        diffuseColor.rgb*=(1.-jointAO)*(1.-.18*runoff);
        // Mineral inclusions, chipped outer plaster and water streaks share
        // a fixed wall-space scale, independent of the scale of each mesh.
        vec3 coat=texture2D(plaster19,vec2(along*.13,city.y*.11)+blockSeed).rgb;
        float body19=1.-pane*face;
        float pits19=(coat.g-.5)*.20+(coat.b-.5)*.47;
        diffuseColor.rgb*=1.+body19*pits19;
        float slope19=(coat.r-.594)*.21;
        vec3 tangent19=abs(offsetCity.z)>abs(offsetCity.x)?vec3(1.,0.,0.):vec3(0.,0.,1.);
        vec3 relief19=tangent19*slope19+vec3(0.,.18*pits19+.04*(deposits-.3),0.);
        normal=normalize(normal+mat3(viewMatrix)*relief19*body19);
        roughnessFactor=mix(mix(roughnessFactor,.38,.59*runoff)-.48*pits19,.24,pane*face);
        totalEmissiveRadiance+=face*windows*.29*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);

        totalEmissiveRadiance+=face*(windows+pane*vec3(.008,.021,.038));
        float pool=pow(max(0.,1.-abs(city.y-4.)*.18),2.)*pow(.5+.5*sin((city.x+city.z)*.36),2.);
        totalEmissiveRadiance+=pool*mix(vec3(.05,.31,.64),vec3(1.,.21,.04),step(.0,sin(city.x*.04)))*diffuseColor.rgb*2.;
        diffuseColor.rgb*=.58+.42*smoothstep(.0,1.4,city.y);
       `);
      };
    }
    parts.push([o.geometry,mat,norm.clone().multiply(o.matrixWorld)]);
   });
   return parts;
 });
 function put(type,x,z,w,h,d,yaw=0){
   const key=type+'/'+Math.round(x/72)+'/'+Math.round(z/72);
   if(!batches.has(key))batches.set(key,{type,items:[]});
   const tint=new T.Color().setHSL(.54+rand()*.09,.12+rand()*.25,.69+rand()*.25);
   const parked=type===4||type===2;
   batches.get(key).items.push([matrix(x,parked?.033:-.06,z,w,h,d,yaw),tint]);
   if(parked)shadows.push([matrix(x,.045,z,w*1.52,d*1.52,1,yaw,-turn),new T.Color(0x030608)]);
 }
 const centers=[-144,-72,0,72,144];
 for(const x of centers)for(const z of centers){
   const hq=x===144&&z===-144,roof=x===-72&&z===-72,port=z===144||x===-144;
   const sluice=x===-144&&z===144;
   const downtown=(x===0||x===72)&&(z===-72||z===0),residential=z===-144&&!hq&&!port;
   if(sluice){
     // Cut the paving back to the banks. Polygon offset on a continuous
     // slab would otherwise poke through the water at grazing angles.
     flat(paints,-150.5,z,40.9,53.9,0x383f49,.035);
     flat(paints,-117.525,z,.95,53.9,0x383f49,.035);
   }else flat(paints,x,z,53.9,53.9,0x383f49,.035);
   if(roof){
    put(0,x,z+2.48,52,12.47,52);
    flat(paints,x,z+.5,52,53,0x515963,9);
   }else if(hq){
    put(1,x,z,34,83,33,Math.PI);
    put(0,x,z,47,15,47);
   }else if(port){
    // Rotate the loading bay away from the inlet, keeping the original frontage.
    if(sluice)put(0,-150,144,40,14+rand()*8,45,Math.PI);
    else put(0,x,z-3,45,14+rand()*8,36,Math.PI*(+!!(x%144)));
    // The same SUV already loaded for driving fills gaps at freight depots.
    // Stay within the blocked footprint and behind the sidewalk barriers.
    const bay=(x/72+z/72+6)%3;
    if(bay!==1)put(2,x+(bay?7:-7),sluice?168.6:z+20,11.4,3.55,3.1,bay?Math.PI+.05:-.06);
    if(bay!==0)put(4,x-(bay===1?1:8),sluice?168.6:z+20.1,2,1.91,4.67,bay===1?-.22:turn+.16);
    if(bay===1)put(4,x+5.4,z+19.4,2,1.91,4.67,Math.PI+.12);
    if(!bay)put(3,x+11,z+24,1.2,1.8,9,turn);
   }else if(downtown){
    // Shared commercial plinths with staggered towers behind the cornice.
    const flip=x===72?-1:1;
    put(0,x,z,49,11.6,49,z===0?0:Math.PI);
    put(1,x-10*flip,z+6,21,49+rand()*18,27);
    put(1,x+10*flip,z-8,17,32+rand()*25,23,Math.PI);
   }else if(residential){
    // Twin apartment wings, wide north and south elevations.
    put(0,x,z-12.8,47,19+rand()*16,23.8,Math.PI);
    put(0,x,z+12.8,47,13+rand()*12,23.8);
   }else{
    for(const i of [-1,1])for(const j of [-1,1]){
      const depot=rand()<.28;
      put(+!depot,x+12.9*i,z+12.9*j,24.9,depot?13+rand()*6:22+rand()*38,24.9,turn*Math.floor(rand()*4));
    }
   }
   const label=(x===-72&&z===0)?15:hq?0:roof?14:
     port?9+(x/72+2*z/72+10)%5:1+(x/72+3*z/72+16)%8;
   for(let i=0;i<4;i++){
    const a=turn*i,dx=Math.sin(a),dz=Math.cos(a);
    const offset=port||roof||hq||downtown?0:residential&&i%2===0?-6:12.9;
    const extent=port?21.1:roof||hq?23:residential?(i%2?23.6:24.8):downtown?24.58:25.45;
    const u=(sluice?-150:x)+dx*extent+dz*offset,v=z+dz*(sluice?22.57:extent)-dx*offset;
    const col=inks[label%inks.length];
    if(port?i===2:!residential||i%2===0){
     const height=downtown?3.7:4.5;
     signs.push([matrix(u,height,v,hq?21:downtown?16:13,hq?2.65:downtown?1.98:1.62,1,a),new T.Color(label,1,1)]);
     glows.push([matrix(u+dx*.1,height,v+dz*.1,25,8,1,a),new T.Color(col).multiplyScalar(.21)]);
    }
    const bx=x+dx*23-dz*(sluice?4:19),bz=z+dz*23+dx*19;
    flat(glows,bx+dx*5,bz+dz*5,17,17,new T.Color(col).multiplyScalar(.045),.057);
    lights.push({x:bx+dx*4,z:bz+dz*4,col});
    if(!(residential&&i%2)&&!(downtown&&i===0))put(3,bx+dx*1.95,bz+dz*1.95,1,1.43,7,a+turn);
   }
 }
 // Outside the travel grid the warehouses form a second urban silhouette.
 for(const sign of [-1,1])for(const flip of [0,1]){
   for(let i=-216;i<=216;i+=54){
    if(flip&&Math.abs(i)===216)continue;
    const v=sign===1?242:-225;
    put(i%108?0:1,flip?i:v,flip?v:i,46,16+rand()*49,43,turn*flip);
   }
   for(let i=-180;i<=180;i+=72){
     const v=sign===1?189.86:-191;
     for(const p of [-5,5])put(3,flip?i+p:v,flip?v:i+p,1.6,sign===1?1.03:2.1,10,flip*turn);
   }
 }
 for(const {type,items} of batches.values()){
   for(const [geo,mat,base] of models[type]){
    const b=batch(geo,mat,items.map(([m,c])=>[m.clone().multiply(base),c]));
    b.computeBoundingSphere();
    chunks.push([b,type===4?(small?44:63):type<2?(small?108:147):(small?76:107)]);
   }
 }
 for(const edge of [-180,-108,-36,36,108,180])for(const m of centers)for(const swap of [false,true]){
    function stripe(x,z,w,d,c=0xadb4b7){
     if(swap)flat(paints,m+z,edge+x,d,w,c);
     else flat(paints,edge+x,m+z,w,d,c);
    }
    for(const side of [-1,1]){
      stripe(.14*side,0,.095,44,0xe9ad50);
      stripe(8*side,0,.14,49);
      stripe(4*side,21*side,7.75,.28);
      for(let k=-7;k<=7;k++) stripe(k,24*side,.46,2.7);
      for(let k=-3;k<=3;k++)stripe(4*side,k*6,.108,2.84);
    }
 }
 const paint=new T.MeshStandardMaterial({roughness:.6,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 paint.onBeforeCompile=s=>{
   s.vertexShader='varying vec3 world;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nworld=(instanceMatrix*vec4(transformed,1.)).xyz;');
   s.uniforms.asphalt={value:tarmac};
   s.fragmentShader='uniform sampler2D asphalt; varying vec3 world;\n'+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 tile=fract(world.xz*.52);
    float joints=smoothstep(.0,.018,min(tile.x,tile.y));
    // Mipmapped aggregate keeps paint and pavers stable in motion.
    float grain=texture2D(asphalt,world.xz*.079).g;
    diffuseColor.rgb*=mix(.31,.45,grain)*(.4+.6*joints);
    if(world.y<.03){
       vec3 wear=texture2D(asphalt,(mat2(.937,.35,-.35,.937)*world.xz)/vec2(14.83,12.74)).rgb;
       float lost=smoothstep(.05,.48,wear.r)*smoothstep(.14,.5,wear.b);
       diffuseColor.rgb*=.26+lost*(.56+.45*wear.g);
    }
    if(world.y>.03){
       vec2 edge=abs(mod(world.xz+36.,72.)-36.);
       float border=26.95-max(edge.x,edge.y);
       vec2 paving=world.xz*vec2(1.35,1.35);paving.x+=.5*mod(floor(paving.y),2.);
       vec2 d=abs(fract(paving)-.5);
       vec2 aa=clamp(fwidth(world.xz)*.675,vec2(.006),vec2(.45));
       vec2 joint=smoothstep(.469-aa,.469+aa,d)*min(vec2(1.),.05/aa);
       float gap=max(joint.x,joint.y);
       float stain=fract(sin(dot(floor(paving),vec2(73.8,131.31)))*4275.);
       float curb=1.-smoothstep(.18,.23,border);
       float along=min(edge.x,edge.y);
       float plate=1.-smoothstep(.027,.048,abs(fract(along*.72)-.5));
       float grate=(1.-smoothstep(.53,.57,abs(mod(along+3.,6.)-3.)))*(1.-smoothstep(.14,.16,abs(border-.48)));
       float slat=smoothstep(.24,.39,abs(fract(along*16.)-.5));
       float drain=1.-smoothstep(.018,.055,abs(border-.24));
       float ao=1.-.67*smoothstep(.36,1.82,border);
       float grime=.75+.19*sin(world.x*.83+world.z*.54)+.07*cos(world.x*8.);
       vec3 wet=vec3(.057,.073,.087)*(.55+.63*stain+.27*grain)*grime;
       diffuseColor.rgb=mix(wet,vec3(.15,.158,.171),curb)*ao*(1.-mix(gap*.76,plate*.67,curb))*(1.-.84*drain);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.009+.045*slat),grate);
    }
   `);
 };
 const concrete=paint.onBeforeCompile;
 paint.onBeforeCompile=s=>{
   concrete(s);
   s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
     if(world.y>.03&&world.y<1.) {
       outgoingLight=min(outgoingLight*.31,diffuseColor.rgb*vec3(1.4,1.93,2.6))+diffuseColor.rgb*vec3(.14,.22,.31);
     }
     #include <opaque_fragment>
   `);
 };
 batch(plane,paint,paints);
 // Stay flush with the normalized wall limits. Positive Z faces south.
 const displays=[];
 function nearestWall(x,z){
   let wall,nearest=Infinity;
   for(const [b,r] of chunks){
     if(r!==(small?108:147))continue;
     const center=b.boundingSphere.center,d=(center.x-x)**2+(center.z-z)**2;
     if(d<nearest){nearest=d;wall=b}
   }
   return wall;
 }
 function mural(id,x,y,z,w,h,a,col){
   // Tie each face and its halo to the closest building batch. This also
   // applies to the shorter drawing distance on mobile.
   const wall=nearestWall(x,z);
   displays.push({wall,sign:signs.length,glow:glows.length,visible:true});
   signs.push([matrix(x,y,z,w,h,1,a),new T.Color(16+id,1,1)]);
   glows.push([matrix(x+.19*Math.sin(a),y,z+.19*Math.cos(a),w*2,h*2,1,a),new T.Color(col).multiplyScalar(.086)]);
 }
 mural(0,-85,7.8,97.46,9,9.4,0,0x45f4cc); // hospital
 mural(1,46.51,9.2,84.9,7.5,7.5,-turn,0xffaa44); // station
 mural(2,127.6,5.8,-120.42,8.7,7.3,0,0xff3018); // command
 mural(2,120.42,5.8,-159.6,8.2,7.3,-turn,0xff3018);
 mural(3,-201.91,10,-108,13.9,13.9,turn,0xffb24a); // terminus
 mural(4,218.91,10,-108,16,14,-turn,0x86dbff); // ferry
 mural(5,-129.91,8.5,128,8.4,6.8,turn,0x63dbff); // overflow
 mural(5,-84.5,6,122.89,9.4,7.3,2*turn,0x63dbff); // waterworks
 const ad=new T.MeshBasicMaterial({map:atlas,alphaTest:.36});
 ad.onBeforeCompile=s=>{
  s.vertexShader=s.vertexShader.replace('#include <uv_vertex>',`
   #include <uv_vertex>
   float tile=instanceColor.r-16.;
   if(tile<0.)vMapUv.y=1.-(1.-vMapUv.y+instanceColor.r)*128./2720.;
   else{
    vec2 origin=vec2(8.,2048.)+336.*vec2(mod(tile,3.),floor(tile/3.));
    vec2 px=origin+vec2(uv.x,1.-uv.y)*336.;
    vMapUv=vec2(px.x/1024.,1.-px.y/2720.);
   }
  `);
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','diffuseColor.rgb*=vColor.r<15.5?2.3:1.18;');
 };
 const panels=batch(plane,ad,signs);
 const mist=new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending});
 mist.onBeforeCompile=s=>{
   s.vertexShader='varying vec2 offset;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\noffset=uv-.5;');
   s.fragmentShader='varying vec2 offset;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=exp(-dot(offset,offset)*21.);');
 };
 const firstStreetGlow=glows.length;
 const gantries=evacuationRoute(scene,small,(x,y,z,w,h,a,tint)=>{
   glows.push([matrix(x,y,z,w,h,1,a??0,a===null?-turn:0),tint])
 });
 let wasInRoad=true;
 const halos=batch(plane,mist,glows);
 const hidden=new T.Matrix4().makeScale(0,0,0);
 const contact=mist.clone();contact.blending=T.NormalBlending;
 contact.onBeforeCompile=s=>{
   mist.onBeforeCompile(s);
   s.fragmentShader=s.fragmentShader.replace('exp(-dot(offset,offset)*21.)',
     '1.-smoothstep(.22,.5,max(abs(offset.x),abs(offset.y)))');
 };
 batch(plane,contact,shadows);
 // Bucket by street corner. No per-frame sort over the whole district.
 const grid=new Map(),near=[];
 for(const l of lights){
   const key=Math.floor(l.x/36)*128+Math.floor(l.z/36);
   if(!grid.has(key))grid.set(key,[]);
   grid.get(key).push(l)
 }
 const active=Array.from({length:small?1:3},()=>{
   const l=new T.PointLight(0xffffff,0,16,1.8);scene.add(l);return l;
 });
 const tide=waterfront(scene,small,nearestWall);
 return (t,p)=>{
   for(const [b,r] of chunks){
     const center=b.boundingSphere.center;
     b.visible=(center.x-p.x)**2+(center.z-p.z)**2<r*r;
   }
   tide(t,p);
   const inRoad=scene.position.lengthSq()===0;gantries(inRoad);
   if(inRoad!==wasInRoad){
     halos.count=inRoad?glows.length:firstStreetGlow;wasInRoad=inRoad
   }
   for(const d of displays)if(d.wall.visible!==d.visible){
     d.visible=d.wall.visible;
     panels.setMatrixAt(d.sign,d.visible?signs[d.sign][0]:hidden);
     halos.setMatrixAt(d.glow,d.visible?glows[d.glow][0]:hidden);
     panels.instanceMatrix.needsUpdate=halos.instanceMatrix.needsUpdate=true;
   }
   near.length=0;
   const cell=Math.floor(p.x/36)*128+Math.floor(p.z/36);
   for(let x=-1;x<2;x++)for(let z=-1;z<2;z++){
      const bin=grid.get(cell+x*128+z);if(!bin)continue;
      for(const l of bin){l.d=(l.x-p.x)**2+(l.z-p.z)**2;if(l.d<1200)near.push(l)}
   }
   near.sort((a,b)=>a.d-b.d);
   active.forEach((l,i)=>{
     const a=near[i];if(!a){l.intensity=0;return}
     l.position.set(a.x,4.9,a.z);l.color.setHex(a.col);
     l.intensity=91*Math.max(0,1-a.d/1200);
   });
 };
}


