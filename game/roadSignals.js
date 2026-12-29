import * as T from 'three';

// World-space navigation paint on the asphalt. Keep signs aligned with
// the road we approach on, including approaches off the suggested route.
export function roadSignals(scene){
 const ink=(paint,w=512,h=512)=>{
   const c=document.createElement('canvas');c.width=w;c.height=h;
   const g=c.getContext('2d');g.fillStyle=g.strokeStyle='white';g.lineCap='round';g.textAlign='center';
   paint(g,w,h);
   const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
   return tex
 };
 function plane(parent,map,w,h,z=0){
   const m=new T.MeshBasicMaterial({map,transparent:true,color:0xa0efff,opacity:.9,depthWrite:false,
     blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide});
   const mesh=new T.Mesh(new T.PlaneGeometry(w,h),m);parent.add(mesh);mesh.position.z=z;return mesh
 }
 const cluster=new T.Group();scene.add(cluster);cluster.visible=false;
 const scan=new T.Group(),data=new T.Group(),bay=new T.Group();cluster.add(scan,data,bay);
 const paint=ink(g=>{
   g.lineWidth=12;g.beginPath();g.arc(256,258,155,0,Math.PI*2);g.stroke();
   g.font='bold 172px Arial';g.fillText('40',256,307);
   g.font='bold 40px Arial';g.fillText('KM/H',256,363);
   for(const y of [63,479]){
     g.beginPath();g.moveTo(100,y+27);g.lineTo(256,y-23);g.lineTo(412,y+27);g.stroke()
   }
 });
 const stamp=plane(scan,paint,6.5,9,8.9);stamp.rotation.x=-Math.PI/2;
 const bars=ink(g=>{
   for(const x of [13,480]){
     for(let y=0;y<512;y+=43)g.fillRect(x,y,16,24);
   }
   g.fillRect(0,47,512,7);g.fillRect(0,457,512,7);
 });
 const marking=plane(bay,bars,6.8,8.4);marking.rotation.x=-Math.PI/2;
 const pickup=ink(g=>{
   g.lineWidth=22;
   for(const x of [130,256,382]){
     const y=x===256?183:221;
     g.beginPath();g.arc(x,y,39,0,Math.PI*2);g.fill();
     g.beginPath();g.arc(x,y+114,54,Math.PI,Math.PI*2);g.stroke()
   }
   g.font='bold 56px Arial';g.fillText('PICKUP',256,438)
 });
 const loading=plane(bay,pickup,5.1,6.1,.07);loading.rotation.x=-Math.PI/2;loading.position.y=.01;
 const drop=ink(g=>{
   g.lineWidth=22;g.beginPath();g.moveTo(256,99);g.lineTo(256,321);g.moveTo(154,218);g.lineTo(256,321);g.lineTo(358,218);g.stroke();
   g.font='bold 50px Arial';g.fillText('DROP OFF',256,425)
 });
 const stripe=ink((g,w,h)=>{
   const feather=g.createLinearGradient(0,0,0,h);
   feather.addColorStop(0,'#fff0');feather.addColorStop(.44,'#fff3');feather.addColorStop(.5,'#fff');
   feather.addColorStop(.56,'#fff3');feather.addColorStop(1,'#fff0');g.fillStyle=feather;g.fillRect(0,0,w,h)
 },256,96);
 const lights=[];
 for(const s of [-1,1]){
   const post=plane(scan,stripe,4.15,.63);post.position.set(s*6.8,2.04,0);post.rotation.z=Math.PI/2;
   lights.push(post);
   const dots=plane(scan,bars,1.1,13.4);dots.position.set(6.28*s,0,4.5);dots.rotation.x=-Math.PI/2;
   lights.push(dots)
 }
 const ray=plane(scan,stripe,13.7,.67);lights.push(ray,stamp);
 const glow=plane(scan,stripe,13.7,3);glow.rotation.x=-Math.PI/2;lights.push(glow);
 const pad=ink(g=>{
   g.translate(256,256);
   for(let i=0;i<60;i++){
     g.fillRect(-2,-246,4,i%5?12:32);g.rotate(Math.PI/30)
   }
   g.lineWidth=16;g.beginPath();g.arc(0,0,201,0,Math.PI*2);g.stroke();
   for(let i=1;i<=3;i++){g.beginPath();g.arc(0,-55,42*i,-2.35,-.79);g.stroke()}
   g.beginPath();g.arc(0,-38,16,0,Math.PI*2);g.fill();
   g.fillRect(-6,-43,12,89);
   g.font='bold 44px Arial';g.fillText('UPLINK',0,111)
 });
 const terminal=plane(data,pad,12.7,12.7);terminal.rotation.x=-Math.PI/2;
 const arc=new T.RingGeometry(5.17,5.63,120,1,Math.PI/2);
 const timer=new T.Mesh(arc,new T.MeshBasicMaterial({color:0xffbd55,side:T.DoubleSide,toneMapped:false,transparent:true,depthWrite:false}));
 timer.rotation.x=-Math.PI/2;timer.position.y=.021;data.add(timer);
 let last=-1,angle=0,fadeAt=-1;
 return function update(n,pos,speed,goal,time,upload){
   // Let the car finish crossing the scanner before the display moves
   // to Freight. This also holds the direction steady at the junction.
   if(n===11&&last===10&&time<fadeAt+.65){
    ray.position.y=Math.max(.08,3.8-(time-fadeAt)*6);
    for(const light of lights)light.material.color.setHex(0x54ffcb);
    return
   }
   if(n===10)fadeAt=time;
   cluster.visible=n===1||n===3||n===10||n===11;
   if(!cluster.visible){last=-1;return}
   const sx=pos.x-goal[0],sz=pos.z-goal[1];
   if(n!==last||Math.hypot(sx,sz)>18)angle=Math.round(Math.atan2(sx,sz)*2/Math.PI)*Math.PI/2;
   last=n;
   cluster.position.set(goal[0],.065,goal[1]);cluster.rotation.y=angle;
   scan.visible=n===10;data.visible=n===11;bay.visible=n===1||n===3;
   if(bay.visible){loading.material.map=n===1?pickup:drop;marking.material.opacity=.75+.19*Math.sin(time*3)}
   if(scan.visible){
     const fast=Math.abs(speed)*3.6>=40;
     ray.position.y=1.96+1.79*Math.sin(3*time);
     for(const light of lights)light.material.color.setHex(fast?0x54ffcb:0xff9251)
   }
   if(data.visible){
     terminal.material.opacity=.8+.16*Math.sin(time*3.3);
     timer.visible=upload>0;
     arc.setDrawRange(0,Math.round((6-upload)*20)*6);
   }
 }
}
