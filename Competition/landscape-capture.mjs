// A fresh 16:9 cut from the playable build. All shots use the live game's
// own cameras, animated windows, helm, lighting, sounds and fixed 60 Hz step.
// Run from the Voyage folder. --proof renders selected frames for review.
import {boot} from '../tests/browser.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const proof=process.argv.includes('--proof')
const work='review/paris-trailer'
const rate=48000
const shots=[
  ['gallery',210],['Marin',90],
  ['crossing',570,1],['gold',120,1453],['whirlpool',120,2404],['storm',270,3624],
  ['river',150],['metro',150],['tower',150],
  ['escape',390,3894],['arch',270,4430]
]
const total=shots.reduce((a,[,n])=>a+n,0)
const marks=new Set([0,46,101,149,207,210,239,267,280,299,300,330,386,450,513,583,630,699,790,820,869,900,955,1050,1081,1140,1261,1308,1350,1378,1380,1455,1529,1530,1605,1679,1680,1755,1829,1830,1893,1956,1986,2020,2049,2100,2170,2219,2220,2290,2343,2410,2460,total-1])
const out=work+(proof?'/proof':'/frames')
mkdirSync(out,{recursive:true})
const {page,browser}=await boot(1920,1080)
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
try{
 await page.evaluate(async ({rate,total})=>{
   const c=window.check,s=c.sound,base=document.querySelector('body>canvas')
   await c.scene.complete
   if(base.width!==1920||base.height!==1080)throw Error('Wrong capture size')
   const {viewpoints}=await import('/src/city.mjs')
   s.now=0;s.start(new OfflineAudioContext(2,rate*total/60,rate))
   const cues=[],event=s.event.bind(s)
   let skipping=false
   // Use the splash as the cut back to the room, keeping the trailer's
   // sound design consistent with the previous competition film.
   s.event=(name,x)=>{if(!skipping&&name!=='tumble'&&name!=='ouch'){cues.push([name,Math.round(60*s.now)]);event(name,x)}}
   const key=k=>window.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true}))
   const click=id=>document.getElementById(id).click()
   let tick=0,tour=null,last=0
   function silent(n){
    skipping=true
    while(n>0){const step=Math.min(n,160);c.advance(step);n-=step}
    skipping=false
   }
   window.movie={
    start(name,frame,first){
      s.now=frame/60;last=-1
      if(name==='gallery'){
        click('explore')
        tour={x:0,z:4.86,yaw:-.95,pitch:.31,range:8.76}
        c.setTour(tour)
      }
      if(name==='Marin'){c.setTour(null);key('b');silent(40)}
      if(name==='crossing'){click('watch');if(!c.getPilot()?.watch)throw Error('Watch failed')}
      const bay=['tower','metro','river'].indexOf(name)
      if(bay>=0){
        if(!tour)throw Error('No camera')
        if(name==='river')tour={x:0,z:4.86}
        Object.assign(tour,{city:viewpoints[bay],yaw:0,pitch:0,range:8})
        c.setTour(tour)
        // Wait with the helm paused as a visitor can in Explore. Cut out
        // the wait between the passing riverboat, the train and the beacon.
        silent(1)
        const night=tour.water.time+tour.water.tourTime
        const cue=[99.35,93.77,88.05][bay]
        if(night>cue)throw Error('Missed departure at '+night)
        silent(Math.round((cue-night)*60))
      }
      if(name==='escape'){c.setTour(null)}
      if(first){silent(first-tick-1);tick=first-1}
    },
    take(name,i,n,frame,first){
      const t=i/(n-1),d=t*t*(3-2*t),a=.45*t+.55*d
      s.now=frame/60
      if(name==='gallery')Object.assign(tour,{yaw:-1.13+.75*a,pitch:.368-.206*a,range:9.68-3.45*a,x:.45-a*.92,z:5.42-2.74*a})
      if(name==='river')Object.assign(tour,{yaw:.30-.58*a,pitch:.34-.22*a,range:5.41+.85*a})
      if(name==='metro')Object.assign(tour,{yaw:-.35+.59*a,pitch:.16-.17*a,range:6.85-1.26*a})
      if(name==='tower')Object.assign(tour,{yaw:-.26+.28*a,pitch:.17-.21*a,range:8.05-1.08*a})
      if(name==='Marin'&&i>=55&&last<55){
         silent(54-last);last=54;key('b')
      }
      if(i>last+1)silent(i-last-1)
      if(first)tick+=i-last
      last=i
      c.advance(1)
      const g=c.getGame()
      return {jpg:base.toDataURL('image/jpeg',.985),log:{name,frame,tick:first?tick:null,state:g.state,roses:g.score,river:g.ride?.count,d:g.ride?.d,view:document.querySelector('#objective').textContent}}
    },
    async mix(){
      const rendered=await s.ctx.startRendering(),data=new Float32Array(rendered.length*2)
      const [l,r]=[rendered.getChannelData(0),rendered.getChannelData(1)]
      let peak=0
      for(let i=0;i<rendered.length;i++){
        data[2*i]=l[i];data[2*i+1]=r[i];peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]))
      }
      const buf=new Uint8Array(data.buffer)
      let chars=''
      for(let i=0;i<buf.length;i+=16384)chars+=String.fromCharCode(...buf.subarray(i,i+16384))
      return {pcm:btoa(chars),peak,cues}
    }
   }
 },{rate,total})
 await page.waitForFunction(()=>!!check.sound.city&&!!check.info().ready,null,{timeout:30000})
 const log=[]
 let frame=0
 for(const [name,n,first] of shots){
  await page.evaluate(args=>movie.start(...args),[name,frame,first])
  for(let i=0;i<n;i++,frame++){
    if(proof&&!marks.has(frame)&&i>0&&i!==n-1)continue
    const data=await page.evaluate(args=>movie.take(...args),[name,i,n,frame,first])
    writeFileSync(out+'/'+String(frame).padStart(4,'0')+'.jpg',Buffer.from(data.jpg.split(',')[1],'base64'))
    log.push(data.log)
  }
  const v=log.at(-1)
  console.log(name,frame,v.view,v.state,v.roses,v.river??'')
 }
 writeFileSync(out+'.json',JSON.stringify({url:page.url(),shots,total,log},null,2))
 assert.equal(frame,total)
 assert.equal(log.at(-1).roses,12)
 assert.equal(log.at(-1).state,'seine')
 assert.equal(log.at(-1).river,3)
 if(!proof){
   const {pcm,peak,cues}=await page.evaluate(()=>movie.mix())
   assert(peak>0&&isFinite(peak))
   assert.equal(cues.filter(([name])=>name==='burst').length,1)
   writeFileSync(work+'/sound.f32',Buffer.from(pcm,'base64'))
   writeFileSync(work+'/mix.json',JSON.stringify({rate,peak,cues},null,2))
   console.log('Peak',peak,'dur',total/60,'events',cues.length)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
