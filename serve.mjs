import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {brotliCompressSync,constants} from 'node:zlib'
import {fileURLToPath} from 'node:url'
const root = fileURLToPath(new URL('./public/',import.meta.url))
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.wav':'audio/wav','.ogg':'audio/ogg','.webp':'image/webp','.txt':'text/plain'}
const port=Number(process.argv[2]||4319)
const cache=new Map()
http.createServer((request,response)=>{
  try{
    const url=new URL(request.url,'http://localhost')
    const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname))
    if(!file.startsWith(root))throw Error()
    const stat=fs.statSync(file)
    if(!stat.isFile())throw Error()
    const ext=path.extname(file)
    const brotli=['.html','.css','.js','.mjs'].includes(ext)&&/\bbr\b/.test(request.headers['accept-encoding']||'')
    const etag='"'+stat.size+'-'+stat.mtimeMs+'-'+Number(brotli)+'"'
    const headers={'Content-Type':mime[ext]||'application/octet-stream','Cache-Control':'no-cache',ETag:etag,Vary:'Accept-Encoding'}
    if(request.headers['if-none-match']===etag)return response.writeHead(304,headers).end()
    if(brotli){
      if(cache.get(file)?.etag!==etag){
        const bytes=brotliCompressSync(fs.readFileSync(file),{params:{[constants.BROTLI_PARAM_QUALITY]:5}})
        cache.set(file,{etag,bytes})
      }
      const {bytes}=cache.get(file)
      return response.writeHead(200,{...headers,'Content-Encoding':'br','Content-Length':bytes.length}).end(bytes)
    }
    response.writeHead(200,{...headers,'Content-Length':stat.size})
    fs.createReadStream(file).pipe(response)
  }catch{response.writeHead(404).end()}
}).listen(port,'127.0.0.1',()=>console.log('Museum ready at http://127.0.0.1:'+port))
