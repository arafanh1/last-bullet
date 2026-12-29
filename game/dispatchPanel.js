import {contracts} from './dispatch.js';

const head=(title,helper)=>{
 const box=document.createElement('dialog');box.id='terminal';box.className='nightDeck';
 box.setAttribute('aria-labelledby','nightTitle');
 box.innerHTML='<section><header><strong>District   /   Night dispatch</strong><button class="exit" type="button" aria-label="Return to road">×</button></header><h2 id="nightTitle"></h2><p></p><div class="calls"></div><footer></footer></section>';
 box.querySelector('h2').textContent=title;box.querySelector('p').textContent=helper;
 document.body.append(box);return box
};
function button(parent,text,action,tag){
 const b=document.createElement('button');b.type='button';b.innerText=text;b.onclick=action;
 if(tag)b.dataset.action=tag;
 parent.append(b);return b
}
function inputs(box,close,press){
 const opened=performance.now();
 const exit=box.querySelector('.exit');
 exit.onclick=()=>close();
 box.oncancel=e=>{e.preventDefault();close()};
 box.onkeydown=e=>{
   if(e.ctrlKey||e.metaKey||e.altKey)return;
   // A driver often brakes one frame after crossing the line. Do not
   // count that Space press as activation of the newly focused button.
   if(e.repeat||e.code==='Space'&&performance.now()-opened<650){e.preventDefault();return}
   if(/^[123]$/.test(e.key)){
     e.preventDefault();press(Number(e.key)-1);return
   }
   if(/^Arrow/.test(e.key)){
     const items=[...box.querySelectorAll('button:not(.exit):enabled')];
     const at=items.indexOf(document.activeElement),diff=['ArrowUp','ArrowLeft'].includes(e.key)?-1:1;
     items[(at+diff+items.length)%items.length]?.focus();e.preventDefault()
   }
   if(e.code==='KeyE'){e.preventDefault();document.activeElement?.click()}
 };
 box.showModal();box.querySelector('button:not(.exit):enabled')?.focus({preventScroll:true});box.scrollTop=0
}
export function board(job,touch,result,done){
 const {stats}=job,active=job.active;
 const name=result?contracts[result.job][0]:job.title;
 const intro=result?result.detail:active?job.goal[4]:'Choose a contract or drive anywhere. Finish a job to earn a field repair.';
 const box=head(result?result.won?'Contract complete':'Contract failed':active?name:'Night dispatch',intro);
 const calls=box.querySelector('.calls'),footer=box.querySelector('footer');
 const close=(action='continue')=>{
   if(!box.open)return;
   box.close();box.remove();done(action)
 };
 function add(tag,label,copy,command){
   const row=button(calls,'',()=>close(command),String(command));
   const badge=document.createElement('b'),span=document.createElement('span'),strong=document.createElement('strong');
   badge.textContent=tag;strong.textContent=label;span.append(strong);
   if(copy){const detail=document.createElement('small');detail.textContent=copy;span.append(detail)}
   row.append(badge,span)
 }
 if(result){
   box.querySelector('header strong').textContent=name+'   /   '+result.elapsed.toFixed(1)+' s'+(result.record?'   •   Personal best':'');
   add(1,result.won?'Next contract':'Retry '+name,'',result.won?'more':'retry');
   add(2,result.won?'Replay '+name:'All contracts','',result.won?'retry':'more');
   add(3,'Back to free ride','','continue');
 }else if(active){
   add(1,'Continue',job.status,'continue');
   add(2,'Restart contract','Return to the starting point.','retry');
   add(3,'Leave contract','Keep driving without a destination.','drop')
 }else{
   box.querySelector('header strong').textContent='District   /   '+stats.wins.reduce((a,b)=>a+b,0)+' completed';
   contracts.forEach(([name,kind,copy],i)=>{
     add(i+1,name+'    /    '+kind,copy,i);
     if(stats.wins[i]){
       const badge=document.createElement('i');badge.textContent='✓ '+stats.wins[i]+'   •   '+stats.best[i].toFixed(1)+' s';
       calls.lastChild.lastChild.firstChild.append(badge)
     }
   })
 }
 if(!result&&stats.packs){
   const fix=()=>close('repair');
   button(footer,(touch?'Use repair':'H   /   Use repair')+'   × '+stats.packs,fix,'repair');
   box.addEventListener('keydown',e=>{if(!e.repeat&&e.code==='KeyH'){e.preventDefault();fix()}})
 }else footer.innerText=result?'Field repairs    '+stats.packs+' / 3':touch?'Tap × to return to your vehicle':'1 – 3    Select     ·     Esc    Return';
 if(!active&&!result)button(footer,'Just drive',()=>close(),'drive');
 inputs(box,close,i=>calls.children[i]?.click())
}

