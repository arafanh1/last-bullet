const halfPi=Math.PI/2;
const {abs,exp,sin,cos,sign,min,max,round}=Math;

// Speeds in m/s. A block is 72 m, with about 15 m clear between kerbs.
const sedan={top:24,back:7,thrust:12.4,corner:12.5,brake:25,rack:10,parking:1.49,bend:2.06,slip:.165};
const sport={top:30,back:4.6,thrust:16.5,corner:15,brake:30,rack:15,parking:1.93,bend:2.5,slip:.068};
function approach(v,target,step){
 return v<target?min(target,v+step):max(target,v-step);
}

export function steerVehicle({dt,body,pos,yaw,speed,turn,gas,steer,brake,legal,clearance}){
 const tune=body==='bike'?sport:sedan;
 // Short steps make corner clearance and stopping distances consistent on phones.
 const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps;
 for(let i=0;i<steps;i++){
   const v=abs(speed),rush=min(1,v/tune.top);
   // The rack loads progressively but self-centres quickly when a key is released.
   const response=steer===0?22:turn*steer<0?19:tune.rack;
   turn+=(steer-turn)*(1-exp(-response*h));
   const lock=abs(turn);
   if(brake){
     speed=approach(speed,0,h*(tune.brake+2.7*v));
   }else if(gas*speed<0){
     // Brake through zero before engaging the opposite gear.
     speed=approach(speed,0,h*(14+1.18*v));
   }else if(!gas){
     speed=approach(speed,0,h*(2.2+.31*v));
   }else{
     const limit=tune.top-(tune.top-tune.corner)*lock*lock;
     const target=gas*(gas<0?tune.back:limit);
     const power=tune.thrust*(gas<0?.56:1-.76*rush*rush);
     const accel=v>abs(target)?6+1.65*(v-abs(target)):power;
     speed=approach(speed,target,h*accel);
   }

   // Tight manoeuvres are assisted at walking pace. At speed the steering
   // ratio lengthens, with a little extra rotation available under braking.
   const rate=tune.parking+(tune.bend-tune.parking)*min(v/6,1)-.54*rush*rush;
   const direction=speed<0?-1:1;
   const start=yaw;
   const rotation=brake?min(v/3,1)*(1+.16*rush):1;
   yaw-=turn*direction*rate*h*rotation;
   if(!steer&&rotation){
     const error=round(yaw/halfPi)*halfPi-yaw;
     if(abs(error)<.285)yaw+=error*(1-exp(-12*h));
   }

   // The tyres trace a slightly wider arc than the nose on wet pavement.
   const slip=tune.slip*turn*direction*rush*rush*(brake?1.45:1);
   const heading=(start+yaw)*.5+slip;
   const dx=-sin(heading)*speed*h,dz=-cos(heading)*speed*h;
   if(!speed)continue;
   const x=pos.x+dx,z=pos.z+dz;
   if(legal(x,z,clearance)){
     pos.x=x;pos.z=z;
     continue;
   }
   // Keep the tangential movement on a scrape. Never teleport into a block
   // or keep spinning the wheels at full speed against a wall.
   const alongX=legal(x,pos.z,clearance),alongZ=legal(pos.x,z,clearance);
   if(!alongX&&!alongZ){speed=0;continue}
   const slideX=alongX&&(!alongZ||abs(dx)>abs(dz));
   if(slideX)pos.x=x;else pos.z=z;
   const impact=abs(slideX?cos(heading):sin(heading));
   if(impact>.97)speed=0;
   else{
     speed*=exp(-8*h*impact*impact);
     if(!steer){
       const axis=slideX?halfPi:0;
       const offset=axis+round((yaw-axis)/Math.PI)*Math.PI-yaw;
       yaw+=offset*(1-exp(-7*h));
     }
   }
 }
 return {yaw,speed,turn};
}
