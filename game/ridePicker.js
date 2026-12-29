const css=document.createElement('link');
css.rel='stylesheet';css.href=new URL('./ridePicker.css',import.meta.url);
document.head.append(css);
export function chooseRide(){
 return new Promise(done=>{
   const picker=document.createElement('dialog');
   picker.id='ridePicker';picker.setAttribute('aria-labelledby','rideTitle');
   picker.innerHTML=`<article>
    <header>02 &nbsp; / &nbsp; West approach</header>
    <h2 id="rideTitle">Choose your ride</h2>
    <section>
     <button data-ride="car"><span><kbd>1</kbd>Car</span><i></i><strong>Evacuation</strong><small>Carry all three survivors</small></button>
     <button data-ride="bike"><span><kbd>2</kbd>Bike</span><i></i><strong>Rapid response</strong><small>Faster, tighter turns</small></button>
    </section>
    <footer>Switch at any stop with ${document.body.dataset.mode==='touch'?'the Car or Bike button':'V'}. The pickup requires a car.</footer>
   </article>`;
   document.getElementById('game').append(picker);
   const buttons=[...picker.querySelectorAll('button')];
   const take=b=>{if(picker.open){picker.close();picker.remove();done(b.dataset.ride)}};
   for(const b of buttons)b.onclick=()=>take(b);
   picker.oncancel=e=>{e.preventDefault();take(buttons[0])};
   picker.onkeydown=e=>{
     e.stopPropagation();
     if(e.repeat){e.preventDefault();return}
     if(e.key==='1'||e.key==='2')take(buttons[+e.key-1]);
     if(e.key.startsWith('Arrow')){e.preventDefault();buttons[document.activeElement===buttons[0]?1:0].focus()}
   };
   picker.showModal();buttons[0].focus({preventScroll:true})
 })
}
