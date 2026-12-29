import * as T from 'three';

// Project one painted finish atlas onto the original shelter scan, in metres.
// Keep the GLB's existing normals, weathering, material response and silhouette.
function finishAtlas(){
  const c=document.createElement('canvas');c.width=c.height=2048;
  const p=c.getContext('2d');
  let seed=68;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  function box(x,y,w,h,col){p.fillStyle=col;p.fillRect(x,y,w,h)}
  function grad(x,y,w,h,a,b,horizontal=false){
    const g=p.createLinearGradient(x,y,horizontal?x+w:x,horizontal?y:y+h);
    g.addColorStop(0,a);g.addColorStop(1,b);box(x,y,w,h,g)
  }
  function pool(x,y,w,h,col){
    p.save();p.translate(x,y);p.scale(w,h);
    const g=p.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');box(-1,-1,2,2,g);p.restore()
  }
  function panel(x,y,w,h,a,b){
    box(x,y,w,h,'#0c1217');box(x+2,y+2,w-4,h-3,'#8c9999');
    grad(x+3,y+4,w-6,h-6,a,b);
    for(const i of [x+8,x+w-10])for(const j of [y+8,y+h-10]){
      box(i,j,3,4,'#a4ada99e');box(i,j,3,3,'#15212b')
    }
  }
  function text(s,x,y,size,color,w){
    p.fillStyle=color;p.font='900 '+size+'px Arial, sans-serif';p.textAlign='center';
    p.fillText(s,x,y,w)
  }
  function tread(x,y,w,h){
    box(x,y,w,h,'#272b29');p.save();p.beginPath();p.rect(x,y,w,h);p.clip();
    p.transform(1,0,-.6,1,x,y);
    for(let i=0;i<w+h;i+=24)box(i,0,12,h,'#ce9040');
    p.restore()
  }
  function strip(x,y,w,warm=false){
    panel(x-8,y-7,w+16,21,'#192125','#353e43');
    const tint=warm?'#ff8532':'#6acfef';
    pool(x+w/2,y+20,w*1.25,100,tint+'65');
    pool(x+w/2,y+3,w*.81,21,tint+'a8');
    box(x,y,w,7,warm?'#ffb566':'#a7ecff');box(x+2,y+1,w-4,5,warm?'#ffe7a5':'#e0feff');
    for(const i of [x+9,x+w-11])box(i,y,2,7,'#11191c86')
  }
  function vent(x,y,w,h){
    panel(x,y,w,h,'#4c5559','#2b343a');
    for(let i=9;i<h-10;i+=6){
      box(x+10,y+i,w-20,3,'#121d23');box(x+10,y+i+3,w-20,1,'#819090')
    }
  }
  function zone(x,y,w,h,paint){
    p.save();p.translate(x,y);p.beginPath();p.rect(0,0,w,h);p.clip();paint();p.restore()
  }
  // Industrial steel deck with worn walkway paint and reflected lamp spill.
  zone(0,0,960,1024,()=>{
    box(0,0,960,1024,'#18232a');
    for(let i=0;i<6;i++)for(let j=0;j<7;j++){
      const x=i*160,y=j*152-46;
      panel(x,y,160,152,'#485057','#525c62');
      if(i===0||i===5)vent(x+20,y+4,107,141);
      if(rand()<.44)box(x+3,y+4,154,146,'#738c9619')
    }
    for(const s of [-1,1]){
      const x=480+s*229;
      box(x,0,7,1024,'#d6a058');box(x+s*12,0,2,1024,'#b8b8a3');
      for(let y=25;y<1024;y+=76)box(x+s*22,y,4,18,'#bcb8aa');
      for(let y=12;y<1024;y+=195)tread(x+s*59-13,y,26,78);
      for(let i=0;i<4;i++)pool(x,90+253*i,58,172,i%2?'#eb974235':'#74d3ff3f');
      pool(x+s*140,500,130,950,'#040b14c0')
    }
    for(let i=0;i<6800;i++){
      const x=rand()*960,y=rand()*1024;
      box(x,y,rand()*3,rand()*6,rand()>.7?'#c2ced234':'#191e2449')
    }
    grad(0,0,960,142,'#071721cd','#07172100');
    grad(0,740,960,284,'#bda07f00','#d0916238');
    tread(0,972,960,14);panel(0,989,960,26,'#788387','#383d42')
  });
  zone(1024,0,960,1024,()=>{
    box(0,0,960,1024,'#1a262a');
    for(let i=0;i<6;i++)for(let j=0;j<5;j++){
      const x=i*160,y=j*206;
      panel(x,y,160,203,'#4b5559','#273039');
      if(i===0||i===5)vent(x+27,y+13,106,173);
      if(i===1||i===4){
        p.save();p.translate(x+80,y+46);p.rotate(Math.PI/2);strip(0,0,111,j%2===1);p.restore()
      }
      if(!(j%2))box(x,y+186,160,9,'#192527')
    }
    for(const x of [123,837])panel(x,0,22,1024,'#24333d','#596265')
  });
  function walls(){
    for(let i=0;i<8;i++){
      const x=i*128;
      panel(x,0,128,444,'#42515a','#798486');
      panel(x,293,128,138,'#35424a','#17212b');
      box(x,266,128,20,'#ba7536');box(x,261,128,2,'#c89e60');
      if(i%2)vent(x+14,319,100,66);
      for(let n=0;n<11;n++)grad(x+rand()*126,6,rand()*5,35+rand()*362,'#211e1950','#341a1000')
    }
    panel(0,0,1024,44,'#24323b','#39454d');
    panel(0,397,1024,37,'#26323c','#192328');
    grad(0,44,1024,85,'#050d15c9','#121b1e00');
    grad(0,260,1024,165,'#1e202000','#020c15a1');
  }
  zone(0,1024,960,448,()=>{
    walls();
    // Rear pressure doors. Recess shadow, gaskets, inset glazing and louvres.
    panel(300,58,360,375,'#2e393c','#13212c');
    panel(308,69,344,364,'#536165','#28313b');
    box(322,91,316,350,'#071218');
    for(const x of [335,482]){
      panel(x,105,143,322,'#46565c','#182733');
      panel(x+12,121,119,119,'#313e43','#414f54');
      panel(x+26,147,91,55,'#212e35','#0c1418');
      grad(x+31,152,81,45,'#071b24','#275468');
      box(x+34,157,76,2,'#86d4ea');box(x,250,143,14,'#ae6b38');
      panel(x+10,280,123,123,'#26333b','#3b4245');
      vent(x+29,336,85,48);
      for(const y of [117,259,354])panel(x===335?321:618,y,21,42,'#39494f','#181e25')
    }
    for(const x of [196,764]){
      strip(x-64,69,128,x>500);pool(x,142,112,159,x>500?'#ff963f51':'#69d6ff5f');
      if(x<500){
        text('SHELTER',x,170,26,'#ccd3c5',134);
        text('06',x,250,98,'#bcc7be',130);
        box(x-62,175,124,2,'#bdc9c6')
      }else{
        vent(x-52,122,104,67);panel(x-31,207,62,76,'#525557','#222b31');
        box(x-22,217,44,22,'#162028');box(x-17,224,23,3,'#8bdcec');
        for(let i=0;i<3;i++)for(let j=0;j<3;j++)box(x-15+12*i,246+j*8,7,4,'#939c92')
      }
    }
    for(const x of [300,649]){
      panel(x-3,90,17,330,'#4a5050','#2a3030');
      box(x+2,121,6,111,'#ffab65');
      pool(x+4,176,54,144,'#ff67387c');
      tread(x-1,289,13,80)
    }
    strip(426,76,108,true);text('AIRLOCK',480,134,15,'#b5b8aa',72);
    grad(0,332,960,90,'#0d121600','#010a10a5')
  });
  for(let side=0;side<2;side++)zone(1024,1024+side*480,1024,448,()=>{
    walls();
    for(const x of [124,378,631,888]){
      strip(x-84,69,168,(x===378||x===888)===!side);
      panel(x-8,95,16,320,'#586467','#30383d');
      if(x===124||x===631)vent(x+33,113,76,78);
      if(x===631){
        panel(x-103,130,78,103,'#243747','#19232a');
        text('06',x-64,183,48,'#b6c4c2',63);text('SECTOR',x-64,204,13,'#c8a56d',60)
      }
      pool(x,191,126,198,side?'#5a9eb83c':'#cb9d5330');
      strip(x-35,377,70,true)
    }
  });
  // Fine paint grain and abrasion, generated once, shared across the bay.
  const grain=document.createElement('canvas');grain.width=grain.height=256;
  const q=grain.getContext('2d'),pixels=q.createImageData(256,256);
  for(let i=0;i<pixels.data.length;i+=4){
    const v=rand()*255;
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;pixels.data[i+3]=255
  }
  q.putImageData(pixels,0,0);p.globalAlpha=.105;p.globalCompositeOperation='overlay';
  box(0,0,2048,2048,p.createPattern(grain,'repeat'));
  const tex=new T.CanvasTexture(c);
  tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex
}

