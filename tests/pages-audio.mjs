import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const url=process.env.VOYAGE_URL||'https://the-museum-is-leaking.pages.dev/'
const browser=await chromium.launch({channel:'chrome',headless:true})
const results=[]
fs.mkdirSync('review',{recursive:true})
try{
 for(const mobile of [false,true]){
  const name=mobile?'touch':'desktop'
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:768},deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile})
  const errors=[],assets=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
  page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);if(/\.(ogg|wav)$/.test(r.url()))assets.push(new URL(r.url()).pathname)})
  // A parallel monitor on the actual signal after the game's master limiter.
  // The connection to the device and the normal game clock are left intact.
  await page.addInitScript(fallback=>{
   if(fallback){
    const f=HTMLMediaElement.prototype.canPlayType
    HTMLMediaElement.prototype.canPlayType=function(type){return type.includes('ogg')?'':f.call(this,type)}
   }
   const s=window.measurement={decoded:0,track:[]}
   const decode=BaseAudioContext.prototype.decodeAudioData,wire=AudioNode.prototype.connect
   BaseAudioContext.prototype.decodeAudioData=function(...args){
    const promise=decode.apply(this,args)
    promise.then(()=>s.decoded++,()=>{})
    return promise
   }
   AudioNode.prototype.connect=function(...args){
    const result=wire.apply(this,args)
    const ctx=this.context
    if(args[0]===ctx.destination&&ctx instanceof AudioContext&&!s.ctx){
      s.ctx=ctx
      const splitter=ctx.createChannelSplitter(2)
      wire.call(this,splitter)
      s.meters=[0,1].map(n=>{const analyser=ctx.createAnalyser();analyser.fftSize=4096;wire.call(splitter,analyser,n);return analyser})
      const tap=ctx.createMediaStreamDestination()
      wire.call(this,tap)
      s.recorder=new MediaRecorder(tap.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:160000})
      s.recorder.ondataavailable=e=>s.track.push(e.data)
      s.recorder.start()
    }
    return result
   }
   s.read=async(ms)=>{
    const data=s.meters.map(()=>new Float32Array(4096)),energy=[0,0]
    let n=0,peak=0,side=0
    const start=performance.now()
    do{
     await new Promise(r=>setTimeout(r,56))
     s.meters.forEach((m,c)=>{m.getFloatTimeDomainData(data[c]);for(const x of data[c]){energy[c]+=x*x;peak=Math.max(peak,Math.abs(x))}})
     for(let i=0;i<4096;i++)side+=(data[0][i]-data[1][i])**2
     n+=4096
    }while(performance.now()-start<ms)
    return {state:s.ctx.state,decoded:s.decoded,rate:s.ctx.sampleRate,peak,rms:energy.map(e=>Math.sqrt(e/n)),difference:Math.sqrt(side/n),label:document.querySelector('#audio').textContent,scene:document.querySelector('#objective').textContent}
   }
   s.finish=async()=>{
    await new Promise(r=>{s.recorder.onstop=r;s.recorder.stop()})
    const reader=new FileReader()
    const done=new Promise(r=>reader.onload=()=>r(reader.result.split(',')[1]))
    reader.readAsDataURL(new Blob(s.track));return await done
   }
  },mobile)
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>document.querySelector('#loading').hidden&&!document.querySelector('#hud').hidden)
  assert(await page.evaluate(()=>window.check===undefined&&!measurement.ctx))
  const select=async id=>mobile?page.locator(id).tap():page.locator(id).click()
  const read=n=>page.evaluate(n=>measurement.read(n),n)
  const shot=key=>page.screenshot({path:'review/pages-'+name+'-'+key+'.jpg',quality:94})
  if(mobile)await shot('launch')
  await select('#explore')
  await page.waitForFunction(()=>measurement.decoded===17)
  await shot('gallery')
  const gallery=await read(900)
  await select('#audio');await page.waitForTimeout(650)
  const muted=await read(450)
  await select('#audio');await page.waitForTimeout(330)
  const back=await read(600)
  await select('#view')
  await page.waitForFunction(()=>document.querySelector('#objective').textContent==='The Eiffel Tower')
  const city=await read(1300)
  await shot('tower')
  await select('#explore')
  await select(mobile?'#watch':'#seineEntry')
  await page.waitForFunction(title=>document.querySelector('#objective').textContent===title,mobile?'Polar Surge':'The Seine')
  const sail=await read(2300)
  await shot('sail')
  fs.writeFileSync('review/pages-'+name+'.webm',Buffer.from(await page.evaluate(()=>measurement.finish()),'base64'))
  const item={name,forcedWavFallback:mobile,assets,errors,gallery,muted,back,city,sail}
  results.push(item)
  fs.writeFileSync('review/pages-audio.json',JSON.stringify({url,version:browser.version(),results},null,2)+'\n')
  console.table([gallery,muted,back,city,sail].map(m=>({name,scene:m.scene,sound:m.label,count:m.decoded,peak:+m.peak.toFixed(5),left:+m.rms[0].toFixed(5),right:+m.rms[1].toFixed(5)})))
  assert.deepEqual(errors,[])
  assert.equal(new Set(assets).size,17);assert(assets.every(s=>s.endsWith(mobile?'.wav':'.ogg')))
  assert(muted.peak<1e-4&&muted.label==='Sound off')
  for(const h of [gallery,back,city,sail])assert(h.state==='running'&&h.rms.every(x=>x>.0001)&&h.difference>0&&h.peak<1&&h.label==='Sound on')
  await page.close()
 }
}finally{await browser.close()}
