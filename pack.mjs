// Rebuild the offline edition from the static site without a bundler.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('./',import.meta.url)))
const read=(key)=>readFileSync('public/'+key,'utf8')
const media={},imports={}
for(const [dir,mime] of [['art','image/webp'],['audio','audio/wav']]){
 for(const name of readdirSync('public/'+dir)){
   if(name==='paris.webp'||!/\.(webp|wav)$/.test(name))continue
   const path=dir+'/'+name
   media[path]='data:'+mime+';base64,'+readFileSync('public/'+path).toString('base64')
 }
}
function moduleEntry(name,source){
  imports[name]='data:text/javascript;base64,'+Buffer.from(source).toString('base64')
}
moduleEntry('three',read('vendor/three.module.js'))
for(const name of ['basin','seas','survey','passage','wake','seine','physics','director','rose','weather','breakers','city','skipper','yacht','gallery','audio','water','ocean','view','app']){
  const source=read('src/'+name+'.mjs')
   .replaceAll("'../vendor/three.module.js'","'three'")
   .replace(/from '\.\/(\w+)\.mjs'/g,"from 'museum-$1'")
  moduleEntry('museum-'+name,source)
}
let html=read('index.html')
 .replace('<link rel="stylesheet" href="./style.css">','<style>'+read('style.css')+'</style>')
 .replace(/<!-- online -->[\s\S]*?<!-- \/online -->/,'')
 .replace('<script type="module" src="./src/app.mjs"></script>',()=>[
  '<!-- '+read('vendor/THREE-LICENSE.txt')+' -->',
  '<script>window.assets='+JSON.stringify(media)+'</script>',
  '<script type="importmap">'+JSON.stringify({imports})+'</script>',
  '<script type="module">import "museum-app"</script>'
 ].join('\n'))
writeFileSync('The Museum Is Leaking - Voyage.html',html)
console.log('Offline edition, '+(Buffer.byteLength(html)/1048576).toFixed(1)+' MiB')
