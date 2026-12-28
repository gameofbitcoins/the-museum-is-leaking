import {mkdirSync} from 'node:fs'
import {createRequire} from 'node:module'
mkdirSync('review',{recursive:true})
const require=createRequire(import.meta.url)
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
export async function boot(width=1380,height=800,live=false){
 const browser=await chromium.launch({channel:'chrome',headless:process.env.HEADED!=='1',args:[...(process.env.UNPACED==='1'?['--disable-frame-rate-limit','--disable-gpu-vsync']:[]),'--enable-webgl','--ignore-gpu-blocklist','--use-angle=metal','--enable-unsafe-swiftshader']})
 const page=await browser.newPage({viewport:{width,height}})
 const problems=[]
 page.on('console',e=>{if(e.type()==='error')problems.push(e.text().slice(0,800))})
 page.on('pageerror',e=>problems.push(e.message))
 page.on('console',msg=>{if(msg.type()==='error')console.log(msg.type(),msg.text().slice(0,2000))})
 page.on('pageerror',e=>console.error(e))
 await page.goto((process.env.VOYAGE_URL||'http://127.0.0.1:4319/')+(live?'':'?test'))
 await page.waitForFunction(()=>document.getElementById('loading').hidden,undefined,{timeout:process.env.VOYAGE_URL?60000:13000})
 if(problems.length){await browser.close();throw Error(problems.join('\n'))}
 return {page,browser}
}
