// The chart uses the gallery camera and the live fluid samples. No
// readback from the GPU, no second render of the gallery, no chart when off.
import {Vector3} from '../vendor/three.module.js'
import {C,W,X,Z,clamp,world} from './basin.mjs'
import {coast} from './director.mjs'
const chart=document.createElement('canvas')
chart.id='survey'
chart.setAttribute('aria-hidden','true')
const ctx=chart.getContext('2d'),screen=new Vector3()
const key=document.getElementById('readout')
const meter=key.querySelector('output'),bars=key.querySelectorAll('i')
const point=(cam,x,z,y=.22)=>{
  screen.set(x,y,z).project(cam)
  screen.x=(1+screen.x)*innerWidth*.5
  screen.y=(1-screen.y)*innerHeight*.5
  return screen
}
function paint(col,width,edge){
   ctx.strokeStyle='#07161ede';ctx.lineWidth=width+edge;ctx.stroke()
   ctx.strokeStyle=col;ctx.lineWidth=width;ctx.stroke()
}
function surface(container){
  if(chart.parentElement!==container)container.prepend(chart)
  const px=Math.min(devicePixelRatio,1.5)
  const w=Math.round(innerWidth*px),h=Math.round(innerHeight*px)
  if(chart.width!==w||chart.height!==h){
    chart.width=w;chart.height=h
    ctx.setTransform(px,0,0,px,0,0)
    ctx.lineJoin=ctx.lineCap='round'
  }
  ctx.clearRect(0,0,innerWidth,innerHeight)
}

