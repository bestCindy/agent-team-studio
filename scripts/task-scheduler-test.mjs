import {fixture} from './runtime-fixture.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
const ui=fs.readFileSync('studio.html','utf8').split('<script>')[1].split('</script>')[0]
const {teams,transition,sampleStep,contextFor,requestStep,runTaskNode,runParallelPair,taskReady,taskResult,routeErrors,parallelPairAt}=fixture()
const pass={decision:'pass',output:'产物',evidence:'证据'}
const start=(t,offline=true)=>({interactive:true,taskScheduler:true,t:structuredClone(t),text:t.task||'需求',offline,requests:0,i:0,history:[],valid:[],rework:0,feedback:'',key:'sk-'+'a'.repeat(24),control:new AbortController()})
const ops=teams.find(t=>t.demo===2)
let r=start(ops)
transition(r,sampleStep(r))
assert.equal(r.awaitPlan,true)
assert.equal(r.taskGraph.filter(q=>q.node===1).length,2)
assert.equal(r.taskState['sys-manager'].status,'done')
r.awaitPlan=false;r.approved=true
let concurrent=0,maxConcurrent=0
const invoke=async child=>{
 concurrent++;maxConcurrent=Math.max(maxConcurrent,concurrent)
 await new Promise(resolve=>setTimeout(resolve,8));concurrent--
 return sampleStep(child)
}
while(r.i<r.t.steps.length){
 if(r.t.steps[r.i].kind==='人工')transition(r,{...pass,output:'人工审批'})
 else transition(r,await runTaskNode(r,invoke))
}
assert.equal(maxConcurrent,2)
assert.equal(r.rework,1)
assert.equal(transition(r,sampleStep(r)),'已交付')
assert.equal(r.taskState['counts'].attempts,2)
assert.equal(r.artifacts.filter(a=>a.taskId==='counts').length,2)
assert.equal(r.taskState['sys-final'].status,'done')
assert.equal(r.taskState['rates'].status,'done')
console.log('Full task run, concurrent independent tasks, review rollback, evidence versioning and final acceptance passed')

// Model-generated plan, same-node DAG and validation before history changes.
const a={role:'经理',kind:'执行',job:'计划',out:'计划',gate:'范围明确',prompt:'',skillNames:[],toolRefs:[]}
const b={...a,role:'分析师',job:'执行',out:'分析',gate:'结论有依据'}
const c={...a,role:'编辑',job:'写作',out:'稿件',gate:'完整'}
const human={...a,role:'负责人',kind:'人工',job:'批准',out:'批准记录',gate:'确认版本'}
const t={name:'独立测试团队',input:'需求',goal:'报告',task:'生成报告',maxRework:2,steps:[a,b,c,human]}
const task=(id,nodeId,dependencies=[])=>({id,nodeId,title:id,task:'生成 '+id,input:'材料',deliverable:'结果 '+id,acceptanceCriteria:['可核验'],dependencies})
const plan={...pass,tasks:[task('a1','s2'),task('a2','s2',['a1']),task('b1','s3')]}
r=start(t,false)
assert.throws(()=>transition(r,{...pass,tasks:[task('a1','s2',['a2']),task('a2','s2',['a1']),task('b1','s3')]}),/循环/)
assert.equal(r.history.length,0)
assert.throws(()=>transition(r,{...pass,tasks:[task('a1','s2'),task('b1','s3',['a1'])]}),/同一站点/)
assert.equal(r.history.length,0)
assert.throws(()=>transition(r,{...pass,tasks:[task('a1','s4'),task('b1','s3')]}),/负责人/)
transition(r,plan);r.approved=true;r.awaitPlan=false
assert.deepEqual(taskReady(r.taskGraph,r.taskState,1).map(x=>x.id),['a1'])
let executed=[]
let failOnce=true
const runner=async child=>{
 executed.push(child.activeTask.id)
 const ctx=JSON.parse(contextFor(child).text)
 assert.equal(ctx.task.id,child.activeTask.id)
 if(child.activeTask.id==='a2'){
  assert.equal(ctx.dependencyArtifacts[0].id,'a1')
  if(failOnce){failOnce=false;throw Error('temporary network')}
 }
 child.requests++
 return pass
}
await assert.rejects(()=>runTaskNode(r,runner),/network/)
assert.equal(r.taskState.a1.status,'done')
assert.equal(r.taskState.a2.status,'error')
assert.equal(taskResult(r,'a1').output,'产物')
transition(r,await runTaskNode(r,runner))
assert.deepEqual(executed,['a1','a2','a2'])
transition(r,await runTaskNode(r,runner))
transition(r,pass)
assert.equal(r.i,4)
delete r.taskState.a1.artifact
assert.equal(transition(r,pass),'待人工处理')
assert.match(r.history.at(-1).feedback,/a1/)
console.log('Cycle/invalid assignments rejected, dependencies use actual artifacts, partial retry and final guard passed')

