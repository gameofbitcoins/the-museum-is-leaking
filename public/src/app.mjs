import {END} from './passage.mjs'
import {viewpoints,viewIndex} from './city.mjs'
import {Passage,DT,C,LENGTH,clamp,smooth,passages,world} from './physics.mjs'
import {buildView} from './view.mjs'
import {MuseumAudio} from './audio.mjs'
import {survey,compareRoutes} from './survey.mjs'
import {Pilot,CrossingPair} from './director.mjs'

const $=id=>document.getElementById(id)
const canvas=document.querySelector('canvas')
const sound=new MuseumAudio()
let scene
try{scene=await buildView(canvas)}
catch(e){$('loading').textContent='The gallery needs WebGL 2 and its artwork. Reload to try again.';throw e}
let game,drag=null,key='',inspection=0,expanded=false,offset=0,debug=false,hidden=false,paused=false
let tour=null,orbit=null,steerId=null,headingKey='',cam,score=-1
let lens=false,actionFinger=null
let pilot=null,pair=null
const bends=new Map()
const walks=new Set()
const options=new URLSearchParams(location.search)
let portrait=options.get('skipper')==='1',focus=+portrait
// Early clicks keep their meaning even if a later room is still in flight.
// Keep the painting animating and tiltable while its destination loads.
let pending=null
function waitFor(phase,run){
  if(scene.ready[phase])return false
  pending={phase,run}
  $('preparing').hidden=false
  label('preparing',(phase==='paris'||phase==='entrance')?'Opening the Seine…':'Opening the other rooms…')
  return true
}
function cancelWait(){
  pending=null;$('preparing').hidden=true
}
function choose(i){
  listen()
  if(i&&!scene.ready.room)return waitFor('room',()=>reset(i))
  reset(i)
}
function startSeine(){
  listen()
  scene.ready.direct=true
  if(waitFor('entrance',startSeine))return
  pilot=null
  if(game.level!==0||game.state!=='aim'||tour||paused||game.time>32)reset(0)
  else clearInput()
  portrait=false;focus=0
  score=-1;expanded=false;inspection=0;game.startAtWindow()
  lens=false
  resetClock();draw()
}
$('seineEntry').onclick=$('repeat').onclick=startSeine
const asset=name=>scene.images[name].src
scene.sideLoad.then(()=>sound.loadScenes()).catch(()=>{})
// Show the front of Marin's expression beside the score while the
// player is looking at his back. No second scene or extra WebGL pass.
const cameo=$('cameo')
const [rim,face]=cameo.querySelectorAll('img')
rim.src=asset('medallion')
scene.files.moods.then(()=>{face.src=asset('moods');return face.decode()}).catch(()=>{})
function showReaction(r){
  cameo.hidden=!r
  if(!r)return
  if(cameo.dataset.pose!==r.kind)cameo.dataset.pose=r.kind
  const elapsed=game.time-r.start
  const appear=smooth(0,.104,elapsed)
  const fade=smooth(0,.20,r.duration-elapsed)
  const bounce=Math.sin(19*elapsed)*Math.exp(-6*elapsed)
  cameo.style.opacity=String(appear*fade)
  cameo.style.transform='translateY('+(9*(1-appear*fade))+'px) scale('+(.81+.19*appear+.135*bounce)+')'
}
const rose=new Image()
rose.src=asset('compass');rose.alt='Compass roses'
// Hidden HUD images otherwise decode on the first drop, while the
// boat is moving. A missing overlay must never block the voyage.
await Promise.allSettled([rim.decode(),rose.decode()])
const points=document.createElement('span');$('count').append(rose,points)
const thumbs=passages.map((l,i)=>{
 const btn=document.createElement('button')
 const image=document.createElement('img')
 image.alt=l.name;image.draggable=false
 // The numbered controls are live while the other paintings arrive.
 btn.dataset.numeral=['I','II','III','IV'][i]
 btn.setAttribute('aria-label',l.name)
 if(scene.ready.room||i===0)image.src=asset(l.art)
 else image.hidden=true
 btn.title=l.name+' · '+l.hint+' ('+(i+1)+')'
 btn.append(image);$('paintings').append(btn)
 btn.onclick=()=>{choose(i);btn.blur()}
 return btn
})
// Each finger owns one frame. A drag redirects its falling sheet without
// changing the course. A tap aims a fresh surge and sets that destination.
function divert(i,course=true){
 if(!game.canDivert||paused||tour)return
 if(pilot&&!game.crossings&&!pilot.angled&&i===1&&course){save();return}
 takeHelm()
 const l=game.leaks[i]
 listen();sound.event('turn',l.landing.x)
 game.bend(i,l.target>0?-.88:.88,course)
}
function takeFrame(e,i){
 if(!game.canDivert||paused||tour||e.button!==0)return
 e.preventDefault();listen()
 e.currentTarget.setPointerCapture(e.pointerId)
 bends.set(e.pointerId,{i,x:e.clientX,angle:game.leaks[i].target,moved:false})
}
function moveFrame(e){
 const f=bends.get(e.pointerId)
 if(!f)return
 const dx=e.clientX-f.x
 if(!f.moved&&Math.abs(dx)<4)return
 if(!f.moved){takeHelm();sound.event('turn',game.leaks[f.i].landing.x)}
 f.moved=true
 game.bend(f.i,f.angle+dx/Math.min(109,innerWidth*.17))
}
function dropFrame(e){
 const f=bends.get(e.pointerId)
 if(!f)return
 bends.delete(e.pointerId)
 if(!f.moved&&e.type==='pointerup')divert(f.i)
}
const jets=passages.map((l,i)=>{
 const btn=document.createElement('button'),img=thumbs[i].querySelector('img').cloneNode()
 btn.title=l.name+' · Drag to tilt or tap to sail here ('+(i+1)+')'
 btn.setAttribute('aria-label',l.name)
 const key=document.createElement('b');key.textContent=i+1
 btn.append(img,key);$('jets').append(btn)
 btn.addEventListener('pointerdown',e=>takeFrame(e,i))
 btn.addEventListener('click',e=>{if(e.detail===0)divert(i)})
 return btn
})
function fillFrames(){
 for(let i=1;i<4;i++){
   const a=thumbs[i].querySelector('img'),b=jets[i].querySelector('img')
   if(!a.hidden||!scene.maps[passages[i].art].image)continue
   a.src=b.src=asset(passages[i].art)
   a.hidden=b.hidden=false
 }
}
scene.sideLoad.then(fillFrames).catch(()=>{})
scene.complete.then(fillFrames).catch(()=>{})
addEventListener('pointermove',moveFrame)
for(const e of ['pointerup','pointercancel','lostpointercapture'])addEventListener(e,dropFrame)
const actionButton=$('maneuver')
actionButton.onpointerdown=e=>{
 if(e.button!==0||paused||tour)return
 takeHelm()
 e.preventDefault();listen()
 actionButton.setPointerCapture(e.pointerId);actionFinger=e.pointerId
 game.action(true)
}
actionButton.onpointerup=actionButton.onpointercancel=actionButton.onlostpointercapture=e=>{
 if(actionFinger===e.pointerId){game.action(false);actionFinger=null}
}
actionButton.onclick=e=>{if(e.detail===0&&!paused&&!tour){game.action(true);game.action(false)}}
$('lens').onclick=()=>{
 if(paused||tour||!(game.canDivert||game.state==='aim'))return
 if(waitFor('room',()=>$('lens').click()))return
 portrait=false;lens=!lens
 $('lens').blur()
}
// Orbit the completed work with an isolated copy of the water. Never
// advance the original helm, score, reaction timer or route in this view.
let returnTour=null
function album(step=0){
  const order=[...game.completed].filter(i=>game.traces[i])
  if(!order.length||paused)return
  clearInput()
  if(tour?.album==null){
    returnTour=tour
    const water=game.previewWater()
    Object.assign(water,{state:'aim',ride:null,returning:false,reaction:null,elapsed:0,
      boat:{...game.boat,stage:'ocean',size:0},chart:false})
    tour={water,range:5.3,album:order[order.length-1]}
    $('album').hidden=false
    if(document.activeElement?.matches(':focus-visible'))$('resumeRoute').focus({preventScroll:true})
  }
  const i=tour.album=order[(order.indexOf(tour.album)+step+order.length)%order.length]
  const w=tour.water
  w.album=i;w.revealStart=w.time=w.basin.time
  w.level=i;w.map=passages[i];w.leak=w.leaks[i]
  label('routeName',passages[i].name)
  label('routeCount',(order.indexOf(i)+1)+' / '+order.length+'   ·   '+game.traces[i].roses+' / 3 roses')
  $('nextRoute').hidden=$('prevRoute').hidden=order.length===1
  resetClock();draw()
}
function leaveAlbum(){
  $('album').hidden=true
  tour=returnTour;returnTour=null
  resetClock();draw()
}
$('routes').onclick=$('logbook').onclick=()=>album()
$('prevRoute').onclick=()=>album(-1)
$('nextRoute').onclick=()=>album(1)
$('resumeRoute').onclick=leaveAlbum
function explore(){
  listen()
  if(waitFor('room',explore))return
  if(game.ride)return reset(0)
  portrait=false;focus=0
  const a=world(game.level,0,4.86)
  tour=tour?null:{yaw:-.95+game.level*Math.PI/2,pitch:.31,range:8.76,x:a.x,z:a.z}
  clearInput()
  draw()
}
$('explore').onclick=explore
function cityView(bay){
  if(waitFor('room',()=>cityView(bay)))return
  if(game.ride)return
  if(!tour)explore()
  clearInput()
  const index=tour.city?(viewIndex(tour.city)+1)%viewpoints.length:0
  tour.city=bay||viewpoints[index]
  tour.yaw=tour.pitch=0;tour.range=8
  draw()
}
const tourTitle=$('tour').querySelector('h1'),tourHelp=$('tour').querySelector('p')
let previous,accum=0,fps=0,windowStart=0,rendered=0,lastCreak=-1
let meter=options.get('fps')==='1'
function resetClock(){
  previous=undefined
  accum=windowStart=rendered=fps=0
}
// A running clock will present the change at the next frame. Avoid
// rendering the entire room from a click handler in between frames,
// particularly when leaving Paris and immediately starting a rescue.
function presentChange(){
  if(previous===undefined||paused)draw()
}
const test=options.has('test')
function listen(){
  try{sound.start()}catch{sound.failed=true}
  $('audio').textContent=sound.failed?'No audio':sound.muted?'Sound off':'Sound on'
}
function pause(state){
  paused=state;if(state)clearInput();resetClock()
  sound.setGain(!paused&&!document.hidden)
  $('pause').hidden=!paused
}
$('pause').onclick=()=>pause(false)
function reset(n=game.level){
  cancelWait()
  pilot=null
  if(paused)pause(false)
  returnTour=null;$('album').hidden=true
  tour=orbit=steerId=null;walks.clear();headingKey=''
  if(game){portrait=false;focus=0}
  game=new Passage(n);score=-1
  $('name').textContent=game.map.name;$('hint').textContent=game.map.hint
  thumbs.forEach((b,i)=>b.setAttribute('aria-pressed',String(n===i)))
  inspection=0;expanded=lens=false;drag=null;key='';lastCreak=-1
  bends.clear();actionFinger=null
  $('view').textContent='Overview'
  $('number').textContent='0'+(n+1)+' / 04'
  $('objective').textContent='Find the next painting'
  presentChange()
}
function tilt(t){
  if(game.state!=='aim')return
  if(Math.abs(game.target-clamp(t,-1,1))>.012&&game.time-lastCreak>.94){
    lastCreak=game.time;sound.event('turn',game.boat.x)
  }
  game.setTilt(t)
}
function release(){drag=null;key='';cancelWait();if(!paused)game.launch()}
function depart(watch){
 if(paused||tour||pair||game.state!=='aim')return
 listen()
 // Reset only at the start. Each branch uses the very same settled pool
 // as the reference, independently of time spent reading the title.
 reset(0)
 pilot=new Pilot(watch)
 release()
}
function save(){
 if(!pilot||tour||pair||paused||game.crossings||!game.canDivert)return
 if(pilot.watch)pilot.watch=false
 pilot.tilt(game)
}
function takeHelm(){
 if(!pilot)return
 pilot=null
 game.helm=game.wind=0
 game.action(false)
}
$('save').onclick=()=>depart(false)
$('watch').onclick=()=>depart(true)
$('helm').onclick=takeHelm
$('catch').onclick=save

