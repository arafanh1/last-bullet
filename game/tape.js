import * as T from 'three';
const S=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const beat=(t,a,w)=>S(a-w,a,t)*(1-S(a,a+w*1.3,t));
export const past=28,home=11.35;
export const knocks=[12.64,13.03,13.42],answers=[19.76,20.19,20.62];
const words=[
 [.25,40,2.54],[3.06,41,4.02],[7.28,42,5.09],[14.06,43,2.88],
 [17.22,44,2.31],[21.06,45,2.35],[24.16,46,2.64],
 [28.52,47,3.77],[37.19,48,3.09],[41.8,49,2.17]
];
export function tapeMix(sound,bank,bus,start){
 const c=sound.ctx;if(!c)return;
 function sample(id,at,level,d,offset=0){
   const buffer=bank.lines[id];if(!buffer)return;
   const src=c.createBufferSource(),v=c.createGain();src.buffer=buffer;
   src.connect(v).connect(bus.bus);v.gain.setValueAtTime(level,start+at);
   sound._start(bus,src,start+at,d,offset);return v.gain
 }
 const bed=sample('score',0,0,27.99,2.15),dawn=sample('score',27.92,0,20.08,46.12);
 for(const [g,curve] of [[bed,[[.5,.17],[9,.21],[12.01,0],[14.62,.07],[17.02,.2],[19.5,.1],[20.93,.32],[21.15,.18],[26.9,.24],[27.93,0]]],
 [dawn,[[28.44,.17],[32.68,.22],[34,.42],[36.9,.2],[40.3,.18],[43.7,.26],[44.19,.33],[47.9,0]]]]){
   if(g)for(const [at,v] of curve)g.linearRampToValueAtTime(v*(sound.score??1),start+at)
 }
 for(const [t,id] of words)sample(id,t,1.17);
 const hit=(at,...a)=>sound._strike(bus,start+at,...a);
 hit(2.12,312,36,.17,1.18,.6);
 for(const t of [5.51,21.15])hit(t,82,221,.1,1.45,.39,.18);
 for(const t of [6.89,23.41])hit(t,157,36,.27,.63,.83);
 for(const t of knocks){hit(t,553,273,.39,.21,.78,.003,.2);hit(t,132,108,.14,.23)}
 for(const t of answers){hit(t,882,848,.087,.195,0,.014,-.15);hit(t+.1,1310,1280,.031,.15,0,.01,-.1)}
 hit(21.03,1980,110,.048,.28,.58)
}
export function caption(t,messages){
 if(t>=12.53&&t<13.94)return ['LINA','[Three knocks]'];
 if(t>=19.63&&t<20.97)return ['SIX','[Three answering tones]'];
 const line=words.find(([at,id,d])=>t>=at-.03&&t<at+d+.16);
 if(!line)return null;
 const [at,id]=line;
 if(id===42)return ['FATHER',t-at<2.35?'Six used to pull people out of fires.':'That night, they put him on guard duty.'];
 if(id===47)return ['FATHER',t-at<2.63?'My shot killed the power to the locks.':'And to Six.'];
 return messages[id]
}
// The additional pressure doors use the same painted panels and UV detail as the rear of the bay.
function shutters(atlas){
 const root=new T.Group();root.name='Emergency shutters';
 const metal=new T.MeshStandardMaterial({color:0x697587,roughness:.44,metalness:.76});
 const brackets=new T.BoxGeometry(.103,4.2,.21),parts=[];
 for(const side of [-1,1]){
   const c=document.createElement('canvas');c.width=1024;c.height=1024;
   const g=c.getContext('2d');g.drawImage(atlas.image,side<0?326:480,1128,154,320,0,0,1024,1024);
   g.fillStyle='#071522c9';g.fillRect(68,448,888,81);
   g.fillStyle='#ffcd82';g.font='600 45px sans-serif';g.textAlign='center';
   g.fillText(side<0?'CIVIL DEFENCE':'SHELTER   /   06',512,505);
   g.fillStyle='#111a26';g.fillRect(0,948,1024,45);g.fillStyle='#c08743';
   for(let j=-1;j<24;j++){g.beginPath();g.moveTo(j*60,948);g.lineTo(j*60+28,948);g.lineTo(j*60,993);g.lineTo(j*60-28,993);g.fill()}
   const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
   const panel=new T.Mesh(new T.PlaneGeometry(4.77,4.21),new T.MeshStandardMaterial({map,metalness:.29,roughness:.58,emissiveMap:map,emissive:0x999999,side:T.DoubleSide}));
   const hinge=new T.Mesh(brackets,metal);hinge.position.set(-side*2.328,0,.054);panel.add(hinge);
   const led=new T.Mesh(new T.PlaneGeometry(.027,3.4),new T.MeshBasicMaterial({color:0xff492b,toneMapped:false}));
   led.position.set(0,0,.108);hinge.add(led);
   root.add(panel);parts.push({side,panel,led})
 }
 const beacon=new T.PointLight(0xff3918,0,6.5,1.86);
 beacon.position.set(-.8,3.35,7.98);root.add(beacon);
 return {root,set(t){
   const gap=1-S(4.51,6.89,t)+S(21.15,23.41,t);
   const unlocked=t>20.9;
   for(const {side,panel,led} of parts){
     panel.position.set(side*(2.386+gap*4.82),2.06,6.65);
     panel.visible=gap<.998&&!(t>12.25&&t<13.98);
     led.material.color.setHex(unlocked?0xa4ffe0:0xff4622);
   }
   beacon.color.setHex(unlocked?0x67ecd1:0xff3918);
   beacon.intensity=(1-gap)*(.64+.36*Math.cos(t*6.15))*13.6
 }}
}

