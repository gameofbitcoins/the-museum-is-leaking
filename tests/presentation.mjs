// Measure the live game without the test-only clock, rendering overrides,
// an uncapped browser or any changes to the user's Chrome preferences.
import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const name=process.argv[2]||'presentation'
const route=process.argv[3]||'seine'
const headed=process.env.HEADED==='1'
const testFile=process.env.FILE==='1'
const saverOff=process.env.TEST_SAVER_OFF==='1'
const launch={channel:'chrome',headless:!headed,args:headed?['--window-size=1380,865']:[]}
const size=headed?{viewport:null}:{viewport:{width:1366,height:768},deviceScaleFactor:+(process.env.DPR||1)}
// For a low-battery comparison use only a new, disposable profile.
const temp=saverOff?await chromium.launchPersistentContext('',{...launch,...size,locale:'en-US'}):null
const browser=temp?temp.browser():await chromium.launch(launch)
const page=temp?temp.pages()[0]:await browser.newPage(size)
const monitor=await browser.newBrowserCDPSession()
const errors=[]
const stamps=[],marks=[],animation=[]
page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,210))})
page.on('pageerror',e=>errors.push(e.message))
mkdirSync('review',{recursive:true})
const shot=label=>page.screenshot({path:'review/'+name+'-'+label+'.jpg',quality:94})
monitor.on('Tracing.dataCollected',({value})=>{
 for(const e of value){
    if(e.name==='Display::FrameDisplayed')stamps.push(e.ts/1000)
    if(e.name==='AnimationFrame::Presentation')animation.push(e.ts/1000)
    if(e.name?.startsWith('voyage-mark-'))marks.push([e.ts/1000,e.name.slice(12)])
 }
})
const summarize=a=>{
 a.sort((l,r)=>l-r)
 const d=a.slice(1).map((v,i)=>v-a[i]).sort((l,r)=>l-r)
 if(d.length===0)return {intervals:0}
 return {intervals:d.length,seconds:+((a.at(-1)-a[0])/1000).toFixed(3),
  fps:+(1000*d.length/(a.at(-1)-a[0])).toFixed(2),p95Ms:+d[Math.floor(.95*d.length)].toFixed(2),maxMs:+d.at(-1).toFixed(2),
  gapsOver25ms:d.filter(t=>t>25).length}
}
try{
 if(temp){
   await page.goto('chrome://settings/performance')
   const saver=page.getByRole('switch',{name:/energy saver/i})
   await saver.waitFor({timeout:7500})
   if(await saver.isChecked())await saver.click()
   assert(!await saver.isChecked())
 }
 const url=testFile?new URL('../The Museum Is Leaking - Voyage.html',import.meta.url).href:process.env.VOYAGE_URL||'http://127.0.0.1:'+(process.env.PORT||4319)+'/'
 await page.goto(url+'?fps=1')
 await page.waitForFunction(()=>document.querySelector('#loading').hidden)
 await page.bringToFront()
 await page.click('#audio')
 await page.waitForTimeout(2000)
 const info=await page.evaluate(async()=>{
   const gl=document.querySelector('canvas').getContext('webgl2')
   const power=await navigator.getBattery?.()
   return {gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
     screen:[screen.width,screen.height],dpr:devicePixelRatio,viewport:[innerWidth,innerHeight],
     pixels:[gl.drawingBufferWidth,gl.drawingBufferHeight],samples:gl.getParameter(gl.SAMPLES),
     battery:power?.level,charging:power?.charging,normalClock:typeof window.check==='undefined'}
 })
 console.log(info)
 assert(info.normalClock&&info.samples>0)
 await shot('launch')
 await monitor.send('Tracing.start',{categories:'-*,disabled-by-default-display.framedisplayed,blink.user_timing,devtools.timeline',transferMode:'ReportEvents'})
 await page.evaluate(()=>{
   const a=window.samples=[]
   // Count full-colour clears of the onscreen WebGL buffer. Tracking
   // binds in JS avoids a synchronizing gl.getParameter on every frame.
   const gl=document.querySelector('canvas').getContext('webgl2')
   const bind=gl.bindFramebuffer,clear=gl.clear
   let target=null,draws=0
   gl.bindFramebuffer=function(type,value){
     if(type!==this.READ_FRAMEBUFFER)target=value
     return bind.call(this,type,value)
   }
   gl.clear=function(mask){
     if(!target&&(mask&this.COLOR_BUFFER_BIT))draws++
     return clear.call(this,mask)
   }
   window.removeCounters=()=>{gl.bindFramebuffer=bind;gl.clear=clear}
   const next=t=>{
     const label=document.querySelector('#experiment')?.hidden===false?'Live comparison':document.querySelector('#objective').textContent
     if(a.at(-1)?.[1]!==label)performance.mark('voyage-mark-'+label)
     a.push([t,label,document.visibilityState,draws])
     window.observation=requestAnimationFrame(next)
   }
   window.observation=requestAnimationFrame(next)
 })
 await page.waitForTimeout(2300)
 if(route==='watch'||route==='opening'){
    await page.click('#watch')
    await page.locator('#helm').waitFor({state:'visible'})
    await page.locator('#finale').waitFor({state:'visible',timeout:130000})
    const score=await page.locator('#tally').textContent()
    console.log('Watched full voyage',score)
    assert.match(score,/12 of 12.*8 of 8/)
    if(route==='opening')await page.click('#explore')
 }
 if(route==='rescue'||route==='opening'){
    await page.click('#save')
    await page.locator('#catch').waitFor({state:'visible'})
    await page.waitForTimeout(900)
    await page.click('#catch')
    await page.waitForFunction(()=>document.querySelector('#objective').textContent==='Polar Surge')
    await page.waitForTimeout(2000)
    await page.click('#reset')
    await page.click('#compare')
    await page.waitForTimeout(1600)
    await page.click('#waterRun')
    await page.locator('#hold').waitFor({state:'hidden'})
    console.log('Finish',await page.locator('#separation').textContent())
    await page.click('#goldRun')
    await page.click('#isolate')
    await page.waitForFunction(()=>document.querySelector('#hold').textContent==='Resume')
    console.log('Mixture',await page.locator('#ingredients').textContent())
    await page.click('#hold')
    await page.locator('#hold').waitFor({state:'hidden'})
    await page.click('#leaveLab')
 }else if(route==='seine'){
    await page.click('#seineEntry')
    await page.waitForFunction(()=>document.querySelector('#objective').textContent==='The Seine')
    await page.waitForTimeout(2140)
    await page.keyboard.down('ArrowLeft');await page.waitForTimeout(420);await page.keyboard.up('ArrowLeft')
    await page.waitForTimeout(1060)
    await page.keyboard.down('ArrowRight');await page.waitForTimeout(840);await page.keyboard.up('ArrowRight')
    await page.keyboard.down('w')
    await page.locator('#finale').waitFor({state:'visible',timeout:42000})
    await page.keyboard.up('w')
 }else if(route==='tides'){
    // Real live clock, ordinary HUD and keyboard controls. Divert the
    // first crossing, then sail one complete circuit with the chart on
    // each return. No simulation or rendering APIs are exposed here.
    await page.keyboard.press('l')
    await page.waitForTimeout(1200)
    await page.locator('body > canvas').focus()
    await page.keyboard.press('Space')
    await page.locator('#divert').waitFor({state:'visible',timeout:2800})
    for(const [i,title] of ['The Midas Flood','Moon’s Undertow','The Tempest','Polar Surge'].entries()){
      if(i)await page.keyboard.press('l')
      await page.waitForTimeout(430)
      if(!i){
        await page.keyboard.press('Shift+1')
        await page.keyboard.press('Shift+2')
        await page.keyboard.press('3')
        await page.keyboard.press('Shift+4')
        await page.waitForTimeout(150)
        console.log('After diversion',await page.locator('#objective').textContent())
      }
      const start=Date.now()
      let held=''
      for(;;){
        const [goal,help]=await page.evaluate(()=>['objective','courseName'].map(id=>document.getElementById(id).textContent))
        if(goal.startsWith('Entering')||goal===title)break
        const direction=help==='Steer left'?'ArrowLeft':help==='Steer right'?'ArrowRight':''
        if(direction!==held){
           if(held)await page.keyboard.up(held)
           if(direction)await page.keyboard.down(direction)
           held=direction
        }
        if(Date.now()-start>19000)throw Error('Failed to reach '+title+' from '+goal)
        await page.waitForTimeout(97)
      }
      if(held)await page.keyboard.up(held)
      await page.waitForFunction(title=>document.querySelector('#objective').textContent===title,title)
      if(i===2){
        await page.waitForFunction(()=>document.querySelector('#maneuver').classList.contains('ready'))
        await page.keyboard.press('Space')
      }
      if(i===3){await page.keyboard.down('Space');await page.waitForTimeout(720);await page.keyboard.up('Space')}
      await page.waitForFunction(()=>document.querySelector('#objective').textContent.startsWith('Sail to'),undefined,{timeout:27000})
    }
    await page.waitForFunction(()=>document.querySelector('#objective').textContent==='The Seine',undefined,{timeout:8500})
    await page.keyboard.down('w')
    await page.locator('#finale').waitFor({state:'visible',timeout:42000})
    await page.keyboard.up('w')
    console.log('Automatic river finish',await page.locator('#tally').textContent())
 }else if(route==='explore'){
    await page.click('#explore')
    const look=async (key,ms)=>{
      await page.keyboard.down(key)
      await page.waitForTimeout(ms)
      await page.keyboard.up(key)
    }
    await look('ArrowRight',2150)
    await look('a',490)
    await look('ArrowLeft',1620)
    await look('w',510)
    await page.waitForTimeout(870)
    for(const label of ['The Eiffel Tower','Montmartre','The Seine']){
      await page.click('#view')
      await page.waitForFunction(l=>document.getElementById('objective').textContent===l,label)
      await look('=',480)
      await look('ArrowRight',350)
      await page.waitForTimeout(1700)
      await look('ArrowLeft',690)
      await page.waitForTimeout(680)
      await look('-',480)
    }
    await page.click('#explore')
    await page.waitForFunction(()=>document.getElementById('objective').textContent==='The Tempest')
 }else if(route==='gallery'){
    await page.mouse.move(408,228);await page.mouse.down()
    await page.mouse.move(535,262,{steps:12});await page.mouse.up()
    await page.waitForFunction(()=>document.querySelector('#courseName').textContent==='Steer left')
    await page.keyboard.down('ArrowLeft')
    await page.waitForFunction(()=>document.querySelector('#objective').textContent.startsWith('Entering'))
    await page.keyboard.up('ArrowLeft')
    await page.waitForFunction(()=>document.querySelector('#objective').textContent==='Polar Surge')
    await page.keyboard.down('ArrowRight');await page.waitForTimeout(463);await page.keyboard.up('ArrowRight')
    await page.waitForTimeout(610)
    await page.keyboard.down('ArrowLeft');await page.waitForTimeout(863);await page.keyboard.up('ArrowLeft')
    await page.waitForFunction(()=>document.querySelector('#objective').textContent==='Sail to the Midas Flood')
 }
 await page.waitForTimeout(1730)
 await page.evaluate(()=>{cancelAnimationFrame(window.observation);performance.mark('voyage-mark-stop');window.removeCounters()})
 await page.waitForTimeout(180)
 const done=new Promise(resolve=>monitor.once('Tracing.tracingComplete',resolve))
 await monitor.send('Tracing.end');await done
 const samples=await page.evaluate(()=>window.samples)
 await shot('end')
 marks.sort((a,b)=>a[0]-b[0])
 const during=t=>t>=marks[0][0]&&t<marks.at(-1)[0]
 const drawn=samples.filter((s,i)=>i&&s[3]!==samples[i-1][3])
 const stats={url:page.url(),chrome:browser.version(),window:headed?'visible':'headless',route,file:testFile,energySaver:saverOff?'off in temporary test profile':'default',...info,
  draws:summarize(drawn.map(s=>s[0])),callbacks:summarize(samples.map(a=>a[0])),displayed:summarize(stamps.filter(during)),webPresent:summarize(animation.filter(during)),meter:await page.locator("#fps").textContent(),scenes:[]}
 const gaps=drawn.slice(1).map(([t,scene],i)=>({scene,time:+((t-samples[0][0])/1000).toFixed(2),ms:+(t-drawn[i][0]).toFixed(2)}))
 stats.longestFrames=gaps.sort((a,b)=>b.ms-a.ms).slice(0,6)
 console.log(stats.longestFrames)
 for(let i=0;i<marks.length-1;i++){
    const [begin,label]=marks[i],end=marks[i+1][0]
    // Each visit has its own interval, even if a title appears twice.
    const frameOrigin=marks[0][0]-samples[0][0]
    stats.scenes.push({label,draws:summarize(drawn.filter(s=>s[1]===label&&s[0]+frameOrigin>=begin-18&&s[0]+frameOrigin<end+18).map(s=>s[0])),displayed:summarize(stamps.filter(t=>t>=begin&&t<end))})
 }
 console.log(stats.draws,stats.displayed,stats.meter)
 console.table(stats.scenes.map(s=>({label:s.label,game:s.draws.fps,...s.displayed})))
 writeFileSync('review/'+name+'.json',JSON.stringify(stats,null,2)+'\n')
 await page.keyboard.press('f');await page.locator('#fps').waitFor({state:'hidden'})
 await page.keyboard.press('f');await page.locator('#fps').waitFor({state:'visible'})
 assert.deepEqual(errors,[]);assert(samples.every(a=>a[2]==='visible'))
 assert(stats.draws.intervals>80&&stats.displayed.intervals>80&&stats.scenes.length>0)
}finally{if(temp)await temp.close();else await browser.close()}
