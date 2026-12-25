import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {runnerApi,main} from './studio-runner.mjs'
import {runtimeApi} from '../worker/runtime.ts'
import {maintenanceContext,initMaintenance,runMaintenance} from '../worker/maintenance.mjs'
import {preset} from '../worker/runtime-core.generated.mjs'

function server(){
 const db=new DatabaseSync(':memory:')
 db.exec(fs.readFileSync('drizzle/0000_team_runs.sql','utf8'))
 const env={DB:{prepare:sql=>({bind:(...args)=>({first:()=>db.prepare(sql).get(...args),run:()=>({meta:db.prepare(sql).run(...args)})})})}}
 const prompts=[]
 let state
 const send=async (reply,status=200)=>{
  const req=new Request('https://test.local/api/runs/'+(state?'step':'create'),{method:'POST',headers:{'content-type':'application/json','x-ds-key':'sk-'+'a'.repeat(20)},
   body:JSON.stringify(state?{id:state.id,revision:state.revision,access:state.access,action:'next'}:{team:preset(4),offline:false,text:'调整交互'})})
  const res=await runtimeApi(req,env,async call=>{
   prompts.push(await call.json())
   return Response.json(status===200?{result:{decision:'pass',output:'需求',evidence:'范围',...reply}}:{error:'暂不可用'},{status})
  })
  const body=await res.json()
  assert.equal(res.status,200,body.error)
  if(!state){
   const report={op:'open',repo:body.run.t.repository.repo,base:'main',head:'a'.repeat(40),files:['index.js']}
   const open=new Request('https://test.local/api/runs/step',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:body.id,access:body.runnerAccess,action:'workspace',report,revision:0})})
   Object.assign(body,await (await runtimeApi(open,env,async()=>assert.fail())).json())
  }
  state={...state,...body}
  return state.run
 }
 return {send,prompts}
}
test('Invalid output is corrected using the actual validation error. No work is dispatched before approval.',async()=>{
 const {send,prompts}=server()
 await send()
 const invalid=await send({})
 assert.equal(invalid.i,0)
 assert.equal(invalid.maint.recovery.attempt,1)
 assert.equal(invalid.error,'')
 const fixed=await send({type:'feature'})
 assert.match(JSON.parse(prompts.at(-1).text).correction,/Bug/)
 assert.equal(fixed.maint.recovery,undefined)
 assert.equal(fixed.history.length,1)
 const pm=await send({questions:['按钮在哪里？']})
 assert.equal(pm.maint.wait,'scope')
 assert.equal(pm.approved,undefined)
})
test('Provider retries stop at two. Authentication is never retried.',async()=>{
 const {send}=server()
 await send()
 assert.equal((await send({},503)).maint.recovery.attempt,1)
 assert.equal((await send({},429)).maint.recovery.attempt,2)
 const failed=await send({},502)
 assert.equal(failed.maint.recovery.attempt,2)
 assert.match(failed.error,/暂不可用/)
 const auth=server()
 await auth.send()
 const blocked=await auth.send({},401)
 assert.ok(blocked.needsModelKey)
 assert.equal(blocked.maint.recovery,undefined)
})
test('Rejected code sends evidence to its owner, then reruns verification and stops before publication',async()=>{
 const r={t:preset(4),offline:true,history:[],valid:[],i:0,rework:0,requests:0}
 initMaintenance(r,'bug')
 for(let n=0;n<22&&!r.maint.fix;n++)await runMaintenance(r,'next',{})
 assert.equal(r.i,8)
 assert.equal(r.maint.fix.source,12)
 const ctx=maintenanceContext(r,{role:r.t.steps[8].role,prompt:''},'')
 assert.match(JSON.parse(ctx.text).failedChecks[0].reason,/finally/)
 assert.match(ctx.role.prompt,/根因/)
 assert.equal(r.maint.unit,null)
 for(let n=0;n<20&&!r.maint.wait;n++)await runMaintenance(r,'next',{})
 assert.equal(r.maint.wait,'pr')
 assert.equal(r.maint.fix,undefined)
 assert.equal(r.history.filter(h=>h.i===11).length,2)
 assert.equal(r.maint.e2e.tree,r.maint.pr.tree)
 assert.ok(!r.maint.approval)
})
test('Runner reconciles acknowledgements without repeating edits or PR operations',async()=>{
 const fixture=items=>{
  const calls=[]
  return {calls,api:runnerApi('run','access',async (url,init)=>{
   calls.push([url.split('/').pop(),JSON.parse(init.body)])
   const v=items.shift()
   if(v==='offline')throw TypeError('network')
   return typeof v==='number'?Response.json({},{status:v}):Response.json(v)
  },async()=>{})}
 }
 const state={run:{},revision:7},saved={run:{},revision:8}
 const report={action:'workspace',revision:7,report:{op:'publish',url:'https://example.org/pr'}}
 const lost=fixture(['offline',saved])
 assert.deepEqual(await lost.api('step',report),saved)
 assert.deepEqual(lost.calls.map(a=>a[0]),['step','state'])
 const retry=fixture([503,{...state,executing:true},state,saved])
 assert.deepEqual(await retry.api('step',report),saved)
 assert.deepEqual(retry.calls.map(a=>a[0]),['step','state','state','step'])
 assert.deepEqual(retry.calls[0],retry.calls[3])
 const auth=fixture([403])
 await assert.rejects(auth.api('state'),/403/)
 assert.equal(auth.calls.length,1)
 const down=fixture([503,503,503,503])
 await assert.rejects(down.api('state'),/3 次/)
})
test('CLI checks the target repository before contacting Studio',async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'studio-no-repo-'))
 const original=process.cwd(),args=process.argv
 try{
  process.chdir(tmp)
  fs.writeFileSync('session.json',JSON.stringify({id:'a'.repeat(36),access:'b'.repeat(64)}))
  process.argv=[...args.slice(0,2),'session.json']
  await assert.rejects(main(),/git/)
 }finally{
  process.argv=args;process.chdir(original);fs.rmSync(tmp,{recursive:true,force:true})
 }
})


