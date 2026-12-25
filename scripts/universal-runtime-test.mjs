import fs from 'node:fs'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import worker from '../dist/server/index.js'
import {preset} from '../worker/delivery.mjs'
const sql=new DatabaseSync(':memory:')
sql.exec(fs.readFileSync('drizzle/0000_team_runs.sql','utf8'))
const DB={prepare(query){return {bind(...args){const stmt=sql.prepare(query);return {async run(){return {meta:{changes:Number(stmt.run(...args).changes)}}},async first(){return stmt.get(...args)}}}}}}
const key='sk-'+'q'.repeat(25)
const post=async(path,body,expected=200)=>{
 const res=await worker.fetch(new Request('https://studio.example/api/runs/'+path,{method:'POST',headers:{origin:'https://bestcindy.github.io','content-type':'application/json','x-ds-key':key},body:JSON.stringify(body)}),{DB})
 const result=await res.json()
 assert.equal(res.status,expected,result.error)
 assert(!JSON.stringify(result).includes(key))
 if(result.run){assert.equal(result.engine,'langgraph');assert(!result.run.toolContinuation);assert(!result.run.library)}
 return result
}
let auth,snap
async function begin(team,offline=false,library={}){
 snap=await post('create',{team,text:'请交付报告',context:{request:'继续',result:['上一轮']},offline,library})
 auth={id:snap.id,access:snap.access}
}
const step=async(action='next',extra={})=>{
 snap=await post('step',{...auth,revision:snap.revision,action,...extra})
 assert(!snap.run.error,snap.run.error)
 return snap.run
}
const previousFetch=global.fetch
let calls=0
global.fetch=()=>{calls++;throw Error('preset must not contact providers')}
for(const n of [0,1,2,3]){
 await begin(preset(n),true)
 let gates=0
 for(let turn=0;turn<24&&!snap.run.status;turn++){
  const r=snap.run
  if(r.awaitPlan||r.t.steps[r.i]?.kind==='人工'){
   const loaded=await post('state',auth);assert.deepEqual(loaded.run,r)
   gates++;await step('approve')
  }else await step()
 }
 const r=snap.run
 assert.equal(r.status,'已交付');assert.equal(gates,2);assert.equal(r.rework,1)
 assert(r.taskGraph.every(q=>r.taskState[q.id].status==='done'))
 assert.equal(r.requests,0);assert.equal(calls,0)
 console.log(r.t.name,r.taskGraph.length,'tasks, two approvals and one revision verified')
}
const node=(role,extra={})=>({role,kind:'执行',job:'撰写',out:'报告',gate:'有依据',prompt:'按要求撰写',skillNames:[],toolRefs:[],...extra})
const custom=(...nodes)=>({name:'自定义研究团队',goal:'输出报告',input:'主题',steps:[node('负责人'),...nodes]})
const task=(id,nodeId,dependencies=[])=>({id,nodeId,title:id,task:'撰写 '+id,input:'材料',deliverable:'报告',acceptanceCriteria:['可核实'],dependencies})
const pass={decision:'pass',output:'交付',evidence:'证据'}
let respond,active=0,peak=0
global.fetch=async(input,init)=>{
 const req=new Request(input,init)
 assert.equal(req.url,'https://api.deepseek.com/chat/completions')
 assert.equal(req.headers.get('authorization'),'Bearer '+key)
 const body=await req.json(),msg=JSON.parse(body.messages[1].content)
 assert.deepEqual(msg.previous,{request:'继续',result:['上一轮']})
 calls++;active++;peak=Math.max(peak,active)
 try{
  const out=await respond(msg,body.messages[0].content)
  return Response.json({id:'fixture',object:'chat.completion',model:'deepseek-flash',created:1,choices:[{index:0,finish_reason:'stop',message:{role:'assistant',content:JSON.stringify(out)}}],usage:{prompt_tokens:1,completion_tokens:1,total_tokens:2}})
 }finally{active--}
}
await begin(custom());respond=()=>pass
await step();assert(!snap.run.awaitPlan);assert.equal((await step()).status,'已交付')
const t=custom(node('甲',{parallelWithNext:true,skillNames:['校对']}),node('乙'),node('复核',{kind:'审核',rules:{reject:1,limit:1}}),node('审核人',{kind:'人工'}))
await begin(t,false,{skills:[{name:'校对',body:'仅甲可用的校对规范'},{name:'无关',body:'不应进入本次模型输入'}]})
let reviews=0
respond=async(msg,sys)=>{
 assert(!sys.includes('不应进入本次模型输入'))
 if(!msg.upstream.length)return {...pass,tasks:[task('a','s2'),task('a2','s2',['a']),task('b','s3'),task('review','s4')]}
 if(msg.finalRequirements)return pass
 const id=msg.task.id
 if(id==='review')return ++reviews===1?{...pass,decision:'reject',feedback:'补齐来源'}:pass
 assert.equal(sys.includes('仅甲可用的校对规范'),id.startsWith('a'))
 if(id==='a2')assert.equal(msg.dependencyArtifacts[0].id,'a')
 await new Promise(resolve=>setTimeout(resolve,8))
 return {...pass,output:id}
}
await step();await step('approve');assert.equal((await step()).i,3);assert.equal(peak,2)
assert.equal((await step()).i,1);await step();await step();await step('approve')
assert.equal((await step()).status,'已交付')
assert.equal(snap.run.taskState.a.attempts,2);assert.equal(reviews,2)
console.log('Custom manager, skills, cross-node concurrency, DAG, review rollback and human gate verified')
const invalid=structuredClone(t);invalid.steps[0].rules={pass:'final'}
await post('create',{offline:false,team:invalid,text:'test'},400)
const changed=preset(2);changed.steps[2].rules={reject:0}
await post('create',{offline:true,team:changed},400)
const server={name:'Research',transport:'Streamable HTTP',endpoint:'https://mcp.example.com/read',consent:true,catalog:[{name:'lookup',annotations:{readOnlyHint:true},inputSchema:{type:'object'}}]}
const bridged=custom(node('调研',{toolRefs:['Research/lookup']}))
await begin(bridged,false,{servers:[server]})
const before=calls
respond=msg=>{
 if(!msg.upstream.length)return {...pass,tasks:[task('lookup','s2')]}
 if(msg.finalRequirements)return pass
 if(msg.observations.length<2)return {call:{id:'Research/lookup',arguments:{n:msg.observations.length}}}
 assert.deepEqual(msg.observations.map(o=>o.source),['browser-reported','browser-reported'])
 assert.deepEqual(msg.observations.map(o=>o.result),['result 0','result 1'])
 return pass
}
await step();await step('approve');await step()
for(const i of [0,1]){
 const pending=snap.run.pendingTool
 assert.equal(pending.name,'lookup');assert.equal(pending.args.n,i)
 const rev=snap.revision
 assert.equal((await post('state',auth)).run.pendingTool.callId,pending.callId)
 await step();assert.equal(snap.revision,rev)
 await post('step',{...auth,revision:rev,action:'tool-result',toolResult:{callId:'wrong',text:'x'}},409)
 const toolResult={callId:pending.callId,text:'result '+i}
 await step('tool-result',{toolResult})
 assert.equal((await post('step',{...auth,revision:rev,action:'tool-result',toolResult})).revision,snap.revision)
}
assert.equal(snap.run.mcpCount,2);assert.equal(snap.run.taskState.lookup.attempts,1)
assert.match(snap.run.valid[1].evidence,/客户端报告/)
assert.equal((await step()).status,'已交付')
assert.equal(calls-before,5);assert.equal(snap.run.requests,5)
assert(!sql.prepare('SELECT snapshot FROM team_runs WHERE id=?').get(auth.id).snapshot.includes(key))
console.log('Two third-party MCP suspensions, exact call matching, no duplicate model calls, stale requests and scoped discovery verified')
global.fetch=previousFetch