// Explicit no-MCP parallel stations.
const pair=structuredClone(t);pair.steps[1].parallelWithNext=true
assert.deepEqual(routeErrors(pair),[])
assert(parallelPairAt(pair,1))
const invalid=structuredClone(pair);invalid.steps[2].toolRefs=['tool/x'];assert(routeErrors(invalid).some(x=>x.includes('并行组')))
r=start(pair,false);transition(r,plan);r.awaitPlan=false;r.approved=true
const seen=[]
concurrent=0;maxConcurrent=0
const results=await runParallelPair(r,async child=>{
 const input=JSON.parse(contextFor(child).text)
 assert.equal(input.upstream.length,1,'parallel roles see the fixed shared upstream')
 seen.push([child.i,child.activeTask.id])
 concurrent++;maxConcurrent=Math.max(maxConcurrent,concurrent)
 await new Promise(resolve=>setTimeout(resolve,15));concurrent--
 return pass
})
assert.equal(maxConcurrent,2)
assert.equal(results.length,2)
assert.equal(r.i,1,'group must not advance until results join')
assert.deepEqual(seen.map(x=>x[0]),[1,2,1])
transition(r,results[0]);transition(r,results[1]);assert.equal(r.i,3)
transition(r,pass);assert.equal(transition(r,pass),'已交付')
console.log('Two independent stations execute concurrently, join before approval, and preserve common upstream')

// Browser-local checkpoint; no model key or controller.
const checkpoint=ui.slice(ui.indexOf('function checkpointRun('),ui.indexOf('function saveRunCheckpoint('))
const snapshot=new Function(checkpoint+';return checkpointRun')()(r)
assert(!JSON.stringify(snapshot).includes(r.key))
assert(!('key' in snapshot));assert(!('control' in snapshot));assert(snapshot.taskGraph.length)
const recovered={...snapshot,key:r.key,control:new AbortController()}
assert.equal(taskResult(recovered,'a1').output,'产物')
console.log('Checkpoint preserves graph and artifacts but excludes secrets and controllers')

// Backend asks for structured tasks rather than merely assignments.
global.fetch=async(url,options)=>{
 const body=JSON.parse(options.body)
 assert.match(body.messages[0].content,/必须额外返回 tasks 数组/)
 assert.match(body.messages[0].content,/dependencies/)
 return Response.json({choices:[{message:{content:JSON.stringify(plan)}}]})
}
const rst=await worker.fetch(new Request('https://local/api/generate',{method:'POST',headers:{'content-type':'application/json','X-DS-Key':'sk-'+'b'.repeat(24)},body:JSON.stringify({mode:'step',role:{taskPlanning:true,roster:[]},text:'demo'})}))
assert.equal(rst.status,200)
assert.deepEqual((await rst.json()).result.tasks,plan.tasks)
console.log('Structured planning prompt and response passed with mock provider')

for(const t of teams){
 const x=start(t)
 transition(x,sampleStep(x))
 x.awaitPlan=false;x.approved=true
 let turns=0
 while(x.i<x.t.steps.length){
  assert(turns++<30)
  if(x.t.steps[x.i].kind==='人工')transition(x,pass)
  else transition(x,await runTaskNode(x,async child=>sampleStep(child)))
 }
 assert.equal(transition(x,sampleStep(x)),'已交付',t.name)
 assert(x.taskGraph.every(q=>x.taskState[q.id].status==='done'||x.taskState[q.id].status==='skipped'))
 console.log('Task scheduler end-to-end offline fixtures:',t.name)
}
// Reload during a task: resume completed artifacts without duplicating calls.
r=start(t,false)
transition(r,plan);r.approved=true;r.awaitPlan=false
let failed=false
await assert.rejects(()=>runTaskNode(r,async child=>{
 if(child.activeTask.id==='a2'){failed=true;throw Error('offline')}
 return pass
}),/offline/)
assert(failed)
const saved=new Function(checkpoint+';return checkpointRun')()(r)
saved.serverMode=true;saved.serverId='remote-id';saved.serverRevision=3
saved.taskState.a2.status='running'
const restore=ui.slice(ui.indexOf('function restoreRunCheckpoints('),ui.indexOf('async function resumeCheckpoint('))
const recoveredRun=new Function('localStorage','teams','data', 'let runSeq=0;const rooms=new Map(),CHECKPOINT_KEY="test";'+restore+';restoreRunCheckpoints();return rooms.get(0).runs[0]')({getItem:()=>JSON.stringify([{team:0,runs:[saved]}])},[t],null)
assert.equal(recoveredRun.taskState.a2.status,'error')
assert(recoveredRun.restorable)
assert.equal(recoveredRun.key,'')
assert.equal(taskResult(recoveredRun,'a1').output,'产物')
let resumed=[]
const completed=await runTaskNode(recoveredRun,async child=>{resumed.push(child.activeTask.id);return pass})
assert.equal(completed.decision,'pass')
assert.deepEqual(resumed,['a2'])
console.log('Reload and partial-task resume passed')