const html=fs.readFileSync('studio.html','utf8')
const slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)))
function client(responses){
 const calls=[],timers=[],notices=[]
 const run={key:'demo',id:2,control:new AbortController(),serverId:'run',serverRevision:7,serverAccess:'limited',i:4,t:preset(4),maint:{},history:[]}
 const fake=async(url,options)=>{
  calls.push({path:url.split('/').pop(),...JSON.parse(options.body)})
  const item=responses.shift()
  if(item==='network')throw new TypeError('offline')
  if(item==='truncated')return new Response('{')
  if(item==='timeout'){run.timeout();throw Error('timeout')}
  if(!item)throw Error('unexpected call')
  if(typeof item==='number')return Response.json({error:'bad'},{status:item})
  return Response.json({engine:'langgraph',id:'run',revision:7,run:{maint:{},i:4},...item})
 }
 const delay=(f,ms)=>{
  if(ms===3500){run.poll=f;return}
  if(ms>=20000)run.timeout=f
  else {timers.push(ms);queueMicrotask(f)}
 }
 const src=[
  slice('function pauseRemote(','async function runtimeSecrets('),
  slice('function runConfig(','const rooms=new Map()'),
  slice('function studioStatus(','function studioSummary('),
  slice('function recoveryNotice(','function paint13('),
  slice('async function retry13(','function receipt13(')
 ].join('\n')
 const api=new Function('live','fetch','setTimeout','notices',
  'let studioTimer;const launchGitHub=async r=>r.gitLaunch={detail:"request"},dlg={open:false},library={skills:[],servers:[]},E=x=>String(x).replaceAll("<","&lt;"),phaseAt=r=>r.t.steps[r.i],studioApi=String,saveRunCheckpoint=()=>{},runtimeSecrets=async()=>({}),paint13=()=>{if(live)notices.push(live.recovering)},endRun=(r,s)=>r.status=s\n'+
  'const unit13=()=>"",planHTML=()=>"",reviewTrailHTML=()=>"",studioSummary=()=>"",room13=()=>({runs:[live]})\n'+src+
  'return {checkedRequest,recoveryDelay,advanceRemote,recoveryNotice,thread13,studioStatus,pauseRemote,retry13}')(run,fake,delay,notices)
 const step=action=>api.checkedRequest(run,'step',{action,revision:7},run.control.signal)
 return {...api,run,calls,timers,notices,step}
}
test('Lost step response reconciles the committed revision without rerunning work',async()=>{
 const c=client(['timeout',{executing:true},{revision:8}])
 assert.equal((await c.step('next')).revision,8)
 assert.deepEqual(c.calls.map(a=>a.path),['step','state','state'])
 assert.ok(c.notices.some(s=>s.includes('正在执行')))
 assert.equal(c.run.recovering,undefined)
})
test('Uncommitted steps are retried after checking state, approvals and tool invocations are never replayed',async()=>{
 const c=client(['truncated',{}, {revision:8}])
 await c.step('next')
 assert.deepEqual(c.calls.map(a=>a.path),['step','state','step'])
 assert.deepEqual(c.calls[0],c.calls[2])
 for(const action of ['approve','reject']){
  const a=client(['network',{}])
  await assert.rejects(a.step(action),/未记录/)
  assert.equal(a.calls.length,2)
 }
 const tool=client([503,{}]);tool.run.t.steps[4].toolRefs=['custom']
 await assert.rejects(tool.step('next'),/工具调用/)
 await assert.rejects(client([{}]).step('next'),/尚未更新/)
 const blocked=client([403])
 await assert.rejects(blocked.step('next'),/bad/)
 assert.equal(blocked.calls.length,1)
 const busy=client(Array(33).fill({executing:true}))
 await assert.rejects(busy.step('next'),/停止自动查询/)
})
test('Retries are cancellable, bounded and manual resync does not resubmit actions',async()=>{
 const c=client([503,'timeout',503,503,{revision:8,run:{i:2,maint:{wait:'scope'}}}])
 await c.advanceRemote(c.run)
 assert.deepEqual(c.timers,[1000,3000,8000])
 assert.equal(c.run.syncFailed,true)
 assert.match(c.run.error,/自动重连 3 次/)
 assert.match(c.recoveryNotice(c.run),/同步时/)
 await c.retry13()
 assert.equal(c.run.i,2)
 assert.equal(c.run.syncFailed,undefined)
 assert.ok(c.calls.every(e=>e.path==='state'))
 const signal=c.run.control.signal
 const wait=c.recoveryDelay(5,signal)
 c.pauseRemote(c.run)
 await assert.rejects(wait,/暂停/)
 await assert.rejects(c.step('next'),/已暂停/)
 assert.equal(c.run.status,'已暂停 · 可继续')
})
test('In-progress model repair uses a bounded delay and renders the outcome locally',async()=>{
 const c=client([{run:{i:4,maint:{recovery:{attempt:1}}}},{revision:8,run:{i:2,maint:{wait:'scope'}}}])
 await c.advanceRemote(c.run)
 assert.deepEqual(c.timers,[2000])
 const r=c.run
 r.recovering='核对中'
 assert.match(c.recoveryNotice(r),/核对中/)
 delete r.recovering
 r.maint={recovery:{attempt:1,kind:'format'}}
 assert.match(c.recoveryNotice(r),/自动修正/)
 r.maint={request:{op:'open'},wait:'runner'}
 assert.match(c.studioStatus(r),/连接 GitHub 云端/)
 assert.match(c.recoveryNotice(r),/等待连接 GitHub/)
 r.gitLaunch={since:Date.now(),sent:true,detail:'正在等待云端执行器连接'}
 assert.match(c.recoveryNotice(r),/正在启动 GitHub 云端.*正在等待云端执行器连接/)
 delete r.gitLaunch
 r.maint={fix:{source:11,node:8,reason:'<unit>'}}
 r.i=8
 assert.match(c.recoveryNotice(r),/自动修复/)
 r.i=11
 assert.match(c.recoveryNotice(r),/复验/)
 r.status='返工达上限'
 r.history=[{name:'测试',action:'return',round:2,feedback:'<failed>'}]
 const report=c.thread13(r,0)
 assert.match(report,/最近的返工记录/)
 assert.doesNotMatch(report,/<failed>/)
 r.status='已交付'
 assert.equal(c.recoveryNotice(r),'')
})

