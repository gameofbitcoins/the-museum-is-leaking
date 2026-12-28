// Typography and sound mix for the after-hours landscape edit.
// No scaling, retiming, interpolated frames or added scenery.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const ff=process.env.FFMPEG||'ffmpeg', work='review/paris-trailer'
const master='Competition/After-Hours-60fps.mp4',post='Competition/After-Hours-X.mp4'
const proof=process.argv.includes('--proof')
const source=JSON.parse(readFileSync(work+(proof?'/proof.json':'/frames.json')))
const seconds=source.total/60
assert.equal(seconds,41.5)
const time=t=>{
 const cs=Math.round(t*100)
 return '0:00:'+String(Math.floor(cs/100)).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0')
}
const ass=String.raw
const lines=[ass`[Script Info]
Title: After Hours
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Main,Georgia,117,&H00EDF9FF,&H00EDF9FF,&H50060503,&H70080501,0,0,0,0,100,100,-3,0,1,0,0,1,0,0,0,1
Style: Link,Avenir Next,47,&H00EDF9FF,&H00EDF9FF,&H50060503,&H70080501,-1,0,0,0,100,100,1,0,1,0,0,1,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`]
const glow=ass`{\i1\c&H9BDCFF&}`
function type(a,b,x,y,size,text,style='Main',fade=185,release=160){
 const tag=ass`\move(${x},${y+10},${x},${y},0,370)\fad(${fade},${release})\fs${size}`
 const common=[time(a),time(b),style,'',0,0,0,''].join(',')
 // Typeset the same words on both layers to keep their soft shadows in register.
 lines.push('Dialogue: 0,'+common+',{'+tag+ass`\3a&H50&\3c&H0A0604&\bord18\blur22}`+text)
 lines.push('Dialogue: 1,'+common+',{'+tag+ass`\bord1.25\blur0.6\shad3}`+text)
}
type(0,3.45,102,870,114,'Who left the', 'Main',0)
type(0,3.45,101,977,118,glow+'ocean on?','Main',0)
type(3.5,4.72,95,984,95,'Meet '+glow+'Marin.','Main',100,110)
type(6.72,10.75,102,870,102,'Tilt the frame.')
type(9.05,10.75,102,968,106,glow+'Ride the falls.')
type(12.35,16.18,96,169,85,'Sail through '+glow+'four paintings.')
type(23.15,27.46,102,196,105,'Explore Paris')
type(23.63,27.46,100,301,110,glow+'after dark.')
type(28.32,32.51,102,963,100,'One last '+glow+'frame.')
type(38.05,41.5,96,768,106,'The Museum','Main',240,0)
type(38.05,41.5,95,878,120,glow+'Is Leaking','Main',240,0)
type(38.46,41.5,99,952,45,'the-museum-is-leaking.pages.dev','Link',200,0)
writeFileSync(work+'/titles.ass',lines.join('\n')+'\n')
const vf='scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,setsar=1,format=yuv420p,ass='+work+'/titles.ass'
const run=(...args)=>execFileSync(ff,['-hide_banner','-loglevel','error','-nostdin','-y',...args],{stdio:'inherit'})
if(proof){
  const out=work+'/titles'
  mkdirSync(out,{recursive:true})
  for(const n of [0,46,101,149,239,450,583,630,699,790,900,1050,1140,1308,1455,1605,1755,1893,1986,2170,2290,2343,2410,2460]){
    const name=String(n).padStart(4,'0')+'.jpg'
    const path=work+'/frames/'+name
    const file=existsSync(path)?path:work+'/proof/'+name
    run('-i',file,'-vf','setpts=PTS+'+n+'/60/TB,'+vf+',scale=864:486:out_range=pc:in_color_matrix=bt709:out_color_matrix=bt601','-frames:v','1','-q:v','2',out+'/'+name)
  }
  process.exit(0)
}
const base=['-c:v','libx264','-threads','5','-profile:v','high','-pix_fmt','yuv420p','-colorspace','bt709','-color_range','tv','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart','-metadata','title=The Museum Is Leaking — After Hours','-metadata','comment=Gallery, voyage and the Paris windows captured in the browser game.']
base.push('-bsf:v','h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1')
const sound=JSON.parse(readFileSync(work+'/mix.json'))
assert.equal(source.log.length,2490)
assert(source.log.every((v,i)=>v.frame===i))
assert.equal(statSync(work+'/sound.f32').size,seconds*48000*8)
assert.equal(sound.cues.filter(([k])=>k==='burst').length,1)
if(!process.argv.includes('--web')){
 const fx='volume=4.8dB,aresample=192000,alimiter=limit=0.79:attack=5:release=65:level=0:latency=1,aresample=48000,afade=t=in:d=0.045,afade=t=out:st=40.62:d=0.88'
 run('-framerate','60','-i',work+'/frames/%04d.jpg','-f','f32le','-ar','48000','-ac','2','-i',work+'/sound.f32','-vf',vf,...base,'-preset','fast','-level:v','4.2','-crf','15','-maxrate','48M','-bufsize','48M','-g','120','-af',fx,'-c:a','aac','-b:a','224k',master)
 console.log(master,statSync(master).size)
}
run('-i',master,'-vf','select=not(mod(n\\,2)),setpts=N/30/TB','-r','30',...base,'-preset','medium','-crf','16','-level:v','4.1','-g','60','-maxrate','19M','-bufsize','4M','-x264-params','nal-hrd=vbr:force-cfr=1','-c:a','copy',post)
console.log(post,statSync(post).size)
