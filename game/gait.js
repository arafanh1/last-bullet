import * as T from 'three';

const V=T.Vector3, Q=T.Quaternion, {clamp,smoothstep}=T.MathUtils;
const ease=(n,a=0,b=1)=>smoothstep(n,a,b);

// Unit-height coordinates measured on the two scans after turning them toward +Z.
// Positive x is the actor's left. Their ankle and shoulder pins are staggered in depth.
const sentry={
 hips:[0,.620,-.038],chest:[-.006,.672,-.035],head:[.001,.889,-.005],
 side:s=>[[.071*s,.620,-.038+.011*s],[.106*s,.410,-.016+.013*s],[.145*s,.158,.004+.012*s],
          [.149*s,.814,-.028+.012*s],[.191*s,.677,-.022+.011*s],[.222*s,.556,.016+.011*s]]
};
const guardian={
 hips:[0,.500,0],chest:[0,.566,.012],head:[.006,.823,.013],
 side:s=>[[.086*s,.50,-.008+.008*s],[.125*s,.30,.031+.017*s],[.141*s,.081,-.032+.019*s],
          [.186*s,.756,-.014],[.250*s,.612,-.026],[.319*s,.476,.025]]
};

// Cross-fade only across joint seams. Mechanical plates keep a single rigid weight.
function skin(scan,rig,hero,bones){
 const g=new T.BufferGeometry(),src=scan.geometry,n=src.attributes.position.count;
 for(const key of ['position','normal']){
   const a=src.attributes[key],b=new T.BufferAttribute(new Float32Array(n*3),3);
   for(let i=0;i<n;i++)b.setXYZ(i,a.getX(i),a.getY(i),a.getZ(i));
   g.setAttribute(key,b);
 }
 g.setIndex(src.index);g.setAttribute('uv',src.attributes.uv);g.applyMatrix4(scan.matrixWorld);
 const ids=new Uint16Array(n*4),weights=new Float32Array(n*4),p=new V();
 for(let i=0;i<n;i++){
   p.fromBufferAttribute(g.attributes.position,i);
   const x=Math.abs(p.x),y=p.y,k=4*i,{thigh,shin,foot,upper,forearm,hand}=p.x>0?rig.left:rig.right;
   let a=rig.hips,b=rig.chest,w=hero?ease(y,.525,.603):ease(y,.637,.723);
   const edge=hero?Math.min(.212,.140+Math.max(0,.724-y)*.57):Math.min(.158,.121+Math.max(0,.793-y)*.305);
   if(x>edge && y>(hero?.315:.418) && y<(hero?.872:.912)){
     const wrist=hero?.476:.556,elbow=hero?.612:.677;
     if(y<wrist+.023){a=hand;b=forearm;w=ease(y,wrist-.010,wrist+.012)}
     else if(y<elbow+.03){a=forearm;b=upper;w=ease(y,elbow-.013,elbow+.014)}
     else{a=upper;b=rig.chest;w=1-ease(x,edge,edge+.012)}
   }else if(y>(hero?.787:.857)&&x<(hero?.106:.069)){
     a=rig.chest;b=rig.head;
     w=hero?ease(y,.804,.837):ease(y,.875,.898);
   }else if(y<(hero?.55:.665)){
     const ankle=hero?.081:.158,knee=hero?.30:.410;
     if(y<ankle+.03){a=foot;b=shin;w=ease(y,ankle-.015,ankle+.015)}
     else if(y<knee+.05){a=shin;b=thigh;w=ease(y,knee-.016,knee+.015)}
     else{
       a=rig.hips;b=thigh;
       w=(hero?ease(x,.039,.073)*(1-ease(y,.478,.535)):ease(x,.034,.057)*(1-ease(y,.603,.651)));
       w=Math.max(w,1-ease(y,hero?.412:.519,hero?.45:.553));
     }
   }
   ids[k]=bones.indexOf(a);ids[k+1]=bones.indexOf(b);weights[k]=1-w;weights[k+1]=w;
 }
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));
 g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
 return g;
}