// Drive the same two full-body rigs as the cold open, then the hero facial rigs
// for the reunion. All root transforms are reset when a scene is skipped.
export function stageTape({scene,atlas,cam,D,G,body,head,jaw,neck,hand,shoulder,wrist,adultSpeech,kidSpeech,shot,act,sniper,play,escort,guard,feet,signal,walker,lina,voiceCurve,daughterMouth}){
 const inside=new T.Mesh(new T.PlaneGeometry(1.9,1.46),new T.MeshStandardMaterial({map:atlas,metalness:.36,roughness:.5,side:T.DoubleSide}));
 const uv=inside.geometry.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setXY(i,(332+142*uv.getX(i))/2048,(1416-160*uv.getY(i))/2048);
 inside.visible=false;inside.position.set(-.15,.594,.417);G.add(inside);
 const door=shutters(atlas);escort.add(door.root);door.root.visible=false;
 const wash=new T.PointLight(0xffc389,0,6,1.62);escort.add(wash);
 const forward=new T.Vector3(),aim=new T.Vector3();
 const uniform=new T.Color();
 let active=false;
 function stop(){
   if(!active)return;
   active=false;inside.visible=false;door.root.visible=false;wash.intensity=0;signal.value=0;
   guard.root.visible=walker.visible=true;guard.root.rotation.set(0,0,0);
   for(const o of feet)o.visible=true;
   if(D.parent!==scene)scene.add(D);
   D.position.set(0,6.7,2);D.rotation.set(0,Math.PI,0);D.scale.setScalar(1);D.visible=false;
   G.visible=false;escort.visible=false
 }
 function tape(t,bank,atHome=false){
   active=true;inside.visible=false;
   act(null,t,true);sniper.visible(false);
   guard.root.rotation.set(0,0,0);guard.root.visible=true;walker.visible=true;
   door.root.visible=!atHome;wash.intensity=0;
   const travel=t>=23.45;
   const insert=t>=12.25&&t<13.98;
   play(travel?2.67+(t-23.45)*.91:9.2,t,true);
   for(const f of feet)f.visible=!atHome&&travel;
   if(atHome){
     guard.root.visible=walker.visible=false;
     const lean=S(2.42,4.8,t),press=S(6.87,9.22,t),sway=Math.sin(t*2.68);
     if(D.parent!==escort)escort.add(D);
     escort.add(G);D.visible=G.visible=true;
     wash.position.set(1.2,2.46,9.4);wash.color.setHex(0xffcca1);wash.intensity=4.4;
     D.scale.setScalar(1.1);G.scale.setScalar(.717);
     D.position.set(-.259+lean*.045+press*.031,.645-.026*lean+.02*press,8.22);
     D.rotation.set(.025,.964+.17*lean,-.06);
     G.position.set(.236-.038*press,.847,8.227+.016*press);
     G.rotation.set(0,-1.049-.17*press,.024);
     head.rotation.set(.17+.055*lean+.098*press+.02*sway,.209-.169*press,.023*lean+.017*sway);
     body.rotation.set(.04+.029*lean+.067*press,-.05,.029*press);
     neck.rotation.set(-.096-.105*lean+.224*press,-.22+.11*press,-.024-.053*press);
     shoulder.rotation.set(-.012+.034*press,.016,.022*sway);
     hand.position.set(-.269,-.082,.146);hand.rotation.set(.11,.16,.12);wrist.rotation.set(0,.12,.2);
     const voice=t-5.10;
     adultSpeech.value=.93*voiceCurve(bank,49,voice);
     jaw.rotation.x=.081*adultSpeech.value;
     adultSpeech.grief.value=.32-.18*lean-.12*press;
     adultSpeech.gaze.value.set(.0027-.002*press,-.0012+.001*press);
     kidSpeech.gaze.value.set(-.0021,.0014);
     adultSpeech.blink.value=Math.min(1,beat(t,1.1,.119)+beat(t,4.14,.135)+press);
     adultSpeech.tear.value=.67*lean;kidSpeech.grief.value=.29+.11*lean;
     kidSpeech.blink.value=Math.min(1,beat(t,2.3,.113)+beat(t,4.68,.13)+press);
     kidSpeech.value=0;daughterMouth();
     const f=S(-1,11.95,t),narrow=1-S(.48,1.23,cam.aspect);
     forward.set(.45-.64*f,1.409+.044*f,9.78-.519*f);
     aim.set(-.019,1.45+.019*f,8.277);
     escort.localToWorld(forward);escort.localToWorld(aim);
     cam.fov=29+31*narrow;cam.position.copy(forward);cam.lookAt(aim);cam.updateProjectionMatrix();
     return [forward.distanceTo(aim),.46]
   }
   D.visible=false;
   door.set(t);
   const seek=S(11.86,13.26,t),choice=S(15.44,18.98,t);
   let blink=0,knock=0;
   for(const a of answers)blink+=beat(t,a,.112);
   for(const k of knocks)knock+=beat(t,k,.112);
   if(!travel){
     const rot=.21+.32*seek-.44*choice;
     const dz=3.14*guard.hips.position.z;
     guard.root.rotation.y=rot;
     guard.root.position.set(-1.315-dz*Math.sin(rot),0,7.83-dz*Math.cos(rot));
     guard.chest.rotation.y=.085+.244*seek-.226*choice;
     guard.head.rotation.set(-.024+.062*S(7,9,t)+.255*seek+.129*choice+.068*blink+.017*Math.sin(2*t),-.091+.602*seek-.19*choice+.022*Math.sin(t*2),-.085*seek+.05*choice);
     guard.left.forearm.rotation.x-=.39*choice;
     signal.value=blink*.86;
     walker.position.set(.37,.052,5.56);walker.rotation.y=-.22;
     lina.neck.rotation.y=-.455+.014*Math.cos(t*2);lina.neck.rotation.x-=.19;
     for(const i of [4,5]){
       const f=feet[i];f.visible=true;f.position.set(i===4?-1.31:.37,i===4?.021:.068,i===4?7.83:5.56)
     }
     if(insert){
       walker.visible=false;escort.add(G);G.visible=true;
       G.scale.setScalar(.705);G.position.set(.178,.851,5.75);G.rotation.set(.028,-.108,.032);
       inside.visible=true;
       inside.position.z=.41+.009*knock;
       hand.rotation.x=.038+.025*knock;
       hand.position.set(-.274,.008+.038*knock,.177+.105*knock);
       wrist.rotation.x=-.038-.011*knock;
       neck.rotation.x=-.085+.061*knock;kidSpeech.grief.value=.61;
       kidSpeech.blink.value=beat(t,13.52,.084);
       kidSpeech.value=0;daughterMouth();
       wash.position.set(.47,1.91,6.37);wash.color.setHex(0xffac69);wash.intensity=.64;
       shot(G,[-1.09,.559,.285],[-.969,.568,.288],[-.136,.621,.205],34,S(12,14.2,t));return [.57,.32]
     }
   }
   const tint=S(16.75,20.4,t);
   wash.position.set(-.29,3.23,9.3);wash.color.setHex(0xe65f4a).lerp(uniform.setHex(0xffcb79),tint);
   wash.intensity=.69+blink*1.7;
   if(t<7.08){
     const f=S(-2.5,9.47,t);
     shot(escort,[5.88,6.01,26.24],[.82,1.93,13.43],[-.69,1.77,6.08],36,f);
     return [f*8+(1-f)*20,.31]
   }
   if(t<12.25){
     shot(escort,[-4.28,1.57,11.6],[-2.25,2.17,10.55],[-1.30,2.41,8.04],33,S(6.01,13.78,t));return [3.6,.5]
   }
   if(t<21.02){
     const u=S(12.75,22.56,t);
     shot(escort,[.22,2.58,10.69],[.539,2.62,9.41],[-1.21,2.79,7.97],27.1,u);
     return [2.88-.59*u,.48]
   }
   if(!travel){
     shot(escort,[2.59,1.63,12.35],[2.32,1.76,12.65],[-.42,1.53,7.36],43,S(20,24.4,t));return [5,.45]
   }
   const f=S(22.45,28.61,t);
   shot(escort,[-3.44,1.89,13.28],[-1.39,2.1,17.06],[.15,1.58,6.55+(t-23.45)*.87],34,f);
   return [6.8,.4]
 }
 return {stop,tape}
}
