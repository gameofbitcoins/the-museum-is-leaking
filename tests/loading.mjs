// Cold, cache-enabled Chrome contexts, the real animation clock and normal
// event handlers. Measure both opening and instant departures separately.
import {createRequire} from 'node:module'
import {writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const port=process.env.PORT||4319
const tag=process.argv[2]||'launch'
const trials=+(process.argv[3]||3)
const mbps=+(process.env.MBPS||25),latencyMs=mbps?60:0
const url=process.env.VOYAGE_URL||'http://127.0.0.1:'+port+'/'
const browser=await chromium.launch({channel:'chrome',headless:true})
const results=[]
mkdirSync('review',{recursive:true})
try{
for(let trial=0;trial<trials;trial++){
  const direct=trial%3===1,guided=process.argv.includes('--guide')&&!direct
  const mode=direct?'direct Seine':guided?(trial===2?'Watch a run':'Save Marin'):'launch'
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  const cdp=await page.context().newCDPSession(page)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,320))})
  page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
  await cdp.send('Network.enable')
  if(mbps)await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:latencyMs,downloadThroughput:mbps*1e6/8,uploadThroughput:10e6/8})
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:90000})
  await page.waitForFunction(()=>document.getElementById('loading').hidden&&!document.getElementById('hud').hidden,null,{timeout:60000})
  const inspect=()=>page.evaluate(async()=>{
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
   const ms=Math.round(performance.now()),groups={},sizes={},repeats=[],marks={}
   const entries=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
   for(const res of entries){
     const path=new URL(res.name).pathname
     const cat=path.split('/')[1]||'html'
     const bytes=res.transferSize>0?res.encodedBodySize:0
     if(bytes&&sizes[path])repeats.push(path)
     groups[cat]=(groups[cat]||0)+bytes
     sizes[path]=(sizes[path]||0)+bytes
   }
   for(const e of performance.getEntriesByType('mark'))marks[e.name]=Math.round(e.startTime)
   const nav=performance.getEntriesByType('navigation')[0]
   return {ms,ttfb:Math.round(nav.responseStart),protocol:nav.nextHopProtocol,bytes:Object.values(groups).reduce((s,t)=>s+t,0),groups,repeats,sizes,marks}
  })
  const ready=await inspect()
  if(trial===2)await page.screenshot({path:'review/'+tag+'-ready.jpg',quality:95})
  const clickMs=await page.evaluate(()=>Math.round(performance.now()))
  if(guided)await page.click(trial===2?'#watch':'#save')
  else await page.keyboard.press(direct?'5':'Space')
  await page.waitForFunction(()=>!document.getElementById('haul').hidden,null,{timeout:30000})
  const sailMs=await page.evaluate(()=>Math.round(performance.now()))
  if(guided&&trial!==2)await page.click('#catch',{timeout:30000})
  await page.waitForFunction(()=>performance.getEntriesByName('museum-seas').length&&performance.getEntriesByName('museum-paris').length,null,{timeout:60000})
  const all=await inspect()
  if(direct)await page.waitForFunction(()=>document.getElementById('objective').textContent==='The Seine',null,{timeout:14000})
  if(guided)await page.waitForFunction(()=>document.getElementById('objective').textContent==='Polar Surge',null,{timeout:16000})
  await page.screenshot({path:'review/'+tag+'-'+trial+'.jpg',quality:93})
  const status=await page.locator('#audio').innerText()
  let warm
  if(process.argv.includes('--warm')){
    await page.reload({waitUntil:'domcontentloaded',timeout:90000})
    await page.waitForFunction(()=>document.getElementById('loading').hidden&&!document.getElementById('hud').hidden,null,{timeout:60000})
    warm=await inspect()
    console.log('Warm',warm.ms,warm.marks)
  }
  const record={trial,mode,ready,clickMs,sailMs,all,status,errors,warm}
  results.push(record)
  console.log(mode,ready.ms,ready.bytes,sailMs,all.marks,all.repeats,all.bytes,status,errors)
  writeFileSync('review/'+tag+'.json',JSON.stringify({url,mbps,latencyMs,chrome:browser.version(),results},null,2))
  assert.deepEqual(errors,[])
  assert.deepEqual(all.repeats,[])
  assert.match(status,/sound on/i)
  await page.context().close()
}
}finally{await browser.close()}