export function biped(mesh,yaw=-Math.PI/2,human=false){
 const profile=human?guardian:sentry,pivot=new T.Group(),root=new T.Group(),bones=[];
 pivot.rotation.y=yaw;pivot.add(mesh);pivot.updateMatrixWorld(true);
 pivot.position.y=-new T.Box3().setFromObject(pivot,true).min.y;pivot.updateMatrixWorld(true);
 function joint(name,parent,point){
   const o=new T.Bone();o.name=name;o.position.set(...point);
   if(parent!==root)o.position.sub(parent.userData.bind);
   o.userData.bind=new V(...point);parent.add(o);bones.push(o);return o;
 }
 const hips=joint('hips',root,profile.hips),chest=joint('chest',hips,profile.chest),head=joint('head',chest,profile.head);
 function limb(label,s){
   const [a,b,c,d,e,f]=profile.side(s);
   const thigh=joint(label+'Thigh',hips,a),shin=joint(label+'Shin',thigh,b),foot=joint(label+'Foot',shin,c);
   const upper=joint(label+'Upper',chest,d),forearm=joint(label+'Forearm',upper,e),hand=joint(label+'Hand',forearm,f);
   return {s,thigh,shin,foot,upper,forearm,hand,socket:new V(),ankle:new V(),pitch:0,
     femur:shin.position.length(),calf:foot.position.length()};
 }
 const left=limb('left',1),right=limb('right',-1),rig={root,hips,chest,head,left,right,legs:[left,right]};
 root.updateMatrixWorld(true);
 const skeleton=new T.Skeleton(bones);
 pivot.traverse(o=>{
   if(!o.isMesh)return;
   const body=new T.SkinnedMesh(skin(o,rig,human,bones),o.material.clone());
   body.frustumCulled=false;root.add(body);body.bind(skeleton,new T.Matrix4());
 });
 rig.walk=(steps=0,length=.135,direction=1)=>walk(rig,Math.max(0,steps),length,human,direction);
 return rig;
}

const axis=new V(),pole=new V(),knee=new V(),dir=new V(),rest=new V(),q=new Q(),upperQ=new Q(),shinQ=new Q();
const xAxis=new V(1,0,0);
// Solve both joints in unscaled actor space, then cancel the shin rotation at the boot.
export function plant(hips,leg){
 const {thigh,shin,foot,socket,ankle,femur,calf,s,pitch}=leg;
 socket.add(hips.position);
 axis.subVectors(ankle,socket);
 const d=axis.length(),along=(femur*femur-calf*calf+d*d)/(2*d);
 axis.divideScalar(d);
 pole.set((leg.poleBias??.12)*s,0,1);pole.addScaledVector(axis,-pole.dot(axis)).normalize();
 knee.copy(socket).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,femur*femur-along*along)));
 upperQ.setFromUnitVectors(rest.copy(shin.position).normalize(),dir.subVectors(knee,socket).normalize());
 shinQ.setFromUnitVectors(rest.copy(foot.position).normalize(),dir.subVectors(ankle,knee).normalize());
 thigh.quaternion.copy(hips.quaternion).invert().multiply(upperQ);
 shin.quaternion.copy(upperQ).invert().multiply(shinQ);
 foot.quaternion.copy(shinQ).invert().multiply(q.setFromAxisAngle(xAxis,pitch));
}

// The exit ramp and street are in shelter-local metres. Ground each ankle at
// its own height while the other boot is still on the upper floor.
export const exitFloor=z=>.052*(1-ease(z,7.06,7.61));
export function settleLegs(hips,legs){
 for(const leg of legs){
   const off=leg.socket.copy(leg.thigh.position).applyQuaternion(hips.quaternion);
   const dx=leg.ankle.x-hips.position.x-off.x,dz=leg.ankle.z-hips.position.z-off.z;
   const cap=Math.sqrt(Math.max(0,(leg.femur+leg.calf-.001)**2-dx*dx-dz*dz));
   hips.position.y=Math.min(hips.position.y,leg.ankle.y-off.y+cap);
 }
 for(const leg of legs)plant(hips,leg);
}

