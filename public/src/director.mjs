// Controls only. The guided opening and the demonstration run the usual
// 60 Hz solver, use the normal inlets and earn pickups by contact.
import {Passage,DT,clamp} from './physics.mjs'
import {channel} from './seas.mjs'

export const turn=tick=>tick>=90&&tick<150?-1:0
export const cueTick=156,autoTap=226

// Baseline keel measurements at 5 Hz, starting at t=2s. Both departures
// start at the settled pool. Replay in tests/director.mjs checks every
// point. No look-ahead simulation or GPU readback during the opening.
export const coast=[
 [.187,5.871],[-.187,6.563],[-.579,7.23],[-.953,7.739],[-1.319,7.865],
 [-1.698,7.87],[-2.089,7.835],[-2.487,7.785],[-2.892,7.721],[-3.244,7.584],
 [-3.609,7.457],[-3.978,7.372],[-4.26,7.309],[-4.459,7.266],[-4.592,7.24],
 [-4.674,7.221],[-4.72,7.204],[-4.743,7.185],[-4.753,7.162],[-4.754,7.135],
 [-4.743,7.104],[-4.722,7.068],[-4.693,7.025],[-4.662,6.976],[-4.636,6.923],
 [-4.62,6.866],[-4.612,6.807],[-4.608,6.747],[-4.6,6.688],[-4.587,6.632],[-4.569,6.581]
]

export class Pilot{
 constructor(watch=false){
   this.watch=watch
   this.tick=0
   this.angled=0
 }
 get waiting(){return this.tick>=cueTick&&!this.angled}
 tilt(s){
   if(this.angled||!s.canDivert||s.crossings)return
   // An early key press is kept until the rudder comes back to centre.
   if(this.tick<cueTick){this.early=true;return}
   this.angled=this.tick
   this.original={...s.dest.landing}
   s.bend(1,.88,true)
   s.events.push('turn')
 }
 displacement(s){
   if(!this.original)return 0
   const jet=s.dest.landing
   return Math.hypot(jet.x-this.original.x,jet.z-this.original.z)
 }
 drive(s){
   s.helm=0
   if(s.state==='sail'&&!s.crossings){
     if(this.waiting&&(this.early||this.watch&&this.tick>=autoTap))this.tilt(s)
     s.helm=turn(this.tick)
     this.tick++
     return
   }
   if(!this.watch)return
   if(s.state==='sail'&&!s.toParis&&s.wet>.89&&Math.abs(s.offset)>.31)s.helm=-Math.sign(s.offset)
   if(s.state==='sea'){
     const o=s.ocean,mark=o.pickups.find(m=>!m.got&&m.d>=o.d-.5)
     let aim=mark?.x??0
     if(o.level===0){
       // Leave the second breaking crest to port, then keep the final
       // rose on our bow until the last rock has passed the keel.
       if(o.d>24&&o.d<32.2)aim=-.66
       if(o.d>38&&o.d<44.3)aim=1.12
     }
     // Use the gap between each pair of ice floes and the bright current.
     if(o.level===1){
       const gate=o.d<19.1?1:3,a=o.rocks[gate],b=o.rocks[gate+1]
       if(a.d-o.d<5.9&&a.d-o.d>-.89)aim=(a.x+b.x)/2
     }
     if(o.level===2&&o.d<40)aim=channel(o.d+1.65)
     if(o.level===0&&o.crest>0&&o.crest<1.25&&o.boost<.16)s.action(true)
     s.helm=clamp((aim-o.x-o.v*.16)*2.6,-1,1)
   }
   if(s.state==='seine'){
     const r=s.ride,mark=r.marks.find(m=>!m.got&&m.d>=r.d-.4)
     const aim=(r.d>31&&r.d<41||r.d>81&&r.d<89)?0:mark?.x??0
     s.helm=clamp((aim-r.x-r.v*.172)*1.6,-1,1)
   }
 }
}

// A separate pair of live simulations. Only the selected world is rendered.
// Stop on the first capture, before the ascent moves either hull off the water.
export class CrossingPair{
 constructor(inspectMix=false){
   this.gold=new Passage(2)
   this.water=new Passage(2)
   this.water.basin.replaceGold()
   this.boats=[this.gold,this.water]
   this.tick=0;this.paused=false;this.done=false;this.index=0
   this.inspectMix=inspectMix
   for(const g of this.boats){g.comparing=true;g.launch()}
 }
 get selected(){return this.boats[this.index]}
 sample(s=this.selected){return s.basin.sample(s.boat.x,s.boat.z)}
 get distance(){const a=this.gold.boat,b=this.water.boat;return Math.hypot(a.x-b.x,a.z-b.z)}
 get seconds(){return this.tick*DT}
 step(){
   if(this.done||this.paused)return
   const turn=this.tick>=85&&this.tick<170?-1:0
   for(const s of this.boats){
     s.helm=turn
     s.step()
     if(s!==this.selected)s.events.length=0
   }
   this.tick++
   this.done=this.tick>=360||this.boats.some(s=>s.state==='rise')
   // Hold both at one instant, when the original hull crosses the
   // gold/lunar interface, including if the water camera is selected.
   if(this.inspectMix&&!this.done&&this.gold.inWater){
     const q=this.sample(this.gold)
     if(q.gold<=.5&&q.gold>.35&&q.moon>.42){
       this.inspectMix=false
       this.paused=true
     }
   }
 }
}
