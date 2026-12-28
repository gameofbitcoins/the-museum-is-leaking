// Reproject samples inside the illuminated bridge piers as the camera
// moves. A stationary patch should retain its colour through subpixel pans.
import {boot} from './browser.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const {page,browser}=await boot(1440,810)
const label=process.argv[2]||'piers'
try{
 const result=await page.evaluate(()=>{
   const c=check,{gl,camera,seine,scene}=c.scene
   c.startSeine()
   const g=c.getGame(),ctx=gl.getContext(),w=ctx.drawingBufferWidth,h=ctx.drawingBufferHeight
   const pixels=new Uint8Array(w*h*4),report=[]
   // Sample the two sides of both bridges from just upstream. The
   // ordinary shader and MSAA settings are left intact.
   for(const distance of [38,86]){
     for(let i=0;i<1600&&(!g.ride||g.ride.d<distance-7);i++)g.step()
     c.draw()
     const origin=camera.position.clone()
     for(const sign of [-1,1]){
       const centre=seine.root.localToWorld(origin.clone().set(sign*5.53,-.245,1.36-distance))
       let prev,changes=0,max=0,total=0
       for(let i=0;i<18;i++){
         camera.position.copy(origin).addScaledVector(origin.clone().setFromMatrixColumn(camera.matrixWorld,0),.00022*i)
         camera.updateMatrixWorld()
         gl.render(scene,camera)
         const p=centre.clone().project(camera)
         const x=Math.round((p.x+1)*w/2),y=Math.round((p.y+1)*h/2)
         const W=58,H=22
         if(x<=W/2||x>=w-W/2||y<=H/2||y>=h-H/2)throw Error('pier outside camera')
         ctx.readPixels(x-W/2,y-H/2,W,H,ctx.RGBA,ctx.UNSIGNED_BYTE,pixels)
         if(prev&&i>1){
            for(let j=0;j<W*H*4;j+=4){
              const delta=Math.abs(pixels[j]-prev[j])
              max=Math.max(max,delta);changes+=delta>28;total++
            }
         }
         prev=pixels.slice(0,W*H*4)
       }
       report.push({distance,sign,changes,total,max,percent:+(100*changes/total).toFixed(2)})
       camera.position.copy(origin);camera.updateMatrixWorld()
     }
   }
   return report
 })
 console.table(result)
 fs.writeFileSync('review/'+label+'.json',JSON.stringify(result,null,2))
 if(label!=='old-piers') for(const patch of result)assert(patch.percent<2.5,JSON.stringify(patch))
}finally{await browser.close()}
