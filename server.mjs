// Local-only development server. The database lives for the lifetime of the process.
import {createServer} from 'node:http'
import {Readable} from 'node:stream'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import app from './dist/server/index.js'

function localServer(){
 const db=new DatabaseSync(':memory:')
 db.exec(readFileSync(new URL('./drizzle/0000_team_runs.sql',import.meta.url),'utf8'))
 const DB={prepare(sql){
  return {bind(...args){
   const statement=db.prepare(sql)
   return {first:()=>statement.get(...args),run:()=>({meta:statement.run(...args)})}
  }}
 }}
 const server=createServer(async(req,res)=>{
  const origin='http://127.0.0.1:'+server.address().port
  if(req.headers.host!==new URL(origin).host||req.headers.origin&&req.headers.origin!==origin||!req.url.startsWith('/')||req.url.startsWith('//'))return res.writeHead(403).end()
  const options={method:req.method==='HEAD'?'GET':req.method,headers:req.headers}
  if(!['HEAD','GET'].includes(req.method)){
   let size=0
   const chunks=[]
   for await(const chunk of req.iterator({destroyOnReturn:false})){
    size+=chunk.length
    if(size>2000000){req.resume();return res.writeHead(413).end()}
    chunks.push(chunk)
   }
   options.body=Buffer.concat(chunks)
  }
  const reply=await app.fetch(new Request(origin+req.url,options),{DB})
  res.writeHead(reply.status,Object.fromEntries(reply.headers))
  if(reply.body&&req.method!=='HEAD')Readable.fromWeb(reply.body).pipe(res)
  else res.end()
 })
 server.on('close',()=>db.close())
 return server
}
export const server=localServer().listen(Number(process.env.PORT||4173),'127.0.0.1',()=>{
 console.log('Studio running at http://127.0.0.1:'+server.address().port)
})
