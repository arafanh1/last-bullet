// World x is east and z is south. Draw the street plan once at 2 pixels/m;
// rotating this layer is cheaper than redrawing every rooftop while driving.
const PI=Math.PI,TAU=2*PI,extent=224,ink='#03101c';
function district(grid){
 const sheet=document.createElement('canvas');
 sheet.width=sheet.height=1440;
 const p=sheet.getContext('2d');
 p.translate(720,720);p.scale(2,2);
 function box(x,z,w,h,color){
   p.fillStyle=color;p.fillRect(x-w/2,z-h/2,w,h)
 }
 box(0,0,720,720,'#06111a');
 // Dim warehouse silhouettes outside the playable grid.
 for(let x=-342;x<=342;x+=36)for(let z=-342;z<=342;z+=36)
   box(x,z,32,32,'#0b1c29');
 box(0,0,404,404,'#071623');
 box(0,0,378,378,'#122736');
 const cells=grid.slice(1).map(x=>x-36);
 for(const x of cells)for(const z of cells){
   const depot=x===-144||z===144,office=(x===0||x===72)&&(z===0||z===-72);
   function roof(dx,dz,w,h){
     box(x+dx,z+dz,w,h,depot?'#1e3140':office?'#1d4656':'#213b50');
     box(x+dx,z+dz-h/2+.5,w,1,'#a1cfe827');
     box(x+dx-w*.22,z+dz-h*.17,w*.32,h*.32,'#010c191c')
   }
   if(depot)roof(0,-3,45,36);
   else if(office){roof(x?10:-10,6,21,27);roof(x?-10:10,-8,17,23)}
   else if(x===-72&&z===-72||x===144&&z===-144)roof(0,0,49,49);
   else if(z===-144){roof(0,-13,48,23);roof(0,13,48,23)}
   else for(const dx of [-13,13])for(const dz of [-13,13])roof(dx,dz,23,23);
 }
 p.beginPath();
 for(const v of grid){
   p.moveTo(-180,v);p.lineTo(180,v);
   p.moveTo(v,-180);p.lineTo(v,180)
 }
 p.lineCap='round';p.lineJoin='round';
 for(const [width,color] of [[20,'#819eb0'],[18,'#456477'],[1,'#c0e1ef68']]){
   if(width===1)p.setLineDash([3,5]);
   p.lineWidth=width;p.strokeStyle=color;p.stroke()
 }
 for(const [x,z,w,h] of [[204,-.5,30,439],[-15,204,408,30],[-124,144,12,52]]){
   box(x,z,w,h,'#0a435c');
   const wide=w>h;
   for(let i=1;i<Math.max(w,h)-6;i+=7){
     const offset=i-Math.max(w,h)/2;
     for(let j=3;j<Math.min(w,h);j+=6){
       const v=j-Math.min(w,h)/2;
       box(x+(wide?offset:v),z+(wide?v:offset),wide?4:1,wide?1:4,'#2784a580')
     }
   }
 }
 return sheet
}
export function makeRadar({radar,map,grid}){
 const c=map.getContext('2d'),atlas=district(grid),counter=radar.querySelector('#mapRelay');
 const header=radar.querySelector('.mapTop');
 let picking=false,span,wasOpen,previousFlags;
 function dot(x,z,r,fill,stroke=ink,w=2){
   c.beginPath();c.arc(x,z,r,0,TAU);c.fillStyle=fill;c.fill();
   if(w){c.lineWidth=w;c.strokeStyle=stroke;c.stroke()}
 }
 function stroke(color,w){c.strokeStyle=color;c.lineWidth=w;c.stroke()}
 function label(text,x,z,size,color,angle=0){
   c.save();c.translate(x,z);c.rotate(angle);
   c.font='700 '+size+'px "Segoe UI", Arial, sans-serif';c.lineWidth=3;
   c.strokeStyle='#051523ee';c.strokeText(text,0,0);c.fillStyle=color;c.fillText(text,0,0);
   c.restore()
 }
 function annotations(compact){
   label('N',-205,-202,16,'white');
   for(const [text,x,z] of [
     ['Control',144,-144],['Ferry',144,-72],['Depot',-72,-72],
     ['Records',-72,0],['Exchange',144,0],['Shelter',-72,72],['Freight',0,144]
   ])label(text,x,z,compact?14.3:12.5,'#f1f9ff');
   label('N O R T H   B A N K',0,-204,10.5,'#b6d2df');
   label('W E S T   T R A M',-205,0,10.5,'#b6d2df',-PI/2);
   label('R I V E R   R O A D',0,204,10.5,'#aeeaff');
   label('F E R R Y   Q U A Y',204,0,10.5,'#aeeaff',PI/2)
 }
 function draw({pos,yaw,routePoints,goal,patrols,relay,flags,driving,compact,open,n,dt,routing=true,busy=false,coach=null}){
   if(wasOpen!==open){
     wasOpen=open;
     map.width=map.height=open?1024:432;
     radar.setAttribute('aria-expanded',String(open))
   }
   const canPick=open&&n>=15&&!busy;
   if(picking!==canPick){
     picking=canPick;radar.classList.toggle('picking',picking);
     header.firstChild.nodeValue=picking?'Set destination ':'District map ';
     radar.setAttribute('aria-label',picking?'Choose a destination on the map or close':'Toggle district map')
   }
   if(flags!==previousFlags){
     previousFlags=flags;
     counter.textContent=relay.filter((_,i)=>flags&(1<<i)).length+' / '+relay.length+' relays'
   }
   const zoom=driving?107:68;
   span=span==null?zoom:zoom+(span-zoom)*Math.exp(-8*(dt||1/60));
   const theta=open?0:yaw,k=open?1:193/span,cs=k*Math.cos(theta),sn=k*Math.sin(theta);
   const ox=open?0:pos.x,oz=open?0:pos.z;
   function xy([x,z]){return [cs*(x-ox)-sn*(z-oz),sn*(x-ox)+cs*(z-oz)]}
   const unit=map.width/(2*extent),boost=open?1:compact?2.05:1.54;
   c.setTransform(unit,0,0,unit,map.width/2,map.width/2);
   c.fillStyle=ink;c.fillRect(-extent,-extent,2*extent,2*extent);
   c.lineJoin=c.lineCap='round';c.textAlign='center';c.textBaseline='middle';
   c.save();
   if(!open){c.beginPath();c.arc(0,0,198,0,TAU);c.clip()}
   c.save();c.rotate(theta);c.scale(k,k);
   c.drawImage(atlas,-360-ox,-360-oz,720,720);
   c.restore();
   if(open)annotations(compact);
   const route=routing?routePoints.map(xy):[];
   c.beginPath();for(const a of route)c.lineTo(...a);
   stroke('#001d32',10*boost);stroke('#42eaff',6*boost);
   // Face each chevron along its own outgoing leg, including the next turn.
   for(let i=1;i<route.length;i++){
     const [x,z]=route[i-1],dx=route[i][0]-x,dz=route[i][1]-z,d=Math.hypot(dx,dz);
     c.save();c.translate(x,z);c.rotate(Math.atan2(dz,dx));c.scale(boost,boost);
     for(let t=22;t<d/boost-14;t+=46){
       c.beginPath();c.moveTo(t-3,-3.5);c.lineTo(t+1,0);c.lineTo(t-3,3.5);stroke('#083e52',2.7)
     }
     c.restore()
   }
   for(const {rig,dead,alert,disabled,dispatch} of patrols){
     if(dead||disabled)continue;
     const p=rig.root.position,[x,z]=xy([p.x,p.z]),a=PI/2+theta-rig.root.rotation.y;
     if(!open&&Math.hypot(x,z)>198+20*k)continue;
     c.beginPath();c.moveTo(x,z);c.arc(x,z,20*k,a-.645,a+.645);c.closePath();
     c.fillStyle=alert?'#ff4020be':'#ff414178';c.fill();stroke('#ff7b60',1.2*boost);
     dot(x,z,6.3*boost,alert?'#ff391d':'#ff7065',ink,2*boost);
     if(alert)dot(x,z,2.5*boost,'white',ink,0);
     if(dispatch){
       c.beginPath();c.arc(x,z,10*boost,0,TAU);stroke('#ffbd74',1.6*boost)
     }
   }
   relay.forEach((a,i)=>{
     const [x,z]=xy(a),done=flags&(1<<i);
     if(done&&!open)return;
     c.save();c.translate(x,z);c.scale(boost,boost);
     dot(0,0,10,done?'#194d4d':'#6bf5c8');
     c.beginPath();
     if(done){c.moveTo(-4,0);c.lineTo(-1,3);c.lineTo(5,-3)}
     else{c.moveTo(0,-4.5);c.lineTo(0,4.5);c.moveTo(-4.5,0);c.lineTo(4.5,0)}
     stroke(done?'#7af2cd':'#053330',2.8);c.restore()
   });
   if(routing){
   const [gx,gz]=xy(goal),dist=Math.hypot(gx,gz);
   // Leave space for the compass letter even with a due-north objective.
   const north=goal[1]<oz&&Math.abs(goal[0]-ox)<.32*(oz-goal[1]);
   const factor=open?1:Math.min(1,((north?174:196)-13*boost)/Math.max(dist,1));
   c.save();c.translate(gx*factor,gz*factor);c.scale(boost,boost);c.rotate(PI/4);
   c.fillStyle='#ffc157';c.fillRect(-8,-8,16,16);c.strokeStyle=ink;c.lineWidth=2.4;c.strokeRect(-8,-8,16,16);
   c.fillStyle='#5d3714';c.fillRect(-3,-3,6,6);c.restore();
   }
   if(coach){
     const [x,z]=xy(coach);
     c.save();c.translate(x,z);c.rotate(theta);
     c.fillStyle='#79ffd5';c.fillRect(-9*boost,-5*boost,18*boost,10*boost);
     c.strokeStyle=ink;c.lineWidth=2;c.strokeRect(-9*boost,-5*boost,18*boost,10*boost);
     c.restore()
   }
   c.save();c.translate(...xy([pos.x,pos.z]));c.rotate(theta-yaw);c.scale(boost,boost);
   const arrived=routing&&Math.hypot(pos.x-goal[0],pos.z-goal[1])*k<14*boost;
   dot(0,0,14,'#024563b0',arrived?'#ffc157':'#72ebff',arrived?3:1);
   c.beginPath();c.moveTo(0,-15);c.lineTo(10,10);c.lineTo(0,6);c.lineTo(-10,10);c.closePath();
   stroke(ink,3);c.fillStyle='#fff';c.fill();c.restore();
   c.restore();
   if(!open){
     c.save();c.rotate(theta);
     for(let i=0;i<48;i++){
       c.beginPath();c.moveTo(0,-202);c.lineTo(0,i%6?-207:-214);
       stroke(i%6?'#577487':'#b5deef',i%6?1.5:3);
       c.rotate(TAU/48)
     }
     c.restore();
     const nx=Math.sin(theta)*200,nz=-Math.cos(theta)*200;
     dot(nx,nz,23,ink,ink,0);label('N',nx,nz,compact?39:30,'#ffcf83')
   }
 }
 draw.pick=e=>{
   if(!picking||e.target!==map)return null;
   const b=map.getBoundingClientRect();
   const snap=v=>grid.reduce((a,x)=>Math.abs(x-v)<Math.abs(a-v)?x:a);
   return [snap(((e.clientX-b.left)/b.width*2-1)*extent),snap(((e.clientY-b.top)/b.height*2-1)*extent)]
 };
 return draw
}

