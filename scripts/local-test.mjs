import assert from 'node:assert/strict'
import {once} from 'node:events'
import {request} from 'node:http'
import {spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {preset} from '../worker/runtime-core.generated.mjs'
import app from '../worker.js'

test('Local Studio serves the UI, isolates requests and stores a run in memory',async t=>{
 process.env.PORT='0'
 const {server}=await import('../server.mjs')
 t.after(()=>server.close())
 if(!server.listening)await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port
 const fetch=(url,options={})=>new Promise((resolve,reject)=>{
  const req=request(url,{...options,agent:false},res=>{
   const chunks=[]
   res.on('data',data=>chunks.push(data))
   res.on('end',()=>resolve({status:res.statusCode,json:()=>JSON.parse(Buffer.concat(chunks))}))
  })
  req.on('error',reject)
  req.end(options.body)
 })
 assert.equal((await fetch(origin)).status,200)
 assert.equal((await fetch(origin,{method:'HEAD'})).status,200)
 assert.equal((await fetch(origin,{headers:{origin:'https://other.example'}})).status,403)
 assert.equal((await fetch(origin,{method:'POST',body:'x'.repeat(2100000)})).status,413)
 const api=async(route,body)=>{
  const r=await fetch(origin+'/api/runs/'+route,{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)})
  const data=await r.json()
  assert.equal(r.status,200,data.error)
  return data
 }
 const {id,access}=await api('create',{team:preset(4),offline:true,text:'test'})
 assert.ok((await api('state',{id,access})).run)
})
test('Local command listens on loopback',async t=>{
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'0'}})
 t.after(()=>child.kill())
 assert.match(String((await once(child.stdout,'data'))[0]),/127.0.0.1/)
})
test('Compatibility build starts the same Bash script as npm',async t=>{
 const {default:commands}=await import('node:child_process')
 const {syncBuiltinESMExports}=await import('node:module')
 const exec=t.mock.method(commands,'execFileSync',()=>{})
 syncBuiltinESMExports()
 try{
  await import('../build.mjs')
  assert.deepEqual(exec.mock.calls[0].arguments.slice(0,2),['bash',['scripts/build.sh']])
 }finally{
  exec.mock.restore()
  syncBuiltinESMExports()
 }
})
test('Cloud runner matches its pinned digest and only the Pages job deploys the UI',async()=>{
 const workflow=readFileSync('.github/workflows/studio-cloud.yml','utf8')
 const runner=await app.fetch(new Request('https://test.local/studio-runner.mjs'))
 assert.equal(runner.status,200)
 assert.match(await runner.text(), /export function runnerApi/)
 const hash=createHash('sha256').update(readFileSync('scripts/studio-runner.mjs')).digest('hex')
 assert.ok(workflow.includes(hash))
 assert.match(workflow,/github.repository == 'bestCindy\/agent-team-studio' && github.ref == 'refs\/heads\/main'/)
 assert.doesNotMatch(workflow,/pull_request_target|repository\.private/)
 const pages=readFileSync('.github/workflows/pages.yml','utf8')
 assert.match(pages,/path: dist\/pages/)
 assert.match(pages,/needs: verify/)
 assert.doesNotMatch(pages,/contents: write|pull_request_target/)
})
