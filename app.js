const main=document.querySelector('main')
const read=k=>JSON.parse(localStorage.getItem(k)||'[]')
const custom=read('ergflow-plans'), logs=read('ergflow-results')
const plans=[...custom,['Power intervals','Row',6,120,60],['Aerobic base','Bike',1,1800,0],['Sprint repeats','Ski',8,30,30],['Tempo run','Run',3,360,90]]
const escapeText=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;')
const time=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
const duration=([,,n,w,r])=>n*w+(n-1)*r
let interval,active=false
function render(){
 clearInterval(interval)
 active=false
 const page=location.hash.slice(1)
 if(page==='build'){
 main.innerHTML=`<form><h2>Create workout</h2><label>Workout name<input name="title" maxlength="60" required pattern=".*\\S.*"></label><label>Activity<select name="sport"><option>Row</option><option>Ski</option><option>Bike</option><option>Run</option></select></label>
 ${[['Rounds',5,1,100],['Work in seconds',120,1,7200],['Rest between rounds in seconds',60,0,3600]].map(([label,v,min,max],i)=>`<label>${label}<input name="v${i}" type="number" required min="${min}" max="${max}" value="${v}"></label>`).join('')}
 <button class="primary">Save workout</button><a href="#train">Cancel</a></form>`
 main.querySelector('form').onsubmit=e=>{
 e.preventDefault()
 const [name,sport,...values]=new FormData(e.target).values()
 const plan=[name.trim(),sport,...values.map(Number)]
 custom.unshift(plan)
 localStorage.setItem('ergflow-plans',JSON.stringify(custom))
 plans.unshift(plan)
 location.hash='train'
 }
 }else if(page==='log'){
 main.innerHTML='<h2>Training log</h2>'+ (logs.length?logs.map(([name,sport,date,seconds,meters])=>`<article><small>${sport} · ${new Date(date).toLocaleDateString()}</small><h3>${escapeText(name)}</h3>${time(seconds)} elapsed ${meters?' · '+meters+' m':''}</article>`).join(''):'<p>Your first saved session will appear here.</p><a class="primary" href="#train">Choose a workout →</a>')
 }else{
 main.innerHTML=page==='train'?'<h2>Workout library</h2>':`<section class="hero"><small>Row　/　Ski　/　Bike　/　Run</small><h1>Find your<br>rhythm.</h1><p>Build your own intervals, follow the timer and keep every session in one training log.</p><a href="#train">Start training　→</a></section><h2>Try a workout</h2>`
 main.innerHTML+='<div class="grid">'+plans.map(([name,sport,n,w,r],i)=>`<article><small>${sport} · ${time(duration(plans[i]))}</small><h3>${escapeText(name)}</h3><p>${n} × ${time(w)} work ${n>1?' · '+time(r)+' rest':''}</p><div class="bars">${'<i></i>'.repeat(Math.min(n,12)*2-1)}</div><button onclick="run(${i})">▶　Start workout</button></article>`).join('')+'</div>'
 }
 scrollTo(0,0)
}
function run(i){
 const plan=plans[i],[name,sport,n,w,r]=plan,total=duration(plan)
 let start=Date.now(),elapsed=0,paused=false
 active=true
 main.innerHTML=`<div class="panel"><small>${sport}</small><h2>${escapeText(name)}</h2><b></b><h1></h1><button class="primary">Pause</button><button>Finish</button></div>`
 scrollTo(0,0)
 const [toggle,end]=main.querySelectorAll('button')
 function tick(){
 if(paused)return
 elapsed=Math.min(total,Math.floor((Date.now()-start)/1000))
 if(elapsed>=total)return finish()
 const offset=elapsed%(w+r)
 main.querySelector('b').textContent=(offset<w?'Work':'Rest')+' · Round '+(1+Math.floor(elapsed/(w+r)))+' of '+n
 main.querySelector('h1').textContent=time((offset<w?w:w+r)-offset)
 }
 function finish(){
 clearInterval(interval)
 main.innerHTML=`<form><h2>Session summary</h2><p>${escapeText(name)} · ${time(elapsed)} elapsed including rest</p><label>Distance in meters (optional)<input type="number" min="0" name="meters"></label><button class="primary">Save result</button><button type="button" onclick="render()">Discard</button></form>`
 main.querySelector('form').onsubmit=e=>{
 e.preventDefault()
 logs.unshift([name,sport,Date.now(),elapsed,e.target.meters.value])
 localStorage.setItem('ergflow-results',JSON.stringify(logs))
 active=false
 location.hash='log'
 }
 }
 toggle.onclick=()=>{
 if(paused)start+=Date.now()-paused
 paused=paused?false:Date.now()
 toggle.textContent=paused?'Resume':'Pause'
 }
 end.onclick=finish
 interval=setInterval(tick,150)
 tick()
}
window.onhashchange=render
window.onbeforeunload=e=>{if(active)e.preventDefault()}
render()
document.addEventListener('click',e=>{
 if(active && e.target.closest('a')){
 if(!confirm('Discard this session and leave?'))e.preventDefault()
 else render()
 }
})