function ring(cam,x,z,col,size){
   const p=point(cam,x,z)
   ctx.beginPath();ctx.arc(p.x,p.y,size,0,2*Math.PI)
   paint(col,2,2.4)
}
function track(cam,s,from,end,stride){
  ctx.beginPath()
  for(let j=Math.max(0,s.trailIndex-480,from);j<end;j+=stride){
     const k=(j%480)*2,p=point(cam,s.trail[k],s.trail[k+1],.21)
     ctx.lineTo(p.x,p.y)
  }
}
const gold='#ffe095',cold='#b0f7ff',copper='#ffb895'
function spareHull(cam,b,overhead){
  // Project the hull and mast into the same CSS-pixel space as the
  // chart. Leave a margin for roll and the skipper's hat. This also
  // protects the other run's path as it passes behind the sail.
  const p=point(cam,b.x,b.z,b.y),x=p.x,y=p.y
  const m=cam.matrixWorldInverse.elements
  const depth=-(m[2]*b.x+m[6]*b.y+m[10]*b.z+m[14])
  const scale=innerHeight*.5*cam.projectionMatrix.elements[5]/Math.max(.01,depth)
  ctx.save()
  ctx.beginPath();ctx.rect(0,0,innerWidth,innerHeight)
  ctx.ellipse(x,y-scale*(overhead?.12:.37),scale*(overhead?.54:.435),
    scale*(overhead?.55:.78),0,0,Math.PI*2)
  ctx.clip('evenodd')
}
// The ordinary HUD, the watch mode and the inspection tool share one
// transparent plot. It is never reflected into the scene or post-processed.
export function compareRoutes(pair,cam){
  surface(document.getElementById('experiment'))
  spareHull(cam,pair.selected.boat,true)
  const width=innerWidth<650?2.5:3.4
  for(const i of [1,0]){
    const s=pair.boats[i]
    if(!s.trailIndex)continue
    const ink=i?cold:gold
    track(cam,s,0,s.trailIndex,2)
    if(i)ctx.setLineDash([5,7])
    paint(ink,width,2.7)
    ctx.setLineDash([])
    if(i!==pair.index)ring(cam,s.boat.x,s.boat.z,ink,width*2.7)
  }
  ctx.restore()
}
function rescueCourse(s,cam,pilot){
  const f=pilot.tick,until=Math.min(30,Math.max(19,Math.floor((f-120)/12)+6))
  const fade=s.state==='rise'?clamp(1-s.rising*3):1
  const width=innerWidth<700?2:2.6
  spareHull(cam,s.boat,false)
  ctx.globalAlpha=fade*clamp((f-146)/16)*.91
  // The location where an unaltered launch would stall. Continue the
  // measurement past five seconds if the player takes longer to answer.
  ctx.beginPath()
  for(let i=Math.max(0,Math.floor((f-120-(pilot.angled?38:0))/12));i<=until;i++){
    const p=point(cam,...coast[i],.21)
    ctx.lineTo(p.x,p.y)
  }
  ctx.setLineDash([5,7]);paint(copper,width,2.3);ctx.setLineDash([])
  ring(cam,...coast[until],copper,8.5)
  if(pilot.angled){
    const elapsed=f-pilot.angled,b=s.boat,jet=s.dest.landing
    // Keep the previous impact visible as the water swings. A distinct
    // fine dotted span measures the shift, separately from the keel.
    if(elapsed>29&&pilot.displacement(s)>.28){
      ctx.globalAlpha=.82*fade*clamp((elapsed-29)/9)
      const {x,z}=pilot.original
      ring(cam,x,z,copper,8.5)
      const a=point(cam,x,z)
      ctx.beginPath();ctx.moveTo(a.x,a.y)
      const e=point(cam,jet.x,jet.z)
      ctx.lineTo(e.x,e.y)
      ctx.setLineDash([1,7]);paint(copper,1.85,1.55);ctx.setLineDash([])
    }
    ctx.globalAlpha=fade*clamp(elapsed/12)
    // Only the segment astern is history. The short gold lead points
    // to the real impact, so it moves after the fluid's time of flight.
    track(cam,s,s.trailIndex-Math.min(46,elapsed+16),s.trailIndex,2)
    paint(gold,width+.45,2.3)
    const d=Math.hypot(jet.x-b.x,jet.z-b.z)
    ctx.globalAlpha*=clamp((elapsed-25)/15)
    if(d>1.1){
      const p=point(cam,b.x+(jet.x-b.x)*.79/d,b.z+(jet.z-b.z)*.79/d)
      ctx.beginPath();ctx.moveTo(p.x,p.y)
      const q=point(cam,jet.x,jet.z)
      ctx.lineTo(q.x,q.y);paint(gold,width+.45,2.3)
    }
    ring(cam,jet.x,jet.z,gold,8)
  }
  ctx.restore()
}
let lastUpdate=-1,prior=null
export function survey(s,cam,visible,pilot=null){
  key.hidden=!visible
  const help=pilot&&!s.crossings&&pilot.tick>=146&&pilot.tick<480&&
    (s.canDivert||s.state==='rise'&&s.rising<.36)
  if(!visible&&!help){
    if(chart.isConnected)chart.remove()
    return
  }
  surface(document.getElementById('hud'))
  if(!visible)return rescueCourse(s,cam,pilot)
  const b=s.boat,B=s.basin
  const mobile=innerWidth<740||innerHeight<500
  // A sparse quiver plot. Each arrow points along cell momentum, divided
  // by wet depth. The bright bead moves faster on strong currents.
  const step=mobile?9:7
  ctx.beginPath()
  const dots=[]
  for(let j=6;j<W-4;j+=step)for(let i=6;i<W-4;i+=step){
    const k=j*W+i,H=B.depth[k]
    if(H<.058)continue
    const x=X(k),z=Z(k),u=B.east[k]/H,v=B.south[k]/H,speed=Math.hypot(u,v)
    if(speed<.055||Math.hypot(x,z-C)<1.17||Math.hypot(x-b.x,z-b.z)<1.04)continue
    const a=point(cam,x,z),cx=a.x,cy=a.y
    const scale=(.24+.57*clamp(speed*.58))/speed
    const p=point(cam,x+scale*u,z+scale*v)
    const dx=p.x-cx,dy=p.y-cy,len=Math.hypot(dx,dy)
    if(len<3)continue
    const head=Math.min(4.1,len*.37)/len
    const tipX=cx+dx*.53,tipY=cy+dy*.53
    ctx.moveTo(cx-dx*.47,cy-dy*.47);ctx.lineTo(tipX,tipY)
    ctx.moveTo(tipX-head*(dx+.71*dy),tipY-head*(dy-.71*dx))
    ctx.lineTo(tipX,tipY);ctx.lineTo(tipX-head*(dx-.71*dy),tipY-head*(dy+.71*dx))
    const a0=(s.time*(.48+speed*.7)+k*.187)%1-.47
    dots.push(cx+dx*a0,cy+dy*a0)
  }
  paint('#d9fffcbd',mobile?.95:1.22,1.8)
  ctx.fillStyle='#ffffff'
  for(let i=0;i<dots.length;i+=2)ctx.fillRect(dots[i]-1,dots[i+1]-1,2,2)
  // The solid path is the last eight seconds of recorded keel positions.
  // The dotted extension is the instantaneous velocity, projected 0.75 s.
  ctx.beginPath()
  if(s.inWater){
    for(let i=Math.max(0,s.trailIndex-480);i<s.trailIndex;i+=2){
      const k=(i%480)*2,p=point(cam,s.trail[k],s.trail[k+1])
      ctx.lineTo(p.x,p.y)
    }
    paint('#ffce69',mobile?2.35:3,2.25)
    ctx.beginPath()
    for(let i=0;i<=9;i++){
      const p=point(cam,b.x+i*b.vx/12,b.z+i*b.vz/12)
      ctx.lineTo(p.x,p.y)
    }
  }else{
    const jet=s.jet&&s.state==='sail'?s.jet:s.stream(.116)
    for(let i=0;i<=20;i++){
      const a=jet.flight*i/20,q=s.leak.point(jet,a),w=world(s.level,q.x,q.z+.22)
      const p=point(cam,w.x,w.z,q.y);ctx.lineTo(p.x,p.y)
    }
  }
  ctx.setLineDash([2,5]);paint('#fff3c5',2,2.1);ctx.setLineDash([])
  if(s.canDivert){
    // The target number stays attached to its physical frame, even
    // when the camera rotates or two different jets are being tilted.
    const dest=world(s.next,-.38,.12),p=point(cam,dest.x,dest.z,3.2)
    const radius=mobile?10:13
    ctx.beginPath();ctx.arc(p.x,p.y,radius,0,Math.PI*2)
    ctx.fillStyle='#1b1106da';ctx.fill()
    ctx.strokeStyle='#ffda8d';ctx.lineWidth=1.6;ctx.stroke()
    ctx.fillStyle='#fff1ce';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.font='bold '+(mobile?12:15)+'px Georgia'
    ctx.fillText(String(s.next+1),p.x,p.y)
  }
  const origin=point(cam,b.x,b.z,b.y+.08),cx=origin.x,cy=origin.y
  const tip=point(cam,b.x+Math.cos(b.yaw),b.z+Math.sin(b.yaw),b.y+.08)
  const theta=Math.atan2(tip.y-cy,tip.x-cx),r=mobile?9:12
  ctx.beginPath();ctx.arc(cx,cy,r,theta+.49,theta+5.79)
  paint('#ffe29c',1.8,2.4)
  ctx.beginPath()
  for(const a of [-.46,0,.46]){
    const size=r*(a===0?1.61:.95)
    ctx.lineTo(cx+Math.cos(theta+a)*size,cy+Math.sin(theta+a)*size)
  }
  ctx.closePath();ctx.strokeStyle='#190e05';ctx.lineWidth=2.3;ctx.stroke()
  ctx.fillStyle='#ffe29c';ctx.fill()
  if(s!==prior||Math.abs(s.time-lastUpdate)>.13){
    const q=s.inWater?b:s.leak.landing
    const f=B.sample(q.x,q.z)
    const values=[Math.max(0,1-f.cold-f.gold-f.moon),f.cold,f.gold,f.moon]
    const label=f.h<.008?'Dry floor':Math.hypot(f.u,f.v).toFixed(2)+' m/s'
    meter.textContent=(s.inWater?'At hull':'At landing')+'  ·  '+label
    for(let i=0;i<4;i++){
      const pct=f.h<.008?0:Math.round(100*values[i])
      bars[i].style.width=pct+'%'
      bars[i].title=bars[i].dataset.name+' '+pct+'%'
    }
    lastUpdate=s.time;prior=s
  }
}
