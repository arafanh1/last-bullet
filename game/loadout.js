// Loaner equipment unlocked by the highest number of confirmed kills in a run.
// Rank bonuses come from combat. A kit changes ratios, never ammo or current HP.
const storage='lb.kit.18';
const options=[
 {name:'Patrol',need:0,normal:1,aim:1,damage:1,interval:1,detail:'Standard armor and fire rate. Use the scope to break a Warden’s charge.'},
 {name:'Interceptor',need:3,normal:.79,aim:1.42,damage:1,interval:1,detail:'42% more scoped damage. Unscoped shots lose 21% of their damage.'},
 {name:'Bulwark',need:6,normal:1,aim:1,damage:.69,interval:1.25,detail:'Take 31% less damage. Your weapon fires 20% slower.'}
];
let record=0,index=0;
try{
 const d=JSON.parse(localStorage.getItem(storage));
 if(d&&Number.isInteger(d.record)&&d.record>=0){
   record=d.record;
   if(Number.isInteger(d.index)&&options[d.index]?.need<=record)index=d.index
 }
}catch{}
function save(){try{localStorage.setItem(storage,JSON.stringify({index,record}))}catch{}}
export function unlock(kills){
 if(kills<=record)return '';
 const prev=record;record=kills;save();
 return options.find(item=>item.need>prev&&item.need<=record)?.name||''
}
export const kit=()=>options[index];
const $=id=>document.getElementById(id);
export function setLabel(){
 $('gear').textContent='Loadout   /   '+kit().name
}
export function armory(done){
 const modal=document.createElement('dialog');modal.id='armory';
 modal.setAttribute('aria-labelledby','gunTitle');
 modal.innerHTML='<article><header><span>Vehicle systems</span><button aria-label="Close loadout" class="exit">×</button></header><h2 id="gunTitle">Field loadout</h2><p></p><div></div><footer>Marks II, III and IV improve reload, damage and repair at 3, 6 and 10 takedowns in a run.</footer></article>';
 $('game').append(modal);
 modal.querySelector('p').textContent='Best run   /   '+record+' down   ·   Unlocks carry over to Free Ride.';
 const list=modal.querySelector('div'),buttons=[];
 function exit(){
   if(!modal.open)return;
   modal.close();modal.remove();setLabel();done()
 }
 for(const [i,k] of options.entries()){
   const b=document.createElement('button');
   b.innerHTML='<strong></strong><span></span><small></small>';
   b.querySelector('strong').textContent=k.name;
   b.disabled=record<k.need;
   b.querySelector('span').textContent=i===index?'Equipped':b.disabled?k.need+' takedowns':'Equip';
   b.querySelector('small').textContent=k.detail;
   b.setAttribute('aria-pressed',i===index);
   b.onclick=()=>{if(!b.disabled){index=i;save();exit()}};
   list.append(b);buttons.push(b)
 }
 modal.querySelector('.exit').onclick=exit;
 modal.oncancel=e=>{e.preventDefault();exit()};
 modal.onkeydown=e=>{
   e.stopPropagation();
   if(e.code==='KeyL'||e.code==='Escape'){e.preventDefault();exit();return}
   if(['ArrowUp','ArrowDown'].includes(e.code)){
     e.preventDefault();
     const available=buttons.filter(b=>!b.disabled);
     const i=available.indexOf(document.activeElement);
     available[(i+available.length+(e.code==='ArrowUp'?-1:1))%available.length].focus()
   }
 };
 modal.showModal();buttons[index].focus()
}