// The guardian rolls on the trailing toe, then accepts weight on the heel.
// All positions are sampled at absolute audio time, including the final short step.
export function escortWalk(rig,t){
 const {hips,legs,chest,head}=rig;
 const steps=Math.min(10,1+(t-.53)/.77),beat=Math.floor(steps),u=steps-beat;
 const stride=.225,stop=ease(t,6.76,7.59),weight=-Math.sin(steps*Math.PI)*(1-.84*stop);
 const z=stride*(steps-.5-.235*ease(steps,9.2,10));
 const depth=3.87+z*3.14,base=exitFloor(depth);
 const arrival=ease(t,7.31,7.56)-ease(t,7.56,7.95);
 const turn=Math.cos(steps*Math.PI)*(1-.92*stop);
 hips.position.set(.052*weight+.01*stop,.474+.016*Math.sin(Math.PI*u)**2-.006*Math.sin(2*Math.PI*u)-.005*arrival,z);
 hips.rotation.set(0,.109*turn,.036*weight);
 for(const leg of legs){
   const swing=leg.s===(beat%2?-1:1);
   const k=swing?beat-1:beat;
   const from=stride*k,to=stride*(k+2-(k===8?.56:0));
   const f=swing?ease(u,.085,.988):0,arc=Math.sin(Math.PI*f);
   const travel=T.MathUtils.lerp(from,to,f)-(k===10?.56*stride:0);
   const toe=swing?ease(u,.025,.34)*(1-ease(u,.34,.65)):0;
   const heel=swing?ease(u,.55,.866)*(1-ease(u,.87,1)):0;
   const angle=.251*toe-.128*heel,px=angle>0?.139:-.064;
   leg.pitch=angle;
   const foot=leg.ankle.copy(leg.foot.userData.bind);
   foot.x=leg.s*(.103+.004*arc);
   const p=3.87+(foot.z+travel+.045)*3.14;
   const sill=(exitFloor(p)-base)/3.14;
   foot.y=foot.y*Math.cos(angle)+px*Math.sin(angle)+sill+(.028-.009*stop)*arc;
   foot.z+=travel+px*(1-Math.cos(angle))+.081*Math.sin(angle);
   const swingArm=leg.s*(-Math.cos(Math.PI*steps-.39))*(1-ease(t,7.03,7.83));
   leg.upper.rotation.set(.296*swingArm+.046+.036*arrival,-.018*leg.s,-leg.s*(.17+.025*arc));
   leg.forearm.rotation.set(-.205+.109*swingArm-.045*arrival,0,-.016*leg.s);
   leg.hand.rotation.set(.08*swingArm-.04*arrival,0,-.05*leg.s);
 }
 settleLegs(hips,legs);
 chest.rotation.set(.057+.015*Math.sin(u*Math.PI)**2+.041*arrival,-.207*turn,-.071*weight);
 head.rotation.set(-.068-.026*arrival,.091*turn,.021*weight);
 return depth;
}
function walk(rig,steps,length,hero,direction){
 const {hips,chest,head,legs,left,right}=rig;
 const beat=Math.floor(steps),u=steps-beat,swing=beat%2?right:left;
 const phase=hero?ease(u,.105,.93):ease(u,.04,.965),lift=Math.sin(Math.PI*phase),stride=length/.135;
 const load=Math.sin(Math.PI*u),weight=-swing.s*load;
 const z=length*(steps<1?.5*steps*steps:steps-.5);
 hips.position.copy(hips.userData.bind);
 hips.position.x+=(hero?.03:.038)*weight*stride;
 hips.position.z+=z;
 hips.position.y+=(hero?-.009+.013*load*load-.004*Math.sin(2*Math.PI*u)
                       :-.026+.022*load*load-.009*Math.sin(2*Math.PI*u))*stride;
 for(const leg of legs){
   const last=leg===swing?beat-1:beat;
   const ahead=leg===swing?phase:0;
   const travel=length*T.MathUtils.lerp(Math.max(0,last),beat+1,ahead);
   const pitch=leg===swing?(hero?.163:.293)*direction*Math.sin(phase*2*Math.PI)*(hero?Math.min(stride,1.14):stride):0;
   leg.pitch=pitch;
   leg.ankle.copy(leg.foot.userData.bind);
   leg.ankle.z+=travel;
   if(leg===swing){
     leg.ankle.y+=(hero?.033:.068)*lift*(hero?Math.min(1.16,stride):stride)+(pitch>0?.162:-.102)*pitch;
     leg.ankle.x+=leg.s*.009*lift*stride;
   }
 }
 const reach=(left.ankle.z-right.ankle.z-(hero?.038:.024))/.135;
 // Shoulders trail the opposite foot. Let the forearm carry on through
 // heel contact instead of stopping the entire upper body on a planted boot.
 const swingAngle=steps*Math.PI;
 const pendulum=hero?reach:-Math.cos(swingAngle-.28)*Math.min(steps,1);
 hips.rotation.set(0,-.09*reach,.042*weight*stride);
 // Limit pelvis height before solving either leg. Feet stay fixed even on wide strides.
 for(const leg of legs){
   const off=leg.socket.copy(leg.thigh.position).applyQuaternion(hips.quaternion);
   const dx=leg.ankle.x-hips.position.x-off.x,dz=leg.ankle.z-hips.position.z-off.z;
   const cap=Math.sqrt(Math.max(0,(leg.femur+leg.calf-.001)**2-dx*dx-dz*dz));
   hips.position.y=Math.min(hips.position.y,leg.ankle.y-off.y+cap);
 }
 for(const leg of legs){
   plant(hips,leg);
   const sweep=pendulum*leg.s;
   leg.upper.rotation.set((hero?.225:.49)*sweep+.046,-.018*leg.s,leg.s*(hero?-.19:.066+.042*load*load));
   leg.forearm.rotation.set(hero?-.18+.086*sweep:-.245+.164*sweep-.087*load*load,0,-.016*leg.s);
   leg.hand.rotation.set((hero?.052:.103)*sweep,0,-.045*leg.s);
 }
 chest.rotation.set(hero?.035+.021*load*load:.042+.043*load*load,hero?.169*reach:.235*pendulum,-.063*weight*stride);
 head.rotation.set(-.044,hero?-.074*reach:-.139*pendulum,.019*weight*stride);
 return z;
}


