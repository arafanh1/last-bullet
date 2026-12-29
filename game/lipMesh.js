// Separate the two sides of the closed mouth on the imported talking scan.
// At rest both edges interpolate the same UVs, normal and position. An inner
// fold follows each lip behind the incisors to keep the opening closed in profile.
import * as T from 'three';
const S=(lo,hi,v)=>T.MathUtils.smoothstep(v,lo,hi);
const lipLine=x=>{
 const u=Math.abs((x-.0065)/.039);
 return .6872-.00515*S(.11,1,u)-.00051*(1-S(0,.17,u))+.00041*Math.sin((x-.0065)*78);
};

export function separateLips(g){
 const {position:p,normal:n,uv}=g.attributes;
 const edges=new Float32Array(p.count*3);
 const index=g.index.array,triangles=[],cuts=new Map(),extra=[];
 const edgeDist=i=>p.getY(i)-lipLine(p.getX(i));
 const local=i=>p.getY(i)>.652 && p.getY(i)<.714 && p.getZ(i)>.129 && Math.abs(p.getX(i)-.0065)<.064;
 // The corners stay together. Keep the philtrum and chin outside the opening.
 for(let i=0;i<p.count;i++)if(local(i)){
   const d=edgeDist(i);
   edges[i*3]=d<0?-1:1;
   edges[i*3+1]=Math.abs(d);
 }
 function cross(a,b){
   if(a>b)[a,b]=[b,a];
   const key=a*p.count+b;
   if(cuts.has(key))return cuts.get(key);
   const t=edgeDist(a)/(edgeDist(a)-edgeDist(b));
   const start=p.count+extra.length;
   // Two verges and two inner rings. The last two vertices meet behind the teeth.
   for(const depth of [0,.20,1])for(const side of [-1,1])extra.push({a,b,t,side,depth});
   cuts.set(key,start);return start;
 }
 for(let i=0;i<index.length;i+=3){
   const a=index[i],b=index[i+1],c=index[i+2];
   if(!(local(a)||local(b)||local(c)) || Math.min(p.getZ(a),p.getZ(b),p.getZ(c))<.12){
     triangles.push(a,b,c);continue
   }
   const sa=edgeDist(a)>=0,sb=edgeDist(b)>=0,sc=edgeDist(c)>=0;
   if(sa===sb&&sb===sc){triangles.push(a,b,c);continue}
   const [u,v,w]=sa===sb?[c,a,b]:sb===sc?[a,b,c]:[b,c,a];
   const A=cross(u,v),B=cross(u,w),hi=+(edgeDist(u)>=0),lo=1-hi;
   triangles.push(u,A+hi,B+hi, A+lo,v,w,A+lo,w,B+lo);
   for(let k=0;k<4;k+=2){
     const x=A+hi+k,y=B+hi+k,r=A+lo+k,t=B+lo+k;
     triangles.push(y,x,x+2,y,x+2,y+2, r,t,t+2,r,t+2,r+2);
   }
 }
 const count=p.count+extra.length;
 const marks=new Float32Array(count*3);marks.set(edges);
 for(const [key,attr] of Object.entries(g.attributes)){
   const size=attr.itemSize,buffer=new attr.array.constructor(count*size);
   buffer.set(attr.array);
   for(let j=0;j<extra.length;j++){
     const {a,b,t,side,depth}=extra[j],k=(p.count+j)*size;
     for(let c=0;c<size;c++)buffer[k+c]=T.MathUtils.lerp(attr.array[a*size+c],attr.array[b*size+c],t);
     if(key==='skinWeight'){
       buffer[k]=1;buffer[k+1]=buffer[k+2]=buffer[k+3]=0;
     }
     if(key==='skinIndex'){
       buffer[k]=1;buffer[k+1]=buffer[k+2]=buffer[k+3]=0;
     }
     if(key==='position'){
       marks[k]=side;marks[k+1]=0;marks[k+2]=depth;
     }
   }
   g.setAttribute(key,new T.BufferAttribute(buffer,size,attr.normalized));
 }
 g.setIndex(triangles);
 g.setAttribute('lipEdge',new T.BufferAttribute(marks,3));
}

// Opening moves the lower vermilion further than the upper one. Rounding
// brings the corners inward and the mouth forward. Labiodentals tuck the
// lower lip against the upper incisors. The jaw bone moves the chin beneath.
export const sculpt=`
 #ifdef LINA_LIPS
   insideLip=lipEdge.z;
   if(lipEdge.x!=0.){
     float top=step(0.,lipEdge.x);
     float side=abs(u);
     // On /u/ the lateral lip surfaces meet while the centre stays
     // open. Keep the middle of an unrounded vowel wide.
     float purse=smoothstep(.32,1.12,shape);
     float aperture=1.-smoothstep(.35,1.,side*(1.+.24*shape+.82*purse));
     float edge=(1.-smoothstep(.81,1.03,side));
     float weight=(1.-smoothstep(.002,.024,lipEdge.y))*edge;
     float part=opening*weight*aperture;
     float tuck=articulation.x;
     float lift=mix(-.0115+.005*tuck,.0038+.0031*articulation.y+.007*tuck,top);
     float breadth=(smoothstep(.02,.75,side)*(1.-smoothstep(.75,1.48,side)));
     float press=articulation.z;
     float pursed=shape*weight;
     float curve=mix(1.-.08*u,1.+.066*u,top);
     float mouthX=-shape*.0071*sign(u)*breadth*mouth;
     transformed.x+=mouthX;
     transformed.y+=part*lift*curve;
     transformed.y-=lipEdge.x*press*.0012*weight*smoothstep(0.,.005,lipEdge.y);
     transformed.z+=.0067*pursed+.0014*part-(1.-top)*tuck*.0083*weight*(1.-smoothstep(.002,.013,lipEdge.y));
     transformed.z-=part*.002*smoothstep(.0,.28,side);
     if(lipEdge.z>0.){
       float inner=smoothstep(.19,.99,lipEdge.z);
       transformed.y-=part*lift*curve*inner;
       transformed.y-=inner*.0035*weight;
       transformed.z-=lipEdge.z*.033*edge;
     }
   }
 #endif
`;