export function finishShelter(front){
  const atlas=finishAtlas();
  front.userData.doorAtlas=atlas;
  const basis=new T.Matrix4().makeRotationY(front.rotation.y+Math.PI/2);
  basis.setPosition(front.position.x,0,front.position.z).invert();
  front.traverse(m=>{
    if(!m.isMesh)return;
    m.material.onBeforeCompile=s=>{
      s.uniforms.shelterPaint={value:atlas};
      s.uniforms.toShelter={value:basis};
      s.vertexShader='uniform mat4 toShelter; varying vec3 bay;\n'+s.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n bay=(toShelter*modelMatrix*vec4(transformed,1.)).xyz;'
      );
      s.fragmentShader='uniform sampler2D shelterPaint; varying vec3 bay;\n'+s.fragmentShader.replace(
        '#include <opaque_fragment>', `
        vec3 plane=abs(normalize(cross(dFdx(bay),dFdy(bay))));
        if(abs(bay.x)<5.24&&bay.z>-2.64&&bay.z<7.48&&bay.y>-.02&&bay.y<4.24){
          vec2 deck=vec2(bay.x+4.8,bay.z+2.64)*100.;
          float wallY=1024.+(4.24-bay.y)*100.;
          vec2 slot=vec2(deck.x,wallY);
          float floorMix=0.;
          float facing=plane.z;
          if(bay.y<.135){
            slot=deck;floorMix=1.;facing=plane.y;
          }else if(bay.y>4.02){
            slot=deck+vec2(1024.,0.);facing=plane.y;
          }else if(bay.z>-2.36){
            facing=plane.x;
            slot=vec2(1024.+(bay.x>0.?deck.y:1024.-deck.y),wallY+(bay.x>0.?0.:480.));
          }
          vec3 paint=texture2D(shelterPaint,slot/2048.).rgb;
          float lamp=smoothstep(.74,.97,max(paint.r,paint.b));
          // Retain the diffuse response, tempered at the hot ceiling fixtures.
          vec3 light=clamp(outgoingLight,vec3(0.),vec3(1.25));
          vec3 finish=paint*(vec3(.34,.43,.52)+light*1.42)+light*.08;
          float joints=min(abs(bay.z+2.48),4.53-abs(bay.x));
          float distanceToEdge=floorMix>0.?joints:min(bay.y,4.12-bay.y);
          finish*=.58+.42*smoothstep(.04,.49,distanceToEdge);
          finish+=paint*lamp*1.83;
          outgoingLight=mix(light*.68,finish+floorMix*light*.07,smoothstep(.54,.90,facing));
        }
        #include <opaque_fragment>
      `)
    }
  })
}