test('New task starts once and automatically reconciles the first interrupted step',async()=>{
 const c=client([{access:'token'},'timeout',{revision:8,run:{i:2,maint:{wait:'scope'}}}])
 delete c.run.serverId
 await c.advanceRemote(c.run)
 assert.deepEqual(c.calls.map(x=>x.path),['create','step','state'])
 assert.equal(c.calls[2].access,'token')
 assert.equal(c.run.maint.wait,'scope')
 assert.equal(c.run.busy,false)
})
test('A second rejection after the configured budget leaves a report and no approval',async()=>{
 const r={t:{...preset(4),maxRework:1},offline:true,history:[],valid:[],i:0,rework:0,requests:0}
 initMaintenance(r,'bug')
 for(let n=0;n<22&&!r.maint.fix;n++)await runMaintenance(r,'next',{})
 await runMaintenance(r,'next',{})
 assert.equal(r.i,11)
 r.offline=false
 r.maint.wait='runner'
 r.maint.request={op:'unit'}
 await runMaintenance(r,'workspace',{report:{op:'unit',tree:r.maint.tree,ok:false,total:12,covered:11,detail:'uncovered branch'}})
 assert.equal(r.status,'返工达上限')
 assert.equal(r.rework,1)
 assert.equal(r.maint.approval,null)
 assert.match(client([]).recoveryNotice(r),/uncovered branch/)
})

