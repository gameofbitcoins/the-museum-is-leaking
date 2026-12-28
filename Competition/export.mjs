// Render a typography and picture edit of the Chrome captures to MP4.
// Usage from Voyage: node Competition/export.mjs [--proof] [tall|wide]
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const ff=process.env.FFMPEG||'ffmpeg'
const args=process.argv.slice(2)
const proof=args.includes('--proof'),quick=args.includes('--web')
const work='review/competition-edit'
const marks=[0,43,107,179,251,283,330,402,470,533,584,673,720,770,825,889,931,1000,1020,1095,1141,1214,1252,1326,1350,1440,1520,1610,1675,1701,1754,1823,1888,1890,1950,2048,2069]
const sets=args.filter(v=>v==='wide'||v==='tall')
const name=cut=>'Competition/'+(cut==='tall'?'Portrait':'Widescreen')
const output=(cut,web=false)=>name(cut)+(web?'-X.mp4':'-60fps.mp4')
const metadata=['-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-bsf:v','h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1','-movflags','+faststart','-metadata','title=The Museum Is Leaking','-metadata','comment=Captured in WebGL. Second liquid trial is a scripted physics test.']
const common=['-nostdin','-loglevel','error','-y','-hide_banner']
const shots=fs.readFileSync(work+'/pair.json','utf8')
const winners=JSON.parse(shots).filter(f=>f.done)
assert.deepEqual(winners.map(({tick,winner})=>[tick,winner]),[[250,'water'],[271,'gold']])
const browser=quick?null:await chromium.launch({channel:'chrome',headless:true,args:['--force-color-profile=srgb','--disable-background-timer-throttling']})
try{
 for(const cut of sets.length?sets:['tall','wide']){
  const tall=cut==='tall'
  const [width,height]=tall?[1080,1920]:[1920,1080]
  if(!quick){
    const page=await browser.newPage({viewport:{width,height},offline:true})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(new URL('edit.html',import.meta.url).href)
    await page.evaluate(()=>document.fonts.ready)
    let encoder,finished
    if(!proof){
      const mix=JSON.parse(fs.readFileSync(work+'/'+cut+'-mix.json','utf8'))
      assert.equal(mix.cues.filter(a=>a[0]==='bell'&&a[1]>12&&a[1]<22).length,2)
      const input=['-f','image2pipe','-vcodec','mjpeg','-framerate','60','-i','pipe:0','-f','f32le','-ac','2','-ar','48000','-i',work+'/'+cut+'.f32']
      const codec=['-vf','scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,setsar=1,format=yuv420p','-c:v','libx264','-threads','4','-preset','fast','-profile:v','high','-level:v','4.2','-crf','15','-maxrate','44M','-bufsize','44M','-g','120']
      const fx='volume=3.7dB,aresample=192000,alimiter=limit=0.78:attack=5:release=65:level=0:latency=1,aresample=48000,afade=t=in:d=0.035,afade=t=out:st=33.72:d=0.78'
      encoder=spawn(ff,[...common,...input,...codec,'-af',fx,'-c:a','aac','-b:a','224k',...metadata,output(cut)],{stdio:['pipe','inherit','inherit']})
      finished=once(encoder,'close')
    }
    const observations=[]
    const dir=work+'/proof-'+cut
    fs.mkdirSync(dir,{recursive:true})
    const started=Date.now()
    try{
      for(const i of proof?marks:Array.from({length:2070},(_,j)=>j)){
        const state=await page.evaluate(i=>picture(i),i)
        if(i%300===0)console.log(cut,i,((Date.now()-started)/1000).toFixed(1)+' s')
        const jpeg=await page.screenshot({type:'jpeg',quality:98,timeout:10000})
        if(marks.includes(i)){
          fs.writeFileSync(dir+'/'+i+'.jpg',jpeg)
          observations.push(state)
        }
        if(encoder&&!encoder.stdin.write(jpeg))await once(encoder.stdin,'drain')
      }
    }finally{if(encoder)encoder.stdin.end()}
    if(encoder)assert.equal((await finished)[0],0)
    assert.deepEqual(errors,[])
    fs.writeFileSync(dir+'/observations.json',JSON.stringify(observations,null,2))
    await page.close()
    if(proof)continue
  }
  // The web composer accepts at most 40 fps and 1900 vertical pixels.
  // Use every other simulation frame, retaining the native 9:16 aspect.
  const vf='select=not(mod(n\\,2)),setpts=N/30/TB,'+(tall?'scale=1044:1856:flags=lanczos,':'')+'setsar=1,format=yuv420p'
  execFileSync(ff,[...common,'-i',output(cut),'-vf',vf,'-r','30','-c:v','libx264','-preset','medium','-threads','5','-profile:v','high','-level:v','4.1','-crf','16','-g','60','-maxrate','19M','-bufsize','4M','-x264-params','nal-hrd=vbr:force-cfr=1','-c:a','copy',...metadata,output(cut,true)],{stdio:'inherit'})
  console.log('Encoded both versions',cut)
 }
}finally{await browser?.close()}
