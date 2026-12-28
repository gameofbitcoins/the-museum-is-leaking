// Paris is an extension of the room through the right bay of the next wall.
// Distances are metres along the river. d=0 is the sill, with +x starboard.
import {clamp,smooth,mix,local,world,DT} from './basin.mjs'
export const GATE=7.02, BURST=2.38, OPEN=3.5, END=146, SEA=-1.15
export const bridges=[38,86]
export const points=[[-2.06,14],[1.76,27],[-.65,46],[-4.1,60],[1.96,76],[-1.82,95],[3.87,110],[0,130]]
export const moorings=[[-5.65,24],[6.2,51],[-6.97,71],[-5.43,102],[5.93,121]]
export const trainX=(clock,i)=>((clock-(i?18.8:9.12))*(i?-5.7:5.72))
export const height=(x,d,t)=>{
 const ripples=.065*Math.sin(1.62*d+t*3.16+.682*x)+.038*Math.sin(2.8*x-2.06*d+3.61*t)+.027*Math.cos(4.61*d+1.36*x+t*4.31)
 return mix(.211,.775,smooth(-5.8,-.8,d))+(SEA-.775)*smooth(.18,5.88,d)+ripples
}
// Store a short path at the simulation rate, independent of how often
// the renderer draws. Positions use the same local axes on both courses.
const tracks=new WeakMap()
export function rememberKeel(course){
 let h=tracks.get(course)
 if(!h){
   h={x:new Float32Array(128),d:new Float32Array(128),index:0,length:0}
   tracks.set(course,h)
 }
 h.index=(h.index+1)&127;h.length=Math.min(128,h.length+1)
 h.x[h.index]=course.x;h.d[h.index]=course.d
}
export function sampleKeel(o,out){
 const h=tracks.get(o)
 out[0]=0
 let i=1
 for(let j=1;j<out.length;j++){
   const d=o.d-j*.46
   if(!h||h.length<2){out[j]=0;continue}
   while(i<h.length-1&&h.d[(h.index-i)&127]>d)i++
   const a=(h.index-i)&127,b=(a+1)&127
   out[j]=mix(h.x[a],h.x[b],clamp((d-h.d[a])/Math.max(.0001,h.d[b]-h.d[a])))-o.x
 }
}
export function startParis(g){
 const b=g.boat,wall=(g.level+1)%4,p=local(wall,b.x,b.z)
 g.ride={wall,time:0,start:{...b,elapsed:g.elapsed,wet:g.wet},x:p.x-GATE,d:-.4-p.z,x0:p.x-GATE,d0:-.4-p.z,
   speed:3.55,v:0,hit:0,count:0,done:0,marks:points.map(([x,d])=>({x,d,got:false}))}
 g.events.push('bell');g.state='breakout';g.helm=g.wind=0;b.stage='surge'
}
export function riverStep(g){
 const r=g.ride,b=g.boat,t=g.time
 const prev=r.time,oldD=r.d,oldX=r.x
 r.time+=DT;r.hit=Math.max(0,r.hit-DT)
 if(g.state==='breakout'){
   const k=clamp(r.time/OPEN)
   r.d=r.d0*(1-k*(.63+.37*k))
   r.x=r.x0*(1-smooth(.026,.83,k))-.48*Math.sin(Math.PI*k)**2
   r.speed=(r.d-oldD)/DT;r.v=(r.x-oldX)/DT
   if(prev<BURST&&r.time>=BURST){g.events.push('burst');g.splash=.85}
   if(r.time>=OPEN){
     g.state='seine';b.stage='river';g.events.push('loose')
     r.d=0;r.v=0;r.speed=4.65
   }
 }else if(g.state==='seine'){
   const freedom=smooth(1,7,r.d)
   const flow=.28*Math.sin(.35*r.d+1.1*t)+.14*Math.sin(2*t)
   const steer=(5.76*g.helm+flow)*freedom
   const approach=smooth(119,135,r.d)
   r.v=mix(r.v,mix(steer,clamp(-1.81*r.x,-5.85,5.85),approach),.083)
   r.speed=mix(r.speed,5.24+g.wind*1.36+.21*Math.sin(1.51*t),.048)
   r.d=Math.min(END,r.d+DT*r.speed);r.x+=r.v*DT
   const collision=dir=>{
     r.v=dir*Math.max(1.14,Math.abs(r.v)*.72)
     if(r.hit>0)return
     r.hit=.63;g.bumps++;g.splash=.74;g.events.push('bump');g.react('ouch',dir);r.speed*=.46
   }
   // Slide along the bridge cutwaters. Even an unsteered boat can clear
   // the end of a pier after losing headway.
   for(const z of bridges){
     const along=Math.abs(z-r.d)
     const clearance=3.91+Math.max(0,along-2.14)*.94
     if(along<6&&Math.abs(r.x)>clearance){
       const sign=Math.sign(r.x);r.x=sign*clearance;collision(-sign)
     }
   }
   for(const [x,d] of moorings){
     const length=(r.d-d)/3.15
     if(Math.abs(length)>=1)continue
     const gap=Math.sqrt(1-length*length)*1.29
     if(Math.abs(r.x-x)<gap){
       const side=r.x>x?1:-1;r.x=x+side*gap;collision(side)
     }
   }
   if(Math.abs(r.x)>7.16){const sign=Math.sign(r.x);r.x=7.16*sign;collision(-sign)}
   for(const m of r.marks)if(!m.got&&Math.hypot(m.x-r.x,m.d-r.d)<1.01){
      m.got=true;m.time=t;r.count++;g.events.push('gem');g.react('delight',m.x)
   }
   if(oldD<5&&r.d>=5){g.events.push('splash');g.splash=1}
   if(r.d>=END){g.state='moored';g.events.push('bell');g.helm=g.wind=0}
 }else{
   r.done+=DT;r.speed*=.982;r.v*=.97;r.x*=.981;r.d+=r.speed*DT
 }
 rememberKeel(r)
 const stage=smooth(.0,.58,r.time)
 const pos=world(r.wall,GATE+r.x,-.4-r.d)
 b.vx=(pos.x-b.x)/DT;b.vz=(pos.z-b.z)/DT
 b.x=pos.x;b.z=pos.z
 const a=-Math.PI*.5-r.wall*Math.PI*.5+Math.atan2(r.v,Math.max(2,r.speed))
 b.yaw+=.104*Math.atan2(Math.sin(a-b.yaw),Math.cos(a-b.yaw))
 const alpha=b.yaw+Math.PI*.5+r.wall*Math.PI*.5
 const sx=.47*Math.sin(alpha),sz=.47*Math.cos(alpha)
 const bow=height(r.x+sx,r.d+sz,t),aft=height(r.x-sx,r.d-sz,t)
 b.pitch=mix(b.pitch,.043*r.v+.073*Math.sin(t*3.57)+r.hit*.19*Math.cos(18*t),.118)
 b.roll=mix(b.roll,Math.atan2(bow-aft,.94),.32)
 const y=height(r.x,r.d,t)*.42+(aft+bow)*.29
 b.y=mix(r.start.y,y-.043-.86*clamp(y-aft-.47*Math.sin(b.roll),0,.076),stage)
 b.size=mix(1,1.21,smooth(-1,5,r.d))
 if(r.d<-.15)g.basin.impulse(b.x,b.z,.17*b.vx,.17*b.vz,.068)
}
