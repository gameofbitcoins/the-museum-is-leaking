// Run from the Voyage directory with the local game server listening.
// No game patches. The movie follows the public watch pilot and the paired
// physics test. Skipped intervals still advance the game's normal solver.
import {boot} from '../tests/browser.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'

const output=process.env.CUT_WORK||'review/competition-edit'
const draft=process.argv.includes('--draft')
const audioOnly=process.argv.includes('--mix')
const finishOnly=process.argv.includes('--finish')
const scenes=process.argv.filter(a=>['wide','tall','pair'].includes(a))
const visited=new Set([1,12,32,60,108,159,196,226,253,282,317,361,391,427,471,502,540,1480,1520,1569,2480,2520,2569,3720,3760,3785,3810,3830,3865,3900,3950,4020,4045,4070,4110,4160,4220,4280,4330,4379,4430,4500,4560,4600,4680,4750,4840,4930])
const compare=new Set([1,24,39,60,100,114,135,160,196,222,245,250,265,271])
const fps=60, duration=34.5, rate=48000
const shots=[[1,540],[1480,1569],[2480,2569],[3720,4259],[4494,4673]]
const frameName=n=>('0000'+n).slice(-4)+'.jpg'
const save=(dir,frame,jpeg)=>{
  fs.mkdirSync(dir,{recursive:true})
  fs.writeFileSync(dir+'/'+frameName(frame),Buffer.from(jpeg.split(',')[1],'base64'))
}
fs.mkdirSync(output,{recursive:true})
for(const shot of scenes.length?scenes:['pair','tall','wide']){
  const [w,h]=shot==='wide'?[1920,1080]:shot==='pair'?[1512,1512]:[1080,1920]
  console.log('Opening',shot,w,h)
  const {page,browser}=await boot(w,h)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,220))})
  try{
    await page.evaluate(async({rate,duration})=>{
      const c=check,s=c.sound,base=document.querySelector('body>canvas')
      await c.scene.complete
      const {CrossingPair}=await import('/src/director.mjs')
      // Record the game framebuffer and, during the guided rescue, its own
      // survey layer. No generated artwork, additional effects or fake wakes.
      const recorder=document.createElement('canvas')
      recorder.width=base.width;recorder.height=base.height
      const ctx=recorder.getContext('2d',{alpha:false})
      function frame(survey=false){
        const track=document.getElementById('survey')
        if(!survey||!track)return base.toDataURL('image/jpeg',.978)
        ctx.drawImage(base,0,0)
        ctx.drawImage(track,0,0,base.width,base.height)
        return recorder.toDataURL('image/jpeg',.978)
      }
      const cues=[]
      s.now=0
      s.start(new OfflineAudioContext(2,rate*duration,rate))
      const trigger=s.event.bind(s)
      let silent=false
      // Keep the falling sail, the impact and water clear in the film mix.
      // The game retains its original character reactions.
      s.event=(name,x)=>{if(!silent&&name!=='tumble'&&name!=='ouch'){
        cues.push([name,+s.now.toFixed(4),x]);trigger(name,x)
      }}
      const verify=(ok,label)=>{if(!ok)throw Error(label)}
      let tick=0, elapsed=0, pair=null, turn=false, control=null, p0
      window.direct={
        start(){
          document.getElementById('watch').click()
          verify(c.getPilot()?.watch,'Could not start the live voyage')
        },
        voyage(target,filmFrame,noPicture=false){
          silent=true
          while(tick+1<target){
            const steps=Math.min(150,target-tick-1)
            c.advance(steps)
            tick+=steps
          }
          silent=false
          s.now=filmFrame/60
          verify(tick+1===target,'Sequence error')
          c.advance(1);tick++
          const game=c.getGame(),pilot=c.getPilot()
          const moved=pilot?.angled&&tick<=283?pilot.displacement(game):undefined
          return {photo:noPicture?null:frame(tick<330),info:{tick,filmFrame,level:game.level,state:game.state,roses:game.score,river:game.ride?.count,moved}}
        },
        test(second){
          turn=second
          pair=new CrossingPair()
          p0=pair.gold.dest.target
          verify(p0<0,'Expected the original lunar frame')
        },
        pairFrame(target,filmFrame){
          const p=pair
          while(p.tick<target&&!p.done){
            if(p.tick===114 && turn){
              for(const instance of p.boats)instance.bend(instance.next,.88,true)
            }
            p.step()
            verify(p.gold.helm===p.water.helm,'Inputs diverged')
            verify(p.gold.dest.angle===p.water.dest.angle,'Frames diverged')
          }
          verify(p.tick===target,'Unexpected finish')
          const photos=[]
          for(const g of [p.water,p.gold]){
            c.scene.render(g)
            photos.push(frame())
          }
          return {photos,tick:p.tick,apart:p.distance,done:p.done,winner:p.done?(p.gold.state==='rise'?'gold':'water'):null}
        },
        waterFinish(tick){
          // The normal comparison pauses at first capture. Keep the gold
          // picture stopped and let water finish its own unchanged course.
          const g=pair.water
          verify(pair.tick===271&&pair.done&&pair.gold.state==='rise'&&g.state==='sail','Incorrect second test')
          g.helm=0
          g.step()
          g.events.length=0
          c.scene.render(g)
          return {tick,photo:frame(),arrived:g.state==='rise'}
        },
        // The two races are independent of the ongoing trip. Render a single
        // listening perspective, with the second take's hinge at the tilt.
        testSound(second,count,offset){
          const p=new CrossingPair()
          p.index=second?0:1
          for(let i=1;i<=count;i++){
            s.now=(offset+Math.max(0,i-39))/60
            if(second&&p.tick===114){
              for(const g of p.boats)g.bend(g.next,.88,true)
              s.event('turn',p.gold.dest.landing.x)
            }
            p.step()
            const audible=second?p.gold:p.water
            if(i>=39){
              if(i===39)c.scene.render(audible)
              for(const event of audible.events)s.event(event,audible.boat.x)
              s.update(audible,1,c.scene.camera)
            }
            for(const g of p.boats)g.events.length=0
          }
          verify(p.done&&p.tick===count,'Race time mismatch')
        },
        async audio(){
          const result=await s.ctx.startRendering()
          const channels=[result.getChannelData(0),result.getChannelData(1)]
          const pcm=new Float32Array(result.length*2)
          let peak=0
          for(let j=0;j<result.length;j++){
            pcm[2*j]=channels[0][j];pcm[2*j+1]=channels[1][j]
            peak=Math.max(peak,Math.abs(pcm[2*j]),Math.abs(pcm[2*j+1]))
          }
          const bytes=new Uint8Array(pcm.buffer)
          let raw=''
          for(let j=0;j<bytes.length;j+=16384)raw+=String.fromCharCode(...bytes.subarray(j,j+16384))
          return {cues,peak,raw:btoa(raw)}
        }
      }
    },{rate,duration})
    await page.waitForFunction(()=>!!check.sound.city&&check.info().ready,null,{timeout:18000})
    const log=[],path=output+'/'+shot
    if(shot==='pair'){
      for(const [take,total,name] of [[false,250,'original'],[true,271,'tilt']]){
        if(finishOnly&&!take)continue
        await page.evaluate(x=>direct.test(x),take)
        let result
        for(let i=1;i<=total;i++){
          if(draft&&!compare.has(i))continue
          if(!draft&&i<39)continue
          if(finishOnly&&i<total)continue
          const {photos,...row}=await page.evaluate(i=>direct.pairFrame(i),i)
          for(const [side,index] of [['water',0],['gold',1]])save(path+'/'+name+'-'+side,i,photos[index])
          log.push({name,...row})
          if(i%60===0||row.done)console.log(name,i,row)
          result=row
        }
        assert.equal(result.winner,take?'gold':'water')
        assert.equal(result.tick,total)
        if(take){
          for(let tick=272;tick<=301;tick++){
            const end=await page.evaluate(i=>direct.waterFinish(i),tick)
            save(path+'/tilt-water',tick,end.photo)
            assert.equal(end.arrived,tick===301)
          }
          console.log('Tilted finish order verified. Gold 271, water 301')
        }
      }
    }else{
      await page.evaluate(()=>direct.start())
      let filmFrame=0
      for(const [a,b] of shots){
        if(a===3720){
          if(!draft){
            await page.evaluate(()=>direct.testSound(false,250,720))
            await page.evaluate(()=>direct.testSound(true,271,1020))
          }
          filmFrame=1350
        }
        for(let i=a;i<=b;i++,filmFrame++){
          if(draft&&!visited.has(i)&&i!==b&&i!==a)continue
          const {photo,info}=await page.evaluate(args=>direct.voyage(...args),[i,filmFrame,audioOnly])
          if(i%120===0||i===a||i===b)console.log(shot,i,info.state,info.level,info.roses)
          if(!audioOnly)save(path,i,photo)
          log.push(info)
        }
      }
      assert.equal(filmFrame,duration*fps)
      assert.equal(log.at(-1).roses,12)
      assert.equal(log.at(-1).state,'seine')
      if(draft){
        for(const tick of visited)if(tick>4673){
          const {photo}=await page.evaluate(i=>direct.voyage(i,2009),tick)
          save(path,tick,photo)
        }
      }else{
        const {raw,peak,cues}=await page.evaluate(()=>direct.audio())
        console.log('Audio peak',peak,cues.map(s=>s[0]))
        assert.equal(cues.filter(c=>c[0]==='burst').length,1)
        assert.equal(cues.filter(c=>c[0]==='bell'&&c[1]>12&&c[1]<22).length,2)
        assert(peak>.01&&Number.isFinite(peak))
        fs.writeFileSync(path+'.f32',Buffer.from(raw,'base64'))
        fs.writeFileSync(path+'-mix.json',JSON.stringify({rate,peak,cues},null,2))
      }
    }
    assert.deepEqual(errors,[])
    if(!finishOnly)fs.writeFileSync(path+(draft?'-draft':'')+'.json',JSON.stringify(log,null,2))
  }finally{await browser.close()}
}
