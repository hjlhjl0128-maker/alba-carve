// ALBA Waves demo · MIT · Copyright (c) 2026 hjlhjl0128-maker
(function(){
'use strict'
const $=id=>document.getElementById(id)
function failure(error){
  $('problem').hidden=false
  $('problem').textContent='WebGL 2 · '+String(error.message||error).slice(0,430)
}
try {
 const sea=AlbaWaves.create($('ocean'),{quality:innerWidth<700?'low':'high'})
 const buoy=makeBuoy(sea),timeline=$('clock'),probe=$('probe')
 const modes=['barrel','float','cut']
 let ko=navigator.language.startsWith('ko')
 let mode='barrel',playing=!matchMedia('(prefers-reduced-motion: reduce)').matches
 let t=19.65,previous,rate=.5,dirty=true,stamp=-1,profile
 const start=+timeline.min,end=+timeline.max
 const offline=location.protocol==='file:'
 if(offline)$('download').href='./alba-waves.js'
 function resize(){
   const ratio=Math.min(devicePixelRatio,1600/innerWidth,1000/innerHeight)
   sea.resize(innerWidth,innerHeight,ratio)
   dirty=true
 }
 function labels(){
   document.documentElement.lang=ko?'ko':'en'
   $('lang').textContent=ko?'EN':'한국어'
   $('docs').textContent=ko?'사용법':'Docs'
   $('download').firstElementChild.textContent=offline?'JS ↓':ko?'소스 받기':'Get kit'
   $('label').textContent=ko?'파도 단면 / X–Y':'SECTION / X–Y'
   $('probeLabel').textContent=ko?'측정 위치':'Probe X'
   modes.forEach((name,i)=>$(name).textContent=(ko?['배럴','부표','파도 단면']:['Barrel','Buoy','Cross section'])[i])
   dirty=true
 }
 function play(value){
   playing=value;previous=undefined
   $('icon').setAttribute('d',playing?'M6 4h4v16H6zM14 4h4v16h-4z':'M6 3l15 9-15 9z')
   $('toggle').setAttribute('aria-pressed',String(value))
 }
 function fill(el){
   el.style.setProperty('--fill',((+el.value-el.min)/(el.max-el.min)*100)+'%')
 }
 function select(name){
   mode=name
   modes.forEach(x=>$(x).setAttribute('aria-pressed',String(name===x)))
   $('panel').hidden=name!=='cut'
   if(name==='cut'){
     // Hold a reproducible fold. A change of X reveals the three crossings.
     play(false);t=21.32;probe.value=-9.5
   }else{
     t=19.65;play(!matchMedia('(prefers-reduced-motion: reduce)').matches)
   }
   dirty=true
 }
 function inspect(x,z,anchor) {
   if(stamp!==t){
     profile=sea.section(anchor-7,z,38,600)
     stamp=t
   }
   const layers=sea.sample(x,z)?.layers||[]
   $('count').textContent=ko?'교점 '+layers.length+'개':layers.length+' '+(layers.length===1?'hit':'hits')
   $('caption').textContent=layers.length>1
     ? (ko?'같은 위치에 높이가 여러 개입니다. 부표는 가장 아래쪽 수면을 따라갑니다.':'Several heights share this X and Z. The buoy follows the lowest surface.')
     : (ko?'선을 좌우로 움직여 말린 파도 안쪽의 높이를 비교해 보세요.':'Drag the line across the fold to compare the water heights.')
   $('info').textContent='X '+x.toFixed(2)+' m  /  Z '+z.toFixed(2)+' m'
   const canvas=$('graph'),ctx=canvas.getContext('2d')
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(canvas.width!==2*w||canvas.height!==2*h){canvas.width=2*w;canvas.height=2*h}
   ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,w,h)
   const px=x=>(x-anchor+18)/22*w,py=y=>(10-y)/13*h
   ctx.strokeStyle='#ffffff29';ctx.lineWidth=1
   for(let n=0;n<=8;n+=4){
     ctx.beginPath();ctx.moveTo(0,py(n));ctx.lineTo(w,py(n));ctx.stroke()
   }
   ctx.strokeStyle='#9cf2d7';ctx.lineWidth=2;ctx.beginPath()
   for(const p of profile)ctx.lineTo(px(p.x),py(p.height))
   ctx.stroke()
   const line=px(x)
   ctx.strokeStyle='#ffcf83';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(line,0);ctx.lineTo(line,h);ctx.stroke()
   const dir=line>w*.65?-1:1
   ctx.font='12px Consolas,monospace';ctx.textAlign=dir===1?'left':'right'
   let last=1
   for(const hit of [...layers].reverse()){
     const y=py(hit.height),labelY=Math.max(12,y+3,last+14)
     ctx.fillStyle='#ffda92';ctx.beginPath();ctx.arc(line,y,3.3,0,Math.PI*2);ctx.fill()
     const label=hit.height.toFixed(2)+' m'
     ctx.strokeStyle='#031b27';ctx.lineWidth=4;ctx.strokeText(label,line+dir*10,labelY)
     ctx.fillText(label,line+dir*10,labelY)
     last=labelY
   }
   fill(probe)
 }
 function draw(){
   sea.setTime(t)
   const z=106+(t-19.65)*15/1.67
   const anchor=AlbaWaves.ridgeAt(z,t)
   const view=sea.cameraAt(t,z)
   if(mode==='float'){
     const x=anchor-9.5
     const p=buoy.update(x,z)
     view.eye=[x-.45,2.06,z-5]
     view.target=[x+.26,.68,z]
     view.draw=buoy.draw
     $('info').textContent=p?'Y '+p.height.toFixed(2)+' m':'—'
   }else if(mode==='cut'){
     inspect(anchor+(+probe.value),z,anchor)
   }else $('info').textContent='WEBGL 2  /  MIT'
   sea.render(t,view)
   timeline.value=t
   fill(timeline);$('time').textContent=t.toFixed(2)+' s'
 }
 function animate(now){
   if(playing){
     if(previous!=null)t+=Math.max(0,Math.min((now-previous)*.001,.09))*rate
     if(t>end)t=start+(t-end)
     previous=now
   }
   if(playing||dirty){
     try{draw()}catch(e){failure(e);return}
     dirty=false
   }
   requestAnimationFrame(animate)
 }
 for(const name of modes)$(name).onclick=()=>select(name)
 $('lang').onclick=()=>{ko=!ko;labels()}
 $('toggle').onclick=()=>play(!playing)
 $('reset').onclick=()=>{t=mode==='cut'?21.32:19.65;probe.value=-9.5;dirty=true}
 $('speed').onclick=()=>{
   rate=rate===1?.25:rate*2
   $('speed').textContent=rate+'×'
 }
 $('screen').hidden=!document.fullscreenEnabled
 $('screen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
 timeline.oninput=()=>{t=+timeline.value;play(false);dirty=true}
 probe.oninput=()=>{play(false);dirty=true}
 function setX(e){
   const box=$('graph').getBoundingClientRect()
   probe.value=+probe.min+(e.clientX-box.left)/box.width*(probe.max-probe.min)
   probe.oninput()
 }
 $('graph').onpointerdown=e=>{$('graph').setPointerCapture(e.pointerId);setX(e)}
 $('graph').onpointermove=e=>{if($('graph').hasPointerCapture(e.pointerId))setX(e)}
 window.addEventListener('resize',resize)
 document.addEventListener('visibilitychange',()=>{previous=undefined})
 window.addEventListener('keydown',e=>{
   if(e.code==='Space'&&!e.target.matches('button,input,a')){e.preventDefault();play(!playing)}
 })
 sea.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();play(false);failure('Context lost. Reload to reconnect.')})
 labels();resize();play(playing);requestAnimationFrame(animate)
}catch(e){failure(e)}
})()
