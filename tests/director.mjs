import assert from 'node:assert/strict'
import {Passage,DT} from '../public/src/physics.mjs'
import {Pilot,CrossingPair,turn,coast,cueTick} from '../public/src/director.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'

// Check each plotted no-tilt position against a separate, unassisted launch.
const report={miss:{},rescues:[]}
const s=new Passage()
s.launch()
let k=0,worst=0
for(let tick=1;tick<=480;tick++){
  s.helm=turn(tick-1)
  s.step();s.events.length=0
  if(tick>=120&&tick%12===0){
     const [x,z]=coast[k++]
     worst=Math.max(worst,Math.hypot(s.boat.x-x,s.boat.z-z))
  }
}
assert.equal(k,coast.length)
assert(worst<.00071)
assert.equal(s.state,'sail')
report.miss={points:k,maxErrorMetres:worst,stateAtEight:s.state}
for(const tap of [0,cueTick,cueTick+21,204,226,270,300]){
  const g=new Passage(),p=new Pilot()
  g.launch()
  let enter=0,movement=0,afterOneSecond=0
  for(let t=0;t<480;t++){
    if(t===tap){
      const fixed={...g.boat}
      p.tilt(g)
      assert.deepEqual(g.boat,fixed)
    }
    p.drive(g)
    assert.equal(g.helm,turn(t))
    g.step();g.events.length=0
    if(g.state==='rise'&&!movement)movement=p.displacement(g)
    if(p.angled&&t+1-p.angled===60)afterOneSecond=p.displacement(g)
    if(g.state==='sea'){enter=t+1;break}
  }
  // A late tap can put the hull within capture distance while the
  // moving sheet is still arriving. Compare shift at a fixed age too.
  assert(enter&&g.level===1&&g.crossings===1&&movement>1.5&&afterOneSecond>2)
  report.rescues.push({tap,tilted:p.angled,entryTick:enter,seconds:enter*DT,shiftAtCapture:movement,afterOneSecond})
}

// The only changed initial condition is the identity of the gold pigment.
// Track mass from emissions through flight, contact, drainage and mixing.
const pair=new CrossingPair(),{gold,water}=pair
assert.deepEqual(gold.boat,water.boat)
for(const field of ['depth','east','south','ground','solid']){
  assert.deepEqual(gold.basin[field],water.basin[field])
}
let mixed=0,maxMassError=0
const log=[]
while(!pair.done){
   if(pair.tick===104){
      pair.paused=true
      pair.step()
      assert.equal(pair.tick,104)
      pair.paused=false
   }
   pair.index=+(pair.tick%70>=35);pair.step()
   assert.equal(gold.helm,water.helm)
   assert.equal(gold.time,water.time)
   assert.equal(gold.wind,water.wind)
   for(let i=0;i<4;i++){
     for(const key of ['angle','target','emitted','inAir']){
       assert.equal(gold.leaks[i][key],water.leaks[i][key])
     }
     assert.deepEqual(gold.leaks[i].landing,water.leaks[i].landing)
   }
   const {x,z}=gold.boat
   const f=gold.basin.sample(x,z)
   if(gold.inWater&&f.gold>.1&&f.moon>.1)mixed++
   if(pair.tick%12===0||pair.done){
     log.push({tick:pair.tick,apart:pair.distance,gold:[x,z],water:[water.boat.x,water.boat.z],fractions:[f.gold,f.moon]})
     for(const g of pair.boats){
        const b=g.balance()
        maxMassError=Math.max(maxMassError,...b.byType.map(Math.abs),Math.abs(b.error))
     }
   }
}
assert.equal(water.basin.dye[2].some(v=>v!==0),false)
assert.equal(gold.state,'sail');assert.equal(water.state,'rise')
assert(mixed>0&&maxMassError<.00001&&pair.distance>1)
const end=pair.seconds
pair.step();assert.equal(pair.seconds,end)
report.mix={seconds:end,metres:pair.distance,gold:gold.state,water:water.state,mixedTicks:mixed,maxMassError,log}

const live=new Passage(),p=new Pilot(true)
const at=[]
live.launch()
let duration=0
for(let i=0;i<7200;i++){
 const prev=live.state
 p.drive(live);live.step();live.events.length=0
 if(prev!==live.state)at.push([i+1,live.state,live.level])
 if(live.state==='moored'){duration=(i+1)*DT;break}
}
assert.equal(live.score,12)
assert.equal(live.ride?.count,8)
assert.equal(live.completed.size,4)
assert.equal(live.trials.size,4)
assert(live.traces.every(o=>o.path.length===105&&o.roses===3))
assert(duration>0)
report.watch={duration,roses:live.score,river:live.ride.count,trials:live.trials.size,bumps:live.bumps,at}
mkdirSync('review',{recursive:true})
writeFileSync('review/save-director.json',JSON.stringify(report,null,2)+'\n')
console.log(report.miss,report.rescues,{end,metres:pair.distance,mixed,maxMassError},report.watch)