// The signal is always shown and sounded as the same sequence. A replay
// costs only its playback time. Radio input still works with muted sound.
export function decoder(job,touch,done){
 const sequence=job.sequence;
 const box=head('Echo the signal',touch?'Watch the lights. Then tap the buttons in the same order.':'Watch the lights. Then repeat the order with 1, 2 and 3.');
 box.classList.add('decoder');
 const calls=box.querySelector('.calls'),marks=document.createElement('div'),status=document.createElement('output');
 marks.className='codeMarks';marks.setAttribute('aria-hidden','true');
 for(const k of sequence)marks.append(document.createElement('i'));
 calls.before(marks);calls.after(status);
 let time=0,index=0,display=-1,listening=true,flash=0,wrong=false;
 const close=value=>{
   if(!box.open)return;
   box.close();box.remove();done(value)
 };
 function play(){
   time=index=flash=0;listening=true;display=-1;
   for(const b of marks.children)b.textContent='';
   for(const b of calls.children)b.classList.remove('lit');
   status.textContent=wrong?'Missed   /   −5 s. Listen again.':'Incoming burst'
 }
 function light(k){
   const b=calls.children[k];b.classList.add('lit');
   job.note([360,555,832][k],.23)
 }
 function press(k){
   if(listening||!box.open)return;
   if(k!==sequence[index]){
     job.penalty();
     if(job.clock<=0){close('timeout');return}
     wrong=true;play();return
   }
   for(const b of calls.children)b.classList.remove('lit');
   light(k);flash=.2;marks.children[index].textContent=k+1;
   if(++index===sequence.length)close(true)
 }
 for(let i=0;i<3;i++)button(calls,String(i+1),()=>press(i),'tone-'+(i+1));
 button(box.querySelector('footer'),touch?'Replay burst':'R   /   Replay burst',()=>{wrong=false;play()});
 box.addEventListener('keydown',e=>{if(!e.repeat&&e.code==='KeyR'){e.preventDefault();wrong=false;play()}});
 inputs(box,close,press);play();
 const title=box.querySelector('header strong');
 return function tick(dt){
   const reason=job.tick(dt,0);
   if(reason)return close('timeout');
   title.textContent='Dead Air    /    '+Math.ceil(job.clock)+' s';
   if(!listening){
     flash-=dt;
     if(flash<=0)for(const b of calls.children)b.classList.remove('lit');
     return
   }
   time+=dt;
   const t=(time-(wrong?1.2:.68))/.8;
   if(t<0)return;
   const k=Math.floor(t);
   if(k>=sequence.length){
     for(const b of marks.children)b.textContent='';
     listening=wrong=false;status.textContent='Your turn   /   A miss costs 5 s';return
   }
   if(k!==display){
     light(sequence[k]);marks.children[k].textContent=sequence[k]+1;
     status.textContent='Incoming burst    '+(k+1)+' / '+sequence.length;
     display=k
   }
   if(t-k>.68)calls.children[sequence[k]].classList.remove('lit')
 }
}
