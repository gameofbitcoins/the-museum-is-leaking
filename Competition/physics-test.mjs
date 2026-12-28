// Run with node Competition/physics-test.mjs from the source archive.
// No display, packages or network required. This uses the shipping solver.
import assert from 'node:assert/strict'
import {CrossingPair,Pilot} from '../public/src/director.mjs'
import {Passage,DT} from '../public/src/physics.mjs'

function trial(changeAt){
  const p=new CrossingPair()
  const {gold,water}=p
  assert.deepEqual(gold.boat,water.boat)
  for(const field of ['depth','east','south','ground','solid']){
    assert.deepEqual(gold.basin[field],water.basin[field])
  }
  assert.equal(water.basin.dye[2].some(v=>v!==0),false)
  while(!p.done){
    if(p.tick===changeAt){
      for(const boat of p.boats){
        const before={...boat.boat}
        // The usual tap moves the active lunar frame to its opposite stop.
        assert(boat.dest.target<0)
        boat.bend(boat.next,.88,true)
        assert.deepEqual(boat.boat,before)
      }
    }
    p.step()
    assert.equal(gold.helm,water.helm)
    assert.equal(gold.wind,water.wind)
    for(let j=0;j<4;j++){
      assert.deepEqual(gold.leaks[j].landing,water.leaks[j].landing)
      assert.equal(gold.leaks[j].angle,water.leaks[j].angle)
    }
  }
  const waterFirst=water.state==='rise'
  assert.notEqual(gold.state,water.state)
  const second=waterFirst?gold:water
  let secondTick=p.tick
  // The on-screen study pauses at the first arrival. Continue the other
  // boat in this test only, using the already centered helm as before.
  while(second.state==='sail'&&secondTick<480){
    second.helm=0
    second.step()
    second.events.length=0
    secondTick++
  }
  const later=second.state==='rise'?secondTick:null
  return {tiltTick:changeAt,water:waterFirst?p.tick:later,gold:waterFirst?later:p.tick}
}

const game=new Passage(),pilot=new Pilot(true)
game.launch()
for(let tick=1;tick<=283;tick++){
  pilot.drive(game)
  game.step()
  game.events.length=0
}
const shift=pilot.displacement(game)
assert.equal(shift.toFixed(1),'2.7')
const control=trial(null),tilted=trial(114)
assert.deepEqual(control,{tiltTick:null,water:250,gold:null})
assert.deepEqual(tilted,{tiltTick:114,water:301,gold:271})
const result={
  ticksPerSecond:1/DT,shiftMetresAtCapture:shift,trialLimitSeconds:8,
  arrivalsInTicks:[control,tilted],
  goldLeadSeconds:(tilted.water-tilted.gold)*DT
}
console.log(JSON.stringify(result,null,2))
