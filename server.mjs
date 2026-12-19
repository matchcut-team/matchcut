import {handlePractice} from './practice.mjs'
import {createServer} from 'node:http'
import {readFile,stat} from 'node:fs/promises'
import {extname} from 'node:path'
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.jpg':'image/jpeg','.mp4':'video/mp4','.json':'application/json','.txt':'text/plain','.svg':'image/svg+xml'}
const port=Number(process.env.PORT||48619)
createServer(async(req,res)=>{
 try{
 if(req.url.startsWith('/api/')) {if(await handlePractice(req,res))return; throw Error()}
 const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html'
 if(!/^[a-zA-Z0-9_.-]+$/.test(name)||!types[extname(name)]||!['GET','HEAD'].includes(req.method))throw Error()
 const b=await readFile(new URL('site/'+name,import.meta.url)), h={'Content-Type':types[extname(name)],'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff','Cache-Control':'no-cache','Referrer-Policy':'no-referrer'}
 let start=0,end=b.length-1,status=200
 const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'')
 if(m){start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]));if(start>end)return res.writeHead(416,{'Content-Range':'bytes */'+b.length}).end();h['Content-Range']='bytes '+start+'-'+end+'/'+b.length;status=206}
 res.writeHead(status,{...h,'Content-Length':end-start+1});res.end(req.method==='HEAD'?null:b.subarray(start,end+1))
 }catch{res.writeHead(404).end()}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port))
