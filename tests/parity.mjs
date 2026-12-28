// Compare the local server or an earlier standalone HTML (argv[2])
// against the packed game. Compare full RGBA
// buffers at identical simulation ticks, including the two portal views.
import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const browser=await chromium.launch({channel:'chrome',headless:true})
async function snapshot(file){
 const page=await browser.newPage({offline:!!file,viewport:{width:1366,height:768}})
 try{
   await page.goto((file?pathToFileURL(file).href:process.env.VOYAGE_URL||'http://127.0.0.1:4319/')+'?test')
   await page.waitForFunction(()=>window.check)
   return await page.evaluate(async()=>{
     const c=check,ctx=c.scene.gl.getContext()
     const width=ctx.drawingBufferWidth,height=ctx.drawingBufferHeight
     const rgba=new Uint8Array(width*height*4),frames={}
     async function take(name){
       c.draw()
       ctx.readPixels(0,0,width,height,ctx.RGBA,ctx.UNSIGNED_BYTE,rgba)
       if(ctx.getError())throw Error('WebGL readback failed')
       const sum=await crypto.subtle.digest('SHA-256',rgba)
       frames[name]=[...new Uint8Array(sum)].map(b=>b.toString(16).padStart(2,'0')).join('')
     }
     const g=c.getGame()
     await take('Opening')
     g.launch()
     let seen=false
     for(let i=0;i<870;i++){
       if(g.state==='sail')g.helm=g.wet>.89&&Math.abs(g.offset)>.31?-Math.sign(g.offset):0
       g.step();g.events.length=0
       if(i===120)await take('Confluence')
       if(g.state==='rise'&&g.rising>1.12&&!seen){await take('Ascent');seen=true}
       if(g.state==='sea'&&g.ocean.d>7){await take('Polar Surge');break}
     }
     c.startSeine()
     const h=c.getGame()
     for(let i=1;i<=751;i++){
       h.step();h.events.length=0
       if(i===226)await take('Window burst')
       if(i===374)await take('River')
       if(i===631)await take('Bridge piers')
       if(i===718)await take('Under the arch')
     }
     return {width,height,samples:ctx.getParameter(ctx.SAMPLES),frames}
   })
 }finally{await page.close()}
}
try{
 const old=await snapshot(process.argv[2])
 const current=await snapshot('The Museum Is Leaking - Voyage.html')
 const match=Object.keys(old.frames).map(name=>({name,identical:old.frames[name]===current.frames[name]}))
 console.table(match)
 mkdirSync('review',{recursive:true})
 writeFileSync(process.argv[2]?'review/parity.json':process.env.VOYAGE_URL?'review/pages-parity.json':'review/packed-parity.json',JSON.stringify({url:process.env.VOYAGE_URL,match,old,current},null,2)+'\n')
 assert.equal(match.length,8)
 assert.deepEqual(old,current)
}finally{await browser.close()}
