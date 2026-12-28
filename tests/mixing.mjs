import {Basin,W,COUNT,DX,DT,C} from '../public/src/basin.mjs'
import assert from 'node:assert/strict'

// Credit each parcel to its source, then follow depth and pigment independently.
// Verify that contact spreads beyond the initial, sharply divided pool.
const basin=new Basin()
const pairs=new Set()
let maxError=0,maxPigmentError=0,maxMixed=0,peakDepth=0,maxClosure=0
for(let i=1;i<=60*20;i++){
   basin.tick()
   if(i%15!==0)continue
   let mixed=0
   const b=basin.balance()
   maxError=Math.max(maxError,Math.abs(b.error))
   maxPigmentError=Math.max(maxPigmentError,...b.byType.map(Math.abs))
   assert(basin.sources.every(s=>s.inAir>0&&s.stream().q>0&&s.impact.q>0))
   for(let j=0;j<COUNT;j++){
      const h=basin.depth[j]
      assert(h>=0&&Number.isFinite(h)&&Number.isFinite(basin.east[j]+basin.south[j]))
      if(basin.solid[j])assert.equal(h,0)
      peakDepth=Math.max(peakDepth,h)
      let count=0,previous=-1,total=0
      for(let l=0;l<4;l++){
        const v=basin.dye[l][j]
        assert(Number.isFinite(v)&&v>=0)
        total+=v
        if(h<.025||v<.1*h)continue
        if(previous>=0)pairs.add(previous+'/'+l)
        count++;previous=l
      }
      maxClosure=Math.max(maxClosure,Math.abs(h-total))
      if(count>=2)mixed++
   }
   maxMixed=Math.max(maxMixed,mixed)
}
assert(maxError<.0001&&maxPigmentError<.0001&&maxClosure<.00001)
assert(pairs.size>=4&&maxMixed>160)
// Hold depth, terrain, initial velocity and time constant and change only
// the pigment in a small neighbourhood. Check the next momentum update.
function probe(type){
   const a=new Basin()
   const i=64*W+96
   for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++){
     const j=i+y*W+x
     a.depth[j]=.21;a.east[j]=.3;a.south[j]=0
     for(let n=0;n<4;n++)a.dye[n][j]=type[n]*.21
   }
   a.flow()
   return {vx:a.east[i]/a.depth[i],vz:a.south[i]/a.depth[i],nu:a.visc[i]}
}
const water=probe([1,0,0,0]),gold=probe([0,0,1,0]),coldGold=probe([0,.5,.5,0]),violet=probe([0,0,0,1])
assert(coldGold.nu>gold.nu&&gold.nu>water.nu)
assert(coldGold.vx<gold.vx&&gold.vx<water.vx)
assert(Math.abs(violet.vx-water.vx)+Math.abs(violet.vz-water.vz)>.001)
console.log(JSON.stringify({seconds:20,sampleEvery:DT*15,pairs:[...pairs].sort(),maxMixedCells:maxMixed,maxMixedSquareMetres:+(maxMixed*DX*DX).toFixed(2),peakDepth,maxVolumeErrorM3:maxError,maxPigmentErrorM3:maxPigmentError,maxCellClosureM:maxClosure,water,gold,coldGold,violet},null,2))
