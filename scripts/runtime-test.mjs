import assert from 'node:assert/strict'
import fs from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import worker from '../dist/server/index.js'
import { preset } from '../worker/runtime-core.generated.mjs'
const sql=new DatabaseSync(':memory:')
sql.exec(fs.readFileSync('drizzle/0000_team_runs.sql','utf8'))
const DB={prepare(query){return {bind(...args){const stmt=sql.prepare(query);return {async run(){const r=stmt.run(...args);return {meta:{changes:Number(r.changes)}}},async first(){return stmt.get(...args)}}}}}}
const remote=async(path,body,key,origin='https://bestcindy.github.io')=>{
 const res=await worker.fetch(new Request('https://test.local/api/runs/'+path,{method:'POST',headers:{origin,'content-type':'application/json',...(key?{'x-ds-key':key}:{})},body:JSON.stringify(body)}),{DB})
 const data=await res.json();return {status:res.status,data}
}
const create=await remote('create',{team:preset(1),offline:true})
assert.equal(create.status,200,JSON.stringify(create.data))
assert.match(create.data.run.text,/scripts\/task-scheduler-test\.mjs/)
let run=create.data
const access=run.access,id=run.id,step=async(action='next',rev=run.revision)=>{
 const resp=await remote('step',{id,access,revision:rev,action})
 assert.equal(resp.status,200,JSON.stringify(resp.data))
 run=resp.data
 assert(!run.run.error,run.run.error)
 return run.run
}
assert.equal(run.engine,'langgraph')
const bad=await remote('state',{id,access:'0'.repeat(64)})
assert.equal(bad.status,404)
assert.equal((await remote('create',{team:preset(1),offline:true},null,'https://attacker.example')).status,403)
await step()
assert(run.run.awaitPlan,'Manager did not pause before dispatch')
assert.equal(run.run.history.length,1)
const approvalVersion=run.revision
await step() // next without approval is inert
assert.equal(run.revision,approvalVersion)
await step('approve')
assert(run.run.approved)
assert.equal(run.run.history.length,1)
await step('approve',approvalVersion) // stale replay is inert
assert.equal(run.run.history.length,1)
for(let n=0;n<20&&!run.run.status;n++){
 if(run.run.t.steps[run.run.i]?.kind==='人工'){
  const before=run.revision
  await step()
  assert.equal(run.revision,before)
  // New HTTP request reads the persisted snapshot, not the previous graph instance.
  const loaded=await remote('state',{id,access})
  assert.deepEqual(loaded.data.run,run.run)
  await step('approve')
 }else await step()
}
assert.equal(run.run.status,'已交付',JSON.stringify(run.run.history))
assert.equal(run.run.rework,1)
assert.equal(run.run.history.filter(x=>x.name==='代码评审员'&&x.decision==='reject').length,1)
assert.equal(run.run.history.filter(x=>x.name==='代码评审员'&&x.decision==='pass').length,1)
assert.equal(run.run.taskGraph.length,8)
assert(run.run.taskGraph.every(q=>run.run.taskState[q.id].status==='done'))
assert.equal(run.run.artifacts.filter(x=>x.taskId==='work-1').length,2)
assert.equal(run.run.taskState['sys-final'].status,'done')
const saved=sql.prepare('SELECT * FROM team_runs WHERE id=?').get(id)
assert(!saved.snapshot.includes(access))
assert.equal(saved.token_hash.length,64)
console.log('Actual LangGraph Worker: 8 tasks, Reject → developer revised → reviewer Approved, distinct planning and delivery gates, persisted reload, stale approval rejected, access isolation passed')
const liveTeam=preset(1)
const modelKey='sk-'+'k'.repeat(24)
let requests=0
const oldFetch=globalThis.fetch
globalThis.fetch=async(input,init)=>{
 requests++
 const request=new Request(input,init)
 assert.equal(request.url,'https://api.deepseek.com/chat/completions')
 assert.equal(request.headers.get('authorization'),'Bearer '+modelKey)
 const body=await request.json()
 assert.equal(body.model,'deepseek-flash')
 assert.equal(body.response_format.type,'json_object')
 const entered=JSON.parse(body.messages.at(-1).content)
 assert.equal(entered.brief,'检查调度逻辑')
 const output={decision:'pass',output:'规划任务',evidence:'需求范围',risk:'high',size:'large',tasks:[1,2,3,5].map(i=>({id:'task-'+i,nodeId:'s'+(i+1),title:'任务 '+i,task:'执行任务',input:'上游',deliverable:'草案',acceptanceCriteria:['核对'],dependencies:[]}))}
 return Response.json({id:'mock-completion',object:'chat.completion',created:1,model:'deepseek-flash',choices:[{index:0,finish_reason:'stop',message:{role:'assistant',content:JSON.stringify(output)}}],usage:{prompt_tokens:1,completion_tokens:1,total_tokens:2}})
}
try{
 const c=await remote('create',{team:liveTeam,offline:false,text:'检查调度逻辑',library:{skills:[],servers:[]}})
 assert.equal(c.status,200,JSON.stringify(c.data))
 const {id,access,revision}=c.data
 const ran=await remote('step',{id,access,revision,action:'next'},modelKey)
 assert.equal(ran.status,200,JSON.stringify(ran.data))
 assert.equal(ran.data.run.error,'',JSON.stringify(ran.data.run))
 assert(ran.data.run.awaitPlan)
 assert.equal(ran.data.run.requests,1)
 assert.equal(requests,1)
 assert(!sql.prepare('SELECT snapshot FROM team_runs WHERE id=?').get(id).snapshot.includes(modelKey))
 console.log('Live model adapter: real ChatOpenAI invocation through mocked provider, request schema, model usage count and credential exclusion passed')
}finally{globalThis.fetch=oldFetch}
