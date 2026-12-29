import { MathUtils as M } from 'three';

// Positions in the bind space of the original jacket scan. The third and
// fourth digits share the load, but open a few frames apart on release.
export const digitBones=[
 ['ring',-.221,.434,.242,6],['little',-.217,.403,.242,6],
 ['indexTip',-.171,.512,.249,7],['middleTip',-.168,.467,.25,8],
 ['ringTip',-.165,.442,.25,10],['littleTip',-.167,.414,.25,11]
];
const ramp=(a,b,x)=>M.smoothstep(x,a,b);
const between=(x,a,b,s)=>ramp(a-s,a,x)*(1-ramp(b,b+s,x));
const pulse=(a,b,c,t)=>ramp(a,b,t)*(1-ramp(b,c,t));
export function gripWeights(x,y,z){
 if(x>-.089||x<-.463||y>.718||y<.045)return null;
 const sleeve=between(x,-.373,-.173,.081)*ramp(-.124,.116,z)*between(y,.189,.383,.132);
 // Do not let a corner of the case blend to the chest when the wrist
 // turns sideways. Both knobs and the whole aerial follow the same bone.
 const caseWeight=between(x,-.329,-.106,.016)*ramp(.088,.127,z)*between(y,.357,.582,.032);
 const antenna=between(x,-.207,-.166,.013)*ramp(.154,.181,z)*between(y,.55,.657,.021);
 // Seat the entire transmitter, including the aerial tip, on a single rigid
 // transform. The only bend zone is the cuff below the base of the case.
 const solid=between(x,-.327,-.103,.018)*ramp(.11,.155,z)*between(y,.36,.585,.038);
 const grip=Math.max(sleeve,caseWeight,antenna,solid);
 if(grip<=0)return null;
 const wrist=grip*ramp(.295,.36,y);
 const u=M.clamp((x+.22)/.085,0,1);
 const k=y-.012*u-.005*Math.sin(u*Math.PI);
 const finger=k>.478?0:k>.44?1:k>.411?2:3;
 // Original knuckle creases are welded. Fade back to the palm along
 // each crease, with the index finger free above the radio grille.
 const crease=Math.min(Math.abs(k-.478),Math.abs(k-.44),Math.abs(k-.411));
 const edge=ramp(.244,.26,z)*ramp(-.238,-.205,x)*between(k,.39,.511,.018);
 const free=wrist*edge*(.42+.58*ramp(.0004,.005,crease));
 if(free>.00001){
   const tip=ramp(-.181,-.152,x);
   return [[12+finger,free*tip],[[7,8,10,11][finger],free*(1-tip)],[6,wrist-free],[3,grip-wrist]]
 }
 return [[6,wrist],[3,grip-wrist],[1,ramp(.55,.656,y)]]
}

export function handPerformance(bones){
 const [, , ,arm,,,wrist,index,middle,,ring,little,a,b,c,d]=bones;
 const digits=[index,middle,ring,little],tips=[a,b,c,d];
 return function move(id,time,grasp,weight,tension){
    const final=id==='farewell',opening=id==='call',decision=id==='decision';
    const settle=final?ramp(5.23,6.61,time)-ramp(9.62,10.43,time)+ramp(11.14,12.5,time):0;
    const release=t=>final?ramp(5.28,5.91,t)-ramp(9.66,10.37,t)+ramp(11.1,11.85,t):
      decision?ramp(3.82,4.7,t)-ramp(8.85,9.56,t)+ramp(11.66,12.36,t):
      opening?1-ramp(9.72,10.23,t)+ramp(13.87,14.68,t):ramp(9.76,10.62,t);
    const tremor=final?pulse(4.26,5.39,6.41,time)+pulse(10.21,10.86,11.8,time):opening?pulse(6.54,6.77,7.56,time):0;
    // Index searches for the key before the three spoken replies.
    const search=opening?pulse(9.84,10.08,10.61,time)+pulse(11.23,11.8,12.28,time):
      final?pulse(3.96,4.19,4.58,time)+pulse(10.0,10.27,10.71,time):
      decision?pulse(2.8,3.22,3.93,time)+pulse(9.29,9.61,9.96,time):pulse(.61,1.43,2.31,time);
    const squeeze=M.clamp(tension+.45*weight,0,1);
    // The radio follows a shallow arc toward the breastplate. The sleeve
    // goes first. The palm rolls inward as the fingers stop pressing.
    wrist.rotation.y+=.094*settle+.017*tremor*Math.sin(time*24);
    wrist.rotation.x+=.014*tremor*Math.sin(time*19+.76)-.033*squeeze;
    // Keep the elbow at the seam. Draw the palm in with a shallow arc.
    // Limit the elbow travel even when the fingers relax after an answer.
    const reach=arm.position.y+.039;
    arm.position.y-=.14*reach;
    // The radio is on her right. Raise the casing on her words and let
    // the mass stay there through a short pause, then unkey it.
    const key=opening?ramp(9.73,10.27,time)-ramp(13.24,14.02,time):
      decision?1-ramp(3.79,4.6,time)+ramp(9.38,10.06,time)-ramp(12.09,12.81,time):
      final?ramp(4,4.4,time)-ramp(5.54,6.31,time)+ramp(9.69,10.5,time)-ramp(11.24,12.34,time):
      ramp(.12,.84,time)-ramp(9.31,10.34,time);
    arm.position.y+=.028*key;
    arm.position.x+=.014*key;
    wrist.rotation.x+=.092*key;
    wrist.rotation.z+=.071*key;
    arm.position.z+=.012*grasp-.13*reach;
    arm.rotation.z-=.31*reach;
    if(!final||time<15){
      wrist.rotation.z-=.04*grasp;
      arm.rotation.z-=.041*grasp;
    }
    // She tilts the handset away from the cheek as she turns toward Six.
    // Keep the aerial, case and grip rigid under the same wrist transform.
    const replyClear=final?ramp(3.19,4.18,time)-ramp(4.84,5.92,time):0;
    const countClear=id==='names'?ramp(5.63,6.58,time)-ramp(7.04,8.29,time):0;
    const angle=replyClear+.29*countClear;
    wrist.rotation.z+=.226*angle;
    arm.rotation.z+=.066*angle;
    arm.position.x-=.028*angle;
    arm.position.y-=.041*angle;
    arm.position.y-=.006*tremor*Math.sin(time*16.3+.15);
    arm.rotation.y=.073*settle;
    for(let i=0;i<4;i++){
      const loose=release(time-i*.084);
      const flex=M.clamp(.82*squeeze+.27*grasp+.18*tremor,0,1);
      const relief=.62*loose*(1-.56*flex);
      const roll=relief*Math.sin(time*4.3-.96*i);
      const extend=i===0?search+.46*relief:i===1?.36*search:0;
      // Opposing rotations of the two phalanges let the pad lift
      // without losing contact at the heel of the hand.
      digits[i].rotation.set(.044*roll,[-.137,-.056,-.026,-.077][i]*relief+.034*flex-.095*extend,
        [.097,.017,-.022,-.07][i]+[.203,.074,-.039,-.125][i]*relief+.047*roll-[.132,.064,.019,.006][i]*flex+.169*extend);
      tips[i].rotation.set(.016*flex,-[.193,.104,.062,.074][i]*relief+.039*flex,
        [.118,.049,-.065,-.095][i]*relief-.036*roll-.032*flex+.067*extend);
    }
 }
}