function experiment(){
 if(paused||tour||pair||pilot||!(game.canDivert||game.state==='aim'))return
 listen()
 if(waitFor('room',experiment))return
 clearInput()
 pair=new CrossingPair()
 $('hud').inert=true
 $('experiment').hidden=false
 presentChange()
}
function returnToGame(){
 if(!pair)return
 pair=null
 $('experiment').hidden=true
 $('hud').inert=false
 presentChange()
}
const fractions=$('parts').children
const names=['Water','Ice','Gold','Moon']
function compareFrame(){
 const active=pair.selected
 $('hud').hidden=true
 cam=scene.render(active)
 compareRoutes(pair,cam)
 for(let i=0;i<2;i++){
   const el=$(i?'waterRun':'goldRun'),value=String(pair.index===i)
   if(el.getAttribute('aria-pressed')!==value)el.setAttribute('aria-pressed',value)
 }
 label('separation',pair.distance.toFixed(2)+' m apart')
 const time=pair.seconds.toFixed(2)+' s'
 label('difference',time+'   ·   '+(pair.done?
   (pair.water.state==='rise'?'Water reached the falls first':pair.gold.state==='rise'?'Gold reached the falls first':'End of trial'):
   pair.inspectMix?'Finding the blend…':active.inWater?'At the hull':'Leaving the frame'))
 $('sample').hidden=pair.done||!active.inWater
 if(!$('sample').hidden){
   const q=pair.sample()
   const parts=[Math.max(0,1-q.gold-q.cold-q.moon),q.cold,q.gold,q.moon]
   let total=0,n=0
   const values=[]
   for(let i=0;i<4;i++){
     total+=parts[i]*100
     const percentage=Math.round(total)-n
     n+=percentage
     if(percentage)values.push(names[i]+' '+percentage+'%')
     const w=percentage+'%'
     if(fractions[i].style.width!==w)fractions[i].style.width=w
   }
   label('ingredients',values.join('  ·  '))
 }
 $('hold').hidden=pair.done
 $('isolate').hidden=!pair.done
 label('hold',pair.paused?'Resume':'Pause')
}
$('compare').onclick=$('compareMap').onclick=experiment
$('goldRun').onclick=()=>{pair.index=0;presentChange()}
$('waterRun').onclick=()=>{pair.index=1;presentChange()}
$('hold').onclick=()=>{pair.paused=!pair.paused;presentChange()}
$('againLab').onclick=$('isolate').onclick=e=>{
 const i=pair.index
 pair=new CrossingPair(e.currentTarget.id==='isolate');pair.index=i
 presentChange()
}
$('leaveLab').onclick=returnToGame
function press(e){
  if(e.button!==0||drag!==null||paused||pair||tour?.album!=null)return
  listen()
  canvas.setPointerCapture(e.pointerId)
  if(tour){
    orbit={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:tour.yaw,pitch:tour.pitch};return
  }
  if(game.canDivert){
    const i=scene.select(scene.camera,2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight)
    if(pilot&&!pilot.watch&&!pilot.angled){
      if(pilot.waiting||i===1)save()
      return
    }
    if(typeof i==='number'){takeFrame(e,i);return}
  }
  takeHelm()
  if(game.steerable){steerId=e.pointerId;game.helm=e.clientX<innerWidth*.5?-1:1;return}
  if(game.state!=='aim')return
  cancelWait()
  drag={id:e.pointerId,x:e.clientX,angle:game.target}
  sound.event('turn',game.boat.x);lastCreak=game.time
}
canvas.addEventListener('pointerdown',press)
canvas.addEventListener('wheel',e=>{
 if(!tour||tour.album!=null)return
 e.preventDefault();tour.range=clamp(tour.range*Math.exp(e.deltaY*.001),2.7,11.4)
},{passive:false})
canvas.addEventListener('pointermove',e=>{
  if(tour&&orbit?.id===e.pointerId){
    tour.yaw=orbit.yaw-(e.clientX-orbit.x)*(tour.city?.0028:.0065)
    tour.pitch=clamp(orbit.pitch+(e.clientY-orbit.y)*(tour.city?-.003:.005),tour.city?-.75:-.11,tour.city?.75:1.14)
    if(tour.city)tour.yaw=clamp(tour.yaw,-.72,.72)
    return
  }
  if(e.pointerId===steerId){game.helm=e.clientX<innerWidth*.5?-1:1;return}
  if(drag?.id!==e.pointerId)return
  tilt(drag.angle+(e.clientX-drag.x)/Math.min(300,innerWidth*.33))
})
canvas.addEventListener('pointerup',e=>{
  if(tour&&orbit?.id===e.pointerId){
    if(Math.hypot(e.clientX-orbit.x,e.clientY-orbit.y)<6){
      const next=scene.select(scene.camera,2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight)
      if(tour.city)cityView()
      else if(typeof next==='object')cityView(next)
      else if(next!==undefined)reset(next)
    }
    orbit=null;return
  }
  if(e.pointerId===steerId){steerId=null;game.helm=0;return}
  if(drag?.id!==e.pointerId)return
  if(Math.abs(drag.x-e.clientX)<6)tilt(e.clientX>innerWidth*.5?.92:-.92)
  release()
})
function clearInput(){
 drag=orbit=steerId=actionFinger=null;key=headingKey='';game.helm=0;game.wind=0
 game.action(false);walks.clear();bends.clear()
}
canvas.addEventListener('pointercancel',clearInput)
addEventListener('blur',clearInput)
$('reset').onclick=()=>{listen();if(game.ride||game.directSeine)startSeine();else reset()}
$('view').onclick=()=>{
  listen()
  if(tour)return cityView()
  if(waitFor('room',()=>$('view').click()))return
  portrait=false;expanded=!(expanded||lens);lens=false;walks.clear()
}
$('audio').onclick=()=>{
  sound.muted=!!sound.ctx&&!sound.muted
  listen();sound.setGain(!paused)
}
// Clicking a control should not consume the next Space press on deck.
// Keep keyboard focus intact for Tab / Enter navigation.
addEventListener('click',e=>{
 if(e.detail>0)e.target.closest('button')?.blur()
})
addEventListener('keydown',e=>{
 if(e.repeat)return
 if(e.target instanceof HTMLButtonElement && ['Enter',' '].includes(e.key))return
 const k=/^Digit[1-4]$/.test(e.code)?e.code.slice(5):e.key.toLowerCase()
 if(e.ctrlKey||e.metaKey||e.altKey)return
 if(pair){
   if(k==='escape'||k==='i')returnToGame()
   else if(k==='1'||k==='arrowleft')$('goldRun').click()
   else if(k==='2'||k==='arrowright')$('waterRun').click()
   else if(k==='r')$('againLab').click()
   else if(k==='b'&&pair.done)$('isolate').click()
   else if(k==='m')$('audio').click()
   else if(!pair.done&&(k===' '||k==='p')){e.preventDefault();$('hold').click()}
   return
 }
 if(tour?.album!=null){
   if(k==='escape'||k==='k')leaveAlbum()
   if(k==='arrowright'||k==='arrowleft'){e.preventDefault();album(k==='arrowright'?1:-1)}
   return
 }
 if(k==='k'){album();return}
 if(k==='l'){$('lens').click();return}
 if(k==='f'){meter=!meter;return}
 if(paused&&k!=='p'&&k!=='m'&&k!=='r')return
 if(!tour&&!paused){
   if(k==='i'){experiment();return}
   if(k==='j'&&game.state==='aim'){depart(true);return}
   if(k==='enter'&&game.state==='aim'&&!lens&&!expanded&&!portrait&&!key&&!drag){
     e.preventDefault();depart(false);return
   }
   if(pilot){
     if(k==='escape'){reset(0);return}
     if(k==='enter'&&pilot.watch){e.preventDefault();takeHelm();return}
     if((k===' '||k==='enter')&&!game.crossings&&game.canDivert&&!pilot.angled){
       e.preventDefault();save();return
     }
     if(['a','d','arrowleft','arrowright','w','arrowup',' ','enter'].includes(k))takeHelm()
   }
 }
 if(k==='b'&&!tour&&game.state==='aim'){
   portrait=!portrait;expanded=lens=false;return
 }
 if(k==='c'&&!paused){
   if(tour?.city)explore()
   else cityView()
   return
 }
 if(k==='g'||(tour&&k==='escape')){explore();return}
 if(k==='5'&&!tour&&game.state==='aim'){startSeine();return}
 if('1234'.includes(k)&&k.length===1){
   if(!tour&&game.canDivert)divert(+k-1,!e.shiftKey)
   else if(tour||game.state==='aim')choose(+k-1)
   return
 }
 if(tour&&['w','a','s','d','arrowleft','arrowright','arrowdown','arrowup','-','='].includes(k)){
   e.preventDefault();walks.add(k);return
 }
 if(!['r','m','v','f3','d','a','h','p',' ','enter','arrowleft','arrowright','w','arrowup'].includes(k))return
 e.preventDefault()
 if(k!=='m')listen()
 if(k==='r')$('reset').click()
 if(k==='m')$('audio').click()
 if(k==='v'&&!$('view').disabled)$('view').click()
 if(k==='d'&&game.state==='aim'||k==='f3')debug=!debug
 if(k==='arrowup'||k==='w')game.wind=1
 if((k==='a'||k==='d')&&game.steerable){headingKey=k;game.helm=k==='d'?1:-1}
 if(k==='h')hidden=!hidden
 if(k==='p'){pause(!paused);return}
 if(paused||tour)return
 if(['arrowleft','arrowright'].includes(k)&&game.steerable){
   headingKey=k;game.helm=k==='arrowleft'?-1:1;return
 }
 if(k===' '||k==='enter'){
    if(game.state==='aim')release()
    else if(game.state==='sea')game.action(true)
 }
 if(['arrowleft','arrowright'].includes(k)&&game.state==='aim'){
   cancelWait();key=k;tilt(k==='arrowright'?1:-1)
 }
})
addEventListener('keyup',e=>{
 const k=e.key.toLowerCase();walks.delete(k)
 if(k==='arrowup'||k==='w')game.wind=0
 if(k===' '||k==='enter')game.action(false)
 if(key&&key===k)release()
 if(headingKey===k){game.helm=0;headingKey=''}
})
addEventListener('resize',()=>{scene.resize();draw()})
document.addEventListener('visibilitychange',()=>{resetClock();sound.setGain(!paused&&!document.hidden)})
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();paused=true;sound.setGain(false)})
canvas.addEventListener('webglcontextrestored',()=>location.reload())
// Replacing a text node every frame invalidates layout even if its
// contents never change. Only update the overlay when its copy changes.
function label(id,text){
 const element=$(id)
 if(element.textContent!==text)element.textContent=text
}
function challenge(o){
 let name,help,trial
 const won=game.trials.has(o.level)
 const touch=innerWidth<=900||navigator.maxTouchPoints>0
 const ready=o.level===0&&o.crest>=-.85&&o.crest<=4.6&&o.boost<.65
 if(o.level===0){
   name=o.boost>.35?'Riding the crest':ready?'Catch it now':'Watch the whitecaps'
   help=o.boost>.35?'Ride the surge to the next rose':touch?'Tap Surf as the crest arrives':'Press Space as the crest arrives'
   label('maneuver',ready?'Surf now':'Surf')
   trial='Crests ridden  ·  '+Math.min(2,o.surfs)+' / 2'
 }else if(o.level===1){
   const pair=o.d<18.9?1:3,near=o.rocks[pair].d-o.d
   const closing=near>0&&near<9.4&&o.rocks[pair].v>0
   const open=near>0&&near<9.4&&o.rocks[pair+1].x-o.rocks[pair].x>3.61
   name=o.flash>0?'Clean passage':o.action&&open?'Release now':closing?'The gap is closing':o.action?'Holding back':'Thread the ice floes'
   help=o.action?'Release to sail through':touch?'Hold Brake to time the gap':'Hold Space to slow for the gap'
   label('maneuver',o.action?'Release':'Brake')
   trial='Ice gates  ·  '+o.clear+' / 2'
 }else if(o.level===2){
   name=o.streak>1.15?'Riding liquid gold':'Find the bright stream'
   help=o.streak>.12?'Stay in the current for speed':'Dark gold slows the hull'
   trial='Hold the stream  ·  '+(Math.floor(o.streak*10)/10).toFixed(1)+' / 2.5 s'
 }else{
   const pull=Math.abs(o.pull)>1.26&&o.d>15&&o.d<34
   name=o.escaped?'Slingshot':pull?(o.pull>0?'Steer left':'Steer right'):'Escape the whirlpool'
   help=o.escaped?'Free of the undertow':pull?'Hold against the pull':'Steer against the spin'
   trial='Break free  ·  '+Math.floor(o.resist*100)+'%'
 }
 if(o.d>LENGTH-9){
   name='Over the edge';help='Brace for the fall'
   if(game.completed.size===3&&!game.completed.has(o.level)){
     name='Next stop, Paris';help='The current will carry you to the Seine'
   }
   if(!won)trial='Trial missed'
 }
 actionButton.classList.toggle('ready',ready||o.action)
 label('courseName',name);label('advice',help)
 label('trial',won?'Trial won  ·  '+game.trials.size+' / 4':trial)
}
function draw(){
 if(pair){compareFrame();return}
 const canMap=!tour&&(game.state==='aim'||game.canDivert)
 game.chart=canMap&&lens&&!hidden&&inspection>.79
 if(tour?.album!=null){
   $('hud').hidden=true
   survey(game,cam,false)
   cam=scene.render(tour.water,0,0,tour)
   return
 }
 cam=scene.render(tour?.water||game,inspection,offset,tour,smooth(0,1,focus))
 survey(game,cam,game.chart,!tour&&!hidden&&inspection<.08?pilot:null)
 const aiming=game.state==='aim',sea=game.state==='sea',rise=game.state==='rise'
 const active=!tour&&!aiming
 const next=passages[game.next],r=game.ride,done=game.state==='moored'
 const guided=!!pilot&&!tour&&!done,watching=guided&&pilot.watch
 const returning=game.toParis&&game.returning&&!sea&&!rise
 $('seineEntry').hidden=!!tour||!aiming||drag!==null||!!key
 $('startActions').hidden=lens||expanded||!!portrait
 $('compareMap').hidden=!!pilot
 $('finale').hidden=!done
 $('routes').hidden=!game.completed.size
 $('logbook').hidden=!tour||!game.completed.size
 if(done)label('tally',(game.directSeine?'':game.score+' of 12 gallery roses · '+game.trials.size+' of 4 trials won · ')+r.count+' of '+r.marks.length+' river roses')
 $('view').hidden=guided||!!r||!tour&&(sea||rise||returning)
 $('lens').hidden=guided||!canMap
 $('lens').setAttribute('aria-pressed',String(lens))
 $('divert').hidden=guided||!!tour||!game.canDivert
 if(!$('divert').hidden){
   const rescue=game.hint>.25&&!bends.size
   for(let i=0;i<4;i++){
     const frame=jets[i],l=game.leaks[i]
     const tilt=(l.angle*12.2).toFixed(1)
     if(frame.dataset.tilt!==tilt){
       frame.dataset.tilt=tilt;frame.style.transform='rotate('+tilt+'deg)'
     }
     const active=String(i===game.next)
     if(frame.getAttribute('aria-pressed')!==active)frame.setAttribute('aria-pressed',active)
     frame.classList.toggle('flowing',l.head>.62)
     frame.classList.toggle('rescue',rescue&&i===game.next)
     frame.classList.toggle('won',game.trials.has(i))
     frame.classList.toggle('sailed',game.completed.has(i))
   }
   const grip=bends.values().next().value
   label('courseTip',rescue?'Polar Surge   ·   2':grip?passages[grip.i].name+'  ·  '+(12.2*game.leaks[grip.i].angle).toFixed(1)+'°':'Drag to tilt · Tap to reroute')
 }
 
 $('hud').classList.toggle('running',active)
 const city=tour?.city
 $('hud').classList.toggle('city',!!city)
 label('view',tour?(city?'Next view':'City view'):expanded||lens?(aiming?'Gallery':'Follow'):'Overview')
 $('view').disabled=!!r||!tour&&(sea||rise||returning)
 $('view').title=city?'Next view (V)':tour?'See Paris (C)':'Change camera (V)'
 if(tour){
   const title=city?'Paris at night':'In the gallery'
   if(tourTitle.textContent!==title){
     tourTitle.textContent=title
     tourHelp.textContent=city?'Drag to look around · Tap to change the view':'Drag to orbit · Choose a painting or a window'
   }
 }
 label('number',watching?'Watching':r||game.directSeine?'V':city?'Paris':tour?'Gallery':aiming?'0'+(game.level+1)+' / 04':game.completed.size+' / 4 sailed')
 label('objective',r?(r.d<0?'Through the windows':'The Seine'):returning&&!tour?'Sail to the Seine':city?viewpoints[viewIndex(city)].name:tour?'Explore the gallery':aiming||sea?game.map.name:rise?'Entering '+(next.name.startsWith('The ')?'the '+next.name.slice(4):next.name):'Sail to '+(next.name.startsWith('The ')?'the '+next.name.slice(4):next.name))
 if(sound.failed)label('audio','No audio')
 label('explore',r?'Gallery':tour?'Back':'Explore')
 $('explore').title=r?'Return to the gallery':'Explore the gallery (G)'

 $('explore').setAttribute('aria-pressed',String(!!tour))
 $('tour').hidden=!tour
 $('rudder').hidden=guided||!active||rise||done||(!r&&!sea&&!game.inWater)
 $('haul').hidden=!active||rise||done
 showReaction($('haul').hidden?null:game.reaction)
 const riverRun=!!r||game.directSeine
 const collected=riverRun?(r?.count??0):game.score
 const total=riverRun?8:12
 if(score!==collected||points.dataset.total!==String(total)){
   if(score>=0&&collected>score)rose.animate([{transform:'scale(1.65) rotate(-40deg)'},{transform:'scale(1)'}],{duration:370})
   score=collected;points.dataset.total=total;points.textContent=score+' / '+total
 }
 $('progress').hidden=!sea&&!r
 actionButton.hidden=guided||!sea||!!tour||game.level>1||game.ocean.d>43
 $('trial').hidden=!sea||!!tour
 if(r){
   $('progress').firstElementChild.style.transform='scaleX('+clamp(r.d/END)+')'
   label('courseName',r.d<0?'Follow the surge':r.d<6?'Paris, after midnight':r.d>119?'Through the tower':r.d<38||r.d>62&&r.d<86?'Take the central arch':'Follow the river')
   label('advice',r.d<0?'The windows are giving way':r.d>119?'Ride the final current':'Steer for the roses · Avoid the moored boats')
 }else if(sea){
   $('progress').firstElementChild.style.transform='scaleX('+game.ocean.d/LENGTH+')'
   if(!guided)challenge(game.ocean)
 }else if(active&&!guided){
   const line=game.offset
   const wait=game.wet<1.29
   label('courseName',game.hint>.25?'Tap the blue painting':game.goalLock?'Ride the waterfall':wait?'Find the '+['teal','blue','gold','violet'][game.next]+' falls':Math.abs(line)<1.15?'Hold course':line>0?'Steer left':'Steer right')
   label('advice',game.hint>.25?'Bring the falls closer to Marin':game.goalLock?'Entering the painting':wait?'Hold either side or use ← →':Math.abs(line)<1.15?'Release to sail straight':'Line up with the '+['teal','blue','gold','violet'][game.next]+' falls')
 }
 if(!r&&returning&&!tour){
   label('courseName',game.directSeine?'Follow the surge':'All four paintings crossed')
   label('advice','The windows are about to open')
 }
 $('collection').hidden=!!city||!tour&&(!aiming||!!key||drag!==null)
 $('hud').hidden=hidden;$('intro').hidden=!!tour||!aiming||drag!==null||!!key
 $('aim').hidden=!!tour||!aiming||(!drag&&!key)
 const rescue=guided&&!game.crossings&&(game.canDivert||rise&&game.rising<.72)
 $('hud').classList.toggle('guided',guided)
 $('rescue').hidden=!rescue
 $('helm').hidden=!watching
 if(rescue){
     const wait=pilot.waiting,redirect=pilot.angled
     const distance=redirect&&pilot.tick-redirect>34?pilot.displacement(game):0
     label('story',rise?'Marin made it!':redirect?'The falls turn':wait?'Marin will miss the falls':'Save Marin')
     label('storyNote',distance>.35?'Waterfall shifted '+distance.toFixed(1)+' m':redirect?'Gold marks the new course':wait?(watching?'Watch the frame tilt':'Bring the waterfall to his boat'):'Look for the blue painting')
     $('catch').hidden=!wait||watching
     if(!watching&&!redirect&&pilot.early)label('storyNote','Tilt ready')
 }
 if(!$('aim').hidden)label('angle',(game.angle<0?'Left  ':'Right  ')+Math.abs(game.angle*12.2).toFixed(1)+'°')
 $('fps').hidden=!meter||debug
 if(meter&&!debug)label('fps',(fps?Math.round(fps):'…')+' FPS')
 $('stats').hidden=!debug
 if(debug){
   const bal=game.balance()
   label('stats',['SIMULATION   60 Hz',(fps?Math.round(fps):'…')+' fps   '+scene.gl.domElement.width+' × '+scene.gl.domElement.height,'Four jets  '+game.leaks.reduce((q,l)=>q+l.stream().q,0).toFixed(2)+' m³/s','In air  '+bal.air.toFixed(2)+' m³','Floor   '+bal.surface.toFixed(2)+' m³','Drained '+bal.drained.toFixed(2)+' m³','Drift   '+(bal.error*1e6).toFixed(2)+' mL','Passages  '+game.crossings].join('\n'))
 }
}
function step(){
 if(scene.ready.room&&thumbs[2].firstChild.hidden)fillFrames()
 if(pending&&scene.ready[pending.phase]){
   const {run}=pending;cancelWait();run()
 }
 if(pair){
   pair.step()
   for(const ev of pair.selected.events)sound.event(ev,pair.selected.boat.x)
   pair.selected.events.length=0
   return
 }
 // Keep the first launch immediate. On unusually slow links, hold
 // before the camera could expose a surface missing its full texture.
 if(!tour&&game.state==='sail'){
   const r=scene.ready,t=game.elapsed
   const phase=game.directSeine&&!r.paris&&t>1.07?'paris':
     !r.quai&&t>.81?'quai':!r.sides&&t>1.18?'sides':
     !r.room&&t>(game.next===1&&innerWidth/innerHeight<1.92?2.21:1.56)?'room':null
   if(phase){
     if(!pending){
       performance.mark('museum-hold-'+phase)
       waitFor(phase,()=>{})
     }
     return
   }
 }
 if(!tour&&game.state==='rise'&&!scene.ready.seas){
   if(!pending)waitFor('seas',()=>{})
   return
 }
 if(tour&&tour.album==null){
   const held=k=>+walks.has(k)
   if(tour.city){
     tour.yaw=clamp(tour.yaw+.019*(held('arrowright')+held('d')-held('arrowleft')-held('a')),-.72,.72)
     tour.pitch=clamp(tour.pitch+.017*(held('arrowdown')+held('s')-held('arrowup')-held('w')),-.75,.75)
     tour.range=clamp(tour.range+.07*(held('-')-held('=')),4.48,10.08)
   }else{
     tour.yaw+=.026*(held('arrowright')-held('arrowleft'))
     tour.pitch=clamp(tour.pitch+.02*(held('arrowup')-held('arrowdown')),-.11,1.14)
     tour.range=clamp(tour.range+.07*(held('-')-held('=')),2.7,11.4)
     const ahead=(held('s')-held('w'))*.074,side=(held('d')-held('a'))*.074
     tour.x=clamp(tour.x+Math.sin(tour.yaw)*ahead+Math.cos(tour.yaw)*side,-6.3,6.3)
     tour.z=clamp(tour.z+Math.cos(tour.yaw)*ahead-Math.sin(tour.yaw)*side,1.1,14)
   }
 }
 if(tour&&game.state!=='aim'){
   const preview=tour.water??=game.previewWater()
   preview.basin.tick()
   preview.time=preview.basin.time
   preview.surge=preview.leaks[preview.level].surge
   if(tour.album==null)game.tourTime=(game.tourTime||0)+DT
   return
 }
 const prev=game.state
 pilot?.drive(game)
 game.step()
 if(pilot){
   // A very late tilt can still require a manual rudder correction.
   const late=pilot.angled&&pilot.tick>365&&pilot.tick-pilot.angled>72&&!game.goalLock
   if(game.state==='moored'||!pilot.watch&&(game.crossings||late))takeHelm()
 }
 if(prev!==game.state&&(game.state==='rise'||game.state==='breakout'||game.state==='moored'||prev==='sea'))clearInput()
 if(game.state==='rise'||game.state==='breakout')lens=false
 if(prev!==game.state&&game.state==='breakout'){
   inspection=0;expanded=false
 }
 if(game.state!=='aim')portrait=false
 focus=clamp(focus+(portrait?1:-1)*DT/.58)
 if(prev!==game.state&&game.state==='sea'){
   expanded=false;inspection=0
   $('name').textContent=game.map.name;$('hint').textContent=game.map.hint
   thumbs.forEach((b,i)=>b.setAttribute('aria-pressed',String(game.level===i)))
 }
 inspection+=((expanded||lens?1:0)-inspection)*.08
 for(const e of game.events)sound.event(e,game.boat.x)
 game.events.length=0
}
function loop(now){
 requestAnimationFrame(loop)
 if(paused||document.hidden)return
 if(previous===undefined){
    // Align to this display's first callback. A quarter tick of phase
    // margin absorbs timestamp jitter at both 60 and 120 Hz.
    previous=now;accum=DT*.25
    return
 }
 accum+=Math.max(0,Math.min(.12,(now-previous)/1000));previous=now
 // At 120 Hz two callbacks can land in a single simulation tick.
 // Submit each new state only once. At 30 Hz advance both ticks.
 if(accum<DT)return
 do{step();accum-=DT}while(accum>=DT)
 if(!windowStart)windowStart=now
 else rendered++
 if(now-windowStart>=1000){
    fps=1000*rendered/(now-windowStart);windowStart=now;rendered=0
 }
 sound.update(pair?.selected||tour?.water||game,pair?1:tour?clamp((tour.range-3)/10):Math.max(inspection,smooth(.4,2,game.elapsed)),cam??scene.camera)
 draw()
}
reset(0)
$('loading').hidden=true
performance.mark('museum-interactive')
scene.complete.catch(()=>{
  $('loading').hidden=false
  $('loading').textContent='A painting could not load. Reload the gallery to try again.'
  $('hud').hidden=true;paused=true;cancelWait()
})
if(test)window.check={
 getPilot:()=>pilot,getPair:()=>pair,
 advance(n){for(let i=0;i<n;i++)step();sound.update(tour?.water||game,tour?clamp((tour.range-3)/10):Math.max(inspection,smooth(.4,2,game.elapsed)),cam??scene.camera);draw();return this.info()},
 startSeine,
 info(){return {ride:game.ride,reaction:game.reaction,directSeine:game.directSeine,state:game.state,level:game.level,boat:game.boat,angle:game.angle,volume:game.balance(),audio:sound.ctx?.state,ready:!!sound.city,stage:game.boat.stage,offset:game.offset,score:game.score,crossings:game.crossings,ocean:game.ocean}},
 setTour(value){tour=value;draw()},getGame(){return game},tilt,reset,release,draw,scene,sound,setOffset(v){offset=v;draw()},
 setHidden(v){hidden=v;draw()}
}
if(!test)requestAnimationFrame(loop)