test('Cloud expiry stops polling and removes the stale local session',async()=>{
 const c=client([{run:{maint:{wait:'runner',request:{op:'open'},cloud:{until:1}}}}])
 c.run.runnerAccess='old'
 await c.advanceRemote(c.run)
 assert.match(c.run.error,/已到时限/)
 assert.equal(c.run.runnerAccess,undefined)
 assert.match(c.studioStatus(c.run),/云端记录/)
 assert.match(c.recoveryNotice(c.run),/GitHub/)
 delete c.run.error
 assert.match(c.recoveryNotice(c.run),/云端执行中/)
})

test('An online workspace open starts the team connector before waiting',async()=>{
 const c=client([{run:{maint:{wait:'runner',request:{op:'open'}}}}])
 c.run.offline=false
 await c.advanceRemote(c.run)
 assert.equal(c.run.gitLaunch.detail,'request')
 c.run.gitLaunch.since=Date.now()-140000
 assert.match(c.recoveryNotice(c.run),/云端执行器尚未连接.*2 分钟.*勿重复启动.*查看 GitHub 记录/)
})

test('Source lookup shows the live read count, deduplicates paths and avoids misleading settings advice',()=>{
 const c=client([]),r=c.run
 r.i=8
 r.maint={reads:3,wait:'runner',request:{op:'read',reads:[{path:'studio.html'},{path:'studio.html'},{path:'<file>'}]}}
 const message=c.recoveryNotice(r)
 assert.match(message,/正在定位源码.*studio\.html、&lt;file.*第 3 轮读取 · 3 个片段/)
 assert.doesNotMatch(message,/<file>/)
 r.maint.wait=''
 r.error='自动补读后仍无法定位源码'
 assert.match(c.recoveryNotice(r),/无需粘贴源码/)
 assert.doesNotMatch(c.recoveryNotice(r),/核对当前节点/)
})

test('Planning and editing problems give stage-specific guidance',()=>{
 const c=client([]),r=c.run
 r.i=7
 r.error='专业分工重复或不支持'
 assert.match(c.recoveryNotice(r),/尚未派工/)
 r.i=8
 r.error='读取次数达到上限'
 assert.doesNotMatch(c.recoveryNotice(r),/核对当前节点/)
 r.error=''
 r.maint={editor:{draftOnly:true}}
 assert.match(c.recoveryNotice(r),/正在生成修改方案/)
})
