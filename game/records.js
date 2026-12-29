// The incident log always describes events the player has already seen.
const chapters=[
 [0,'The call','ARGUS locked the shelters and reported no survivors. Your daughter Lina called from inside. Six was guarding the door. He let her out. You shot the three guards chasing them.',
 'ARGUS sealed the shelters to protect its servers. Your bullet’s steering chip survived. Recover it so you can guide your last round through its shield.'],
 [1,'The evacuation','Lina is with Six. They’re looking for the missing shelter records. You recovered the chip. Noor, Ravi and Anya need a ride to the ferry.',
 'Park in the circle at Shelter Six and help the passengers into the car. Hold Fire to track nearby threats. Your roof gun has its own ammunition.'],
 [2,'Three aboard','Noor, Ravi and Anya are riding with you. The ferry shuttle is on the east bank. A guard controls the roadblock at the exchange.','Use your roof gun against the guard. When the barrier retracts, drive through the intersection.'],
 [3,'Get to the pier','The exchange is clear. Keep all three passengers safe.','Follow the route to the east pier. Brake at the pickup point to let them out.'],
 [4,'Nobody on the list','You brought three survivors to the pier. The shuttle crew won’t take them. ARGUS erased their names. Lina found a record of everyone Six rescued, scratched into his arm.',
 'Match Lina’s evidence to the city records. Send the corrected list to the crew so the ferry can leave.'],
 [7,'One last round','The ferry has the list. Those families are safe. Others are still locked inside shelters across the city. Only a guided shot can get through the shield around ARGUS.',
 'Neutralize the guard at the tram depot. Refit the steering chip to your last round and charge it.'],
 [9,'A way through','The round is ready, but ARGUS is changing its shield codes. You have until lockdown to get the new codes to your rifle.',
 'Cross the scanner at 40 km/h for code one. Defend the transmitter at Freight for code two. Each side relay adds 20 seconds.'],
 [13,'The price','The codes reached your rifle. Lina has discovered that Six’s heart runs on the same network as the shelter locks. Destroying ARGUS will switch him off.',
 'Check for a way to disconnect Six. Then clear the north rooftop. The last bullet must pass through two openings in the shield and destroy the command core.'],
 [15,'Free ride','Join an evacuation escort, silence a jammer or race against the clock. The map also lets you choose your own route.',
 'Your gun reloads every nine rounds. Use the scope for distant targets. Break line of sight to repair damage. Stop to change vehicles.']
];
export function recap(n){
 return chapters.filter(([at])=>at<=n).at(-1)
}
const records={
 4:['01   /   East records','Find Lina’s tag','Lina reads the number on her wristband over the radio. Shelter 06, tag 12. Find the entry that ARGUS marked dead.',
 ['06 – 21   /   Anya','06 – 12   /   Lina','08 – 12   /   Ivo'],1,
 'Check both numbers. Shelter 06, tag 12.',
 'Lina is calling from the records office. At 03:47 ARGUS listed Lina as dead and ordered Six to guard the door. His log records three knocks from inside. Check the other wristbands.','Save her tag'],
 5:['02   /   Municipal archive','Rebuild the passenger list','Lina sent a photo of Six’s arm. Match the three passengers to the crossed-out names, from top to bottom.',
 ['09   /   Ravi','32   /   Noor','21   /   Anya'],0,
 'Check the wristbands. Noor, Anya, then Ravi.',
 'Three knocks mean someone is alive. Six answered each call and carved the names into his arm so ARGUS couldn’t erase them. Send the list to the crew.','Attach Lina’s photo'],
 6:['03   /   Port authority','Get them aboard','ARGUS keeps erasing the list. Bypass the registry. Tune the radio to the ferry at 87.6 MHz, then transmit both files.',
 ['Transmit to the ferry'],0,
 'No response. Adjust the dial to 87.6 MHz.',
 'The crew confirms all three names. The shuttle can take them to the ferry. Other shelters are still locked. You’ll have to bring down ARGUS to open them.','Authorize boarding'],
 13:['04   /   Network control','Can you save Six?','Six disconnected his orders from ARGUS, but his battery is dead. The locks power his heart. Cut the current and every gate opens. Six will stop.',
 ['Save his last recording for Lina','Let the recording go'],null,'',
 'Lina’s radio has his signal. She can play it back after the shutdown.','Go to the roof']
};
export function terminal(n,done,review=false){
 const box=document.createElement('dialog');box.id='terminal';box.setAttribute('aria-labelledby','fileTitle');
 box.innerHTML='<form><header><strong></strong><button type="button" class="exit" aria-label="Return to street">×</button></header><h2 id="fileTitle"></h2><p></p><div class="answers"></div><aside role="status"></aside></form>';
 document.getElementById('game').append(box);
 const get=q=>box.querySelector(q),stack=get('.answers'),msg=get('aside');
 let ended=false;
 const finish=ok=>{if(ended)return;ended=true;box.close();box.remove();done(ok)};
 get('.exit').onclick=()=>finish(false);
 box.oncancel=e=>{e.preventDefault();finish(false)};
 box.onkeydown=e=>{
   if(e.repeat)return;
   if(/^[123]$/.test(e.key)){e.preventDefault();stack.children[+e.key-1]?.click()}
 };
 function button(label,i,click){
   const b=document.createElement('button');b.type='button';
   const tag=document.createElement('b');tag.textContent=i;
   b.append(tag,label);b.onclick=click;stack.append(b);return b
 }
 const [,title,report,next]=recap(n);
 const [place,heading,info,options,key,feedback,success,submit]=review?['Incident log    /    '+(n<15?'Lina’s father':'District'),title,report]:records[n];
 get('strong').textContent=place;get('h2').textContent=heading;get('p').textContent=info;
 let order=0,dial;
 if(!review&&n===6){
   const control=document.createElement('label');control.className='tuner';
   control.innerHTML='<output></output><input aria-label="Radio frequency" type="range" min="860" max="900" value="889" step="1"><small>86.0 MHz　　/　　90.0 MHz</small>';
   get('form').insertBefore(control,stack);
   dial=control.querySelector('input');
   dial.oninput=()=>{
    const locked=dial.value==='876';
    control.querySelector('output').textContent=(dial.value/10).toFixed(1)+' MHz'+(locked?'    •    FERRY':'');
    control.classList.toggle('locked',locked);
    msg.textContent=locked?'Direct link established.':''
   };dial.oninput()
 }
 if(!review&&n===5){
   box.classList.add('withPhoto');
   const photo=document.createElement('figure');photo.className='rosterPhoto';
   const shot=document.createElement('img');shot.src='./art/six-register.jpg';
   shot.width=840;shot.height=510;shot.alt='Six’s arm. Noor, Anya and Ravi are crossed off. Lina is the last name.';
   const caption=document.createElement('figcaption');caption.textContent='Lina   /   Incoming photo';
   photo.append(shot,caption);
   get('form').insertBefore(photo,stack)
 }
 if(!review&&n===13){
   box.classList.add('sacrifice');
   const circuit=document.createElement('div');circuit.className='circuit';
   circuit.innerHTML='<div><span>Power source</span><b>ARGUS</b></div><div><span>Shelter gates</span><b>Sealed</b></div><div><span>Six’s heart</span><b>Online</b></div><button type="button" aria-pressed="false">Preview shutdown</button>';
   const preview=circuit.querySelector('button');
   preview.onclick=()=>{
     const cut=circuit.classList.toggle('shutdown');
     preview.setAttribute('aria-pressed',String(cut));
     get('h2').textContent=cut?'After you fire':heading;
     preview.textContent=cut?'Show live power':'Preview shutdown';
     const [source,gates,six]=circuit.querySelectorAll('b');
     source.textContent=cut?'Offline':'ARGUS';
     gates.textContent=cut?'Open':'Sealed';six.textContent=cut?'Stopped':'Online'
   };
   get('form').insertBefore(circuit,stack)
 }
 if(review){
   msg.textContent=next;get('form').insertBefore(msg,stack);
   button('Back to the road','↵',()=>finish(false))
 }else options.forEach((option,i)=>{
   const b=button(option,i+1,()=>{
     if(n===5){
       if([1,2,0][order]!==i){msg.textContent=feedback;return}
       b.disabled=true;b.classList.add('matched');order++;
       if(order<3){msg.textContent=order+' / 3 matched';return}
     }
     if(n===6){
       if(dial.value!=='876'){msg.textContent=feedback;dial.focus();return}
       dial.parentElement.remove()
     }
     if(key!=null&&i!==key){
        b.disabled=true;msg.textContent=feedback;get('.answers button:not([disabled])')?.focus();return
     }
     if(n===4)window.dispatchEvent(new Event('lb-record'));
     const saved=key===null&&i===0;
     get('.circuit')?.remove();
     stack.replaceChildren();get('p').textContent=key===null&&!saved?'The names on the ferry list are safe. Six’s last message will disappear when you fire.':success;
     get('strong').textContent=key==null?'Six   /   No independent power':n===5?'Confirmed    /    Three survivors':'Confirmed    /    '+option;
     msg.textContent='';box.classList.add('verified');
     button(submit,'→',()=>finish(saved?'archive':true)).focus()
   })
 });
 box.showModal();(dial||stack.firstChild).focus({preventScroll:true});
}
