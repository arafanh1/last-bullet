import {phones} from './speechMarks.js';

// Jaw opening, lip rounding (negative = spread), upper lip lift, and
// neighbouring influence in milliseconds. The contacts below take priority
// over blended vowels, including quiet stops and voiced, closed-mouth /m/.
const target={
  a:[.88,-.17,.32,50], æ:[.83,-.45,.39,50], ɑ:[.89,.04,.29,48],
  ʌ:[.61,-.12,.29,46], ɛ:[.58,-.44,.48,46], e:[.48,-.56,.62,44],
  i:[.305,-.82,.71,48], ɪ:[.34,-.51,.51,44], ᵻ:[.26,-.31,.38,39],
  ə:[.37,.01,.26,39], ɚ:[.37,.37,.23,46], ɜ:[.45,.25,.24,47],
  ɔ:[.64,.57,.14,56], o:[.53,.74,.12,54], ʊ:[.345,.75,.09,48],
  u:[.355,.94,.08,51], w:[.18,1,.07,57], ɹ:[.29,.53,.2,45],
  j:[.24,-.37,.38,44], h:[.29,.015,.18,32], k:[.31,-.04,.21,37],
  d:[.215,-.21,.41,34], t:[.181,-.24,.54,31], n:[.18,-.14,.26,40],
  ŋ:[.23,.01,.19,40], l:[.31,-.28,.54,43],
  s:[.192,-.41,.91,38], z:[.205,-.35,.78,39], ʃ:[.232,.62,.59,45],
  θ:[.26,-.18,.76,32], ð:[.246,-.11,.63,31],
  f:[.22,-.28,1,31],v:[.23,-.25,.94,35],
  p:[0,.05,0,32], b:[0,.03,0,33], m:[0,.01,0,40]
};
const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
const envelope=(t,a,b,pre,post)=>ease((t-a+pre)/pre)*ease((b+post-t)/post);

// Evaluate from the original audio clock on every frame. No integration,
// so dropped frames, seek, skip and replay do not shift the mouth.
export function speakLina(rig,chin,id,seconds,energy){
 const seq=phones[id],ms=seconds*1000;
 let open=0,round=0,lift=0,sum=0,active=0,seal=0,tuck=0;
 if(seq)for(const [sound,a,b] of seq){
   if(a>ms+125)break;
   if(b<ms-105)continue;
   const [jaw,lips,teeth,blend]=target[sound];
   const contact=sound==='m'||sound==='p'||sound==='b';
   // Leading motion and a slower release keep the lips moving through a
   // gliding vowel, without showing the next word early across a breath.
   const lead=lips>.5?28:jaw>.41?17:9;
   const influence=envelope(ms+lead,a,b,blend+10,blend+16);
   if(contact)seal=Math.max(seal,envelope(ms,a-4,b-3,48,40));
   if(sound==='f'||sound==='v')tuck=Math.max(tuck,envelope(ms,a-5,b-1,44,38));
   // Release a held vowel into its next consonant. Peaks just before
   // mid-vowel, then the jaw closes ahead of the audible tail.
   const sustain=(jaw>.41||sound==='u'||sound==='i')*ease((b-a-70)/94);
   const phase=Math.min(1,Math.max(0,(ms-a)/(b-a)));
   const dwell=sustain*(.20*(1-ease(phase/.32))+.32*ease((phase-.42)/.63));
   open+=jaw*influence*(1-dwell);round+=lips*influence*(1-.44*dwell);lift+=teeth*influence*(1-dwell);sum+=influence;
   active=Math.max(active,envelope(ms,a,b,81,82));
 }
 const norm=active/Math.max(1,sum);
 // Energy adjusts stress inside each sound. It never decides whether lips
 // meet. Maintain a slight jaw follow-through beneath the lip seal.
 const stress=.84+.17*Math.min(1,energy);
 const amount=open*norm*stress;
 const depth=(amount*(1-tuck)+.248*tuck)*(1-seal);
 rig.value=depth;
 rig.shape.value=(round*(round>0?1.19:1)*norm*(1-.81*tuck)-.13*tuck)*(1-.94*seal);
 rig.articulation.value.set(tuck,Math.max(tuck,lift*norm)*(1-seal),seal);
 chin.rotation.x=.061*depth+.011*amount*seal;
}
