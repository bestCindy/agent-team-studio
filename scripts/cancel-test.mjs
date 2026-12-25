import fs from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {runtimeApi} from '../worker/runtime.ts'
import {preset} from '../worker/runtime-core.generated.mjs'

async function setup(demo=4,offline=true){
 const db=new DatabaseSync(':memory:')
 db.exec(fs.readFileSync('drizzle/0000_team_runs.sql','utf8'))
 const DB={prepare:sql=>({bind:(...v)=>({first:()=>db.prepare(sql).get(...v),run:()=>({meta:db.prepare(sql).run(...v)})})})}
 const post=async(route,body,io)=>{
  const req=new Request('https://example.org/api/runs/'+route,{method:'POST',headers:{'content-type':'application/json','x-ds-key':'sk-'+'a'.repeat(20)},body:JSON.stringify(body)})
  const res=await runtimeApi(req,{DB},io)
  return {http:res.status,...await res.json()}
 }
 const {id,access,runnerAccess}=await post('create',{team:preset(demo),offline,text:'测试任务',example:'feature'})
 const step=(action,revision,who=access,io)=>post('step',{id,access:who,action,revision},io)
 const connect=()=>post('step',{id,access:runnerAccess,action:'workspace',revision:0,report:{op:'open',repo:preset(4).repository.repo,base:'main',head:'a'.repeat(40),files:['index.js']}})
 return {step,connect,runnerAccess,state:()=>post('state',{id,access})}
}

test('Cancel during a pending model request invalidates its lease and discards the late reply',async()=>{
 const {step,connect,state,runnerAccess}=await setup(4,false)
 await connect()
 let started,finish
 const waiting=new Promise(ok=>started=ok)
 const model=new Promise(ok=>finish=ok)
 const first=step('next',1,undefined,async()=>{started();return model})
 await waiting
 assert.equal((await state()).executing,true)
 assert.equal((await step('stop',1,runnerAccess)).http,403)
 const stop=await step('stop',1)
 assert.equal(stop.run.status,'已撤销')
 finish(Response.json({result:{decision:'pass',output:'Bug',evidence:'测试',type:'bug'}}))
 assert.equal((await first).http,409)
 const saved=await state()
 assert.equal(saved.executing,false)
 assert.equal(saved.run.history.length,0)
 assert.equal(saved.run.status,'已撤销')
 assert.equal((await step('workspace',2,runnerAccess)).run.status,'已撤销')
 assert.equal((await step('next',2)).revision,2)
 assert.equal((await step('stop',2)).revision,2)
})
test('Runner waiting on Git, human approval and planned tasks can all be cancelled',async()=>{
 const {step}=await setup(4,false)
 const bug=await step('next',0,undefined,async()=>Response.json({result:{decision:'pass',output:'Bug',evidence:'定位',type:'bug'}}))
 assert.equal(bug.run.maint.request.op,'open')
 const stopped=await step('stop',bug.revision)
 assert.equal(stopped.run.maint.request,null)
 assert.equal(stopped.run.maint.wait,'')
 assert.deepEqual(stopped.run.history,bug.run.history)
 const approval=await setup()
 await approval.step('next',0)
 assert.equal((await approval.step('next',1)).run.maint.wait,'scope')
 assert.equal((await approval.step('stop',1)).revision,2)
 assert.equal((await approval.step('stop',2)).run.status,'已撤销')
 assert.equal((await approval.step('approve',3)).revision,3)
 const plan=await setup(1)
 assert.equal((await plan.step('next',0)).run.awaitPlan,true)
 const final=await plan.step('stop',1)
 assert.equal(final.run.awaitPlan,false)
 assert.ok(Object.values(final.run.taskState).some(t=>t.status==='stopped'))
 assert.equal((await plan.step('approve',2)).run.status,'已撤销')
})

const html=fs.readFileSync('studio.html','utf8')
const block=(start,until)=>html.slice(html.indexOf(start),html.indexOf(until,html.indexOf(start)))
function fixture(replies=[],paused=false){
 const run={i:4,serverMode:true,t:preset(4),text:'<demo>',key:'secret',serverId:'task',serverRevision:2,serverAccess:'owner',runnerAccess:'runner',history:[],valid:[],control:new AbortController(),restorable:paused,status:paused?'已暂停 · 可继续':undefined}
 const ctx={run,calls:[],dialog:{close(){this.open=false}},button:{},room:{runs:[run]}}
 const api=new Function('ctx','fetch',String.raw`
 let live=ctx.run.restorable?null:ctx.run,studioTimer
 const dlg=ctx.dialog,room13=()=>ctx.room,modal=(title,html)=>Object.assign(dlg,{title,html,open:true})
 const resizeMessage=()=>{},setRoster=()=>{},phoneLayout={matches:true}
 const $=()=>ctx.button,E=t=>t.replaceAll('<','&lt;'),saveRunCheckpoint=()=>{},paint13=()=>{},studioApi=String
`+[
  block('function endRun(','function saveDelivery('),
  block('function askCancel(','function pauseRemote('),
  block('async function runtimeFetch(','async function runtimeSecrets('),
  block('function runReceipt(','function thread13('),
  block('const taskStates=','let expandedTaskRows=')
 ].join('\n')+';return {endRun,askCancel,cancelTask,runReceipt,taskProgress,current:()=>live}')(ctx,async (path,options)=>{
  ctx.calls.push({path,body:JSON.parse(options.body),headers:options.headers})
  const res=replies.shift()
  if(typeof res==='number')return Response.json({error:'error'},{status:res})
  return Response.json({id:'task',engine:'langgraph',revision:3,run:{status:'已撤销'},...res})
 })
 return {...ctx,...api,swap:room=>ctx.room=room}
}
test('Cancel requires confirmation, clears the conversation and disables resume and repeated actions',async()=>{
 const c=fixture(),r=c.run
 c.askCancel()
 assert.match(c.dialog.html,/确认撤销/)
 assert.doesNotMatch(c.dialog.html,/<demo>/)
 assert.equal(c.calls.length,0)
 c.dialog.close()
 assert.equal(c.current(),r)
 c.askCancel()
 const done=c.button.onclick()
 assert.match(c.runReceipt(r,0),/正在撤销/)
 await c.cancelTask(r)
 await done
 assert.equal(c.current(),null)
 assert.equal(c.calls.length,1)
 assert.equal(c.calls[0].body.action,'stop')
 assert.equal(c.calls[0].headers['X-DS-Key'],undefined)
 assert.equal(r.control.signal.aborted,true)
 assert.equal(r.status,'已撤销')
 assert.equal(r.serverAccess,undefined)
 assert.equal(r.restorable,false)
 assert.doesNotMatch(c.runReceipt(r,0),/继续执行/)
 assert.equal(c.taskProgress(r,r.t.steps[4],4,false).label,'已撤销')
 assert.equal(c.room.runs.length,0)
})
test('Paused task uses the latest revision, reconciles lost acknowledgements and respects delivery',async()=>{
 const c=fixture([{run:{}},503,{}],true)
 assert.match(c.runReceipt(c.run,0),/继续执行.*撤销任务/)
 c.askCancel(0)
 await c.button.onclick()
 assert.deepEqual(c.calls.map(x=>x.body.revision),[2,3,undefined])
 assert.equal(c.run.status,'已撤销')
 const completed=fixture([{run:{status:'已交付'}}])
 await completed.cancelTask(completed.run)
 assert.match(completed.runReceipt(completed.run,0),/查看交付包/)
 const early=fixture()
 delete early.run.serverId
 await early.cancelTask(early.run)
 assert.equal(early.calls.length,0)
 assert.equal(early.run.status,'已撤销')
})
test('Network failures never show a false success and retries never dispatch work',async()=>{
 for(const replies of [[503,503],[{run:{}},{run:{}},{run:{}}]]){
  const c=fixture(replies)
  await c.cancelTask(c.run)
  assert.equal(c.run.status,'撤销待确认')
  assert.match(c.runReceipt(c.run,0),/重试撤销/)
  await c.cancelTask(c.run)
  assert.equal(c.run.status,'已撤销')
  assert.ok(c.calls.every(x=>!x.body.action||x.body.action==='stop'))
 }
 const expired=fixture([404])
 await expired.cancelTask(expired.run)
 assert.match(expired.run.status,/已失效/)
})

test('Completing the current run still frees the chat, and a late confirmation cannot change it',async()=>{
 const c=fixture()
 c.askCancel()
 c.endRun(c.run,'已交付')
 await c.button.onclick()
 assert.equal(c.current(),null)
 assert.equal(c.calls.length,0)
 assert.equal(c.run.status,'已交付')
})

test('Cancelling the latest run resets the composer without carrying prior work into a new request',async()=>{
 const c=fixture()
 const older={id:77,status:'已交付',text:'旧记录'}
 c.room.runs.unshift(older)
 c.room.draft=c.run.text
 await c.cancelTask(c.run)
 assert.deepEqual(c.room.runs,[])
 assert.deepEqual(c.room.previous,[older])
 assert.equal(c.room.draft,'')
 assert.equal(c.button.value,'')
 const late=fixture()
 const pending=late.cancelTask(late.run)
 const next={id:99,text:'新的需求'}
 late.room.runs.push(next)
 late.room.draft='另一条草稿'
 await pending
 assert.deepEqual(late.room.runs,[next])
 assert.equal(late.room.draft,'另一条草稿')
 const other=fixture()
 const newRoom={runs:[next],draft:'不变'}
 const done=other.cancelTask(other.run)
 other.swap(newRoom)
 await done
 assert.deepEqual(other.room.runs,[])
 assert.deepEqual(newRoom.runs,[next])
 assert.equal(newRoom.draft,'不变')
})
test('Reload removes old cancelled tasks and hides previous context until history is requested',()=>{
 const run=(id,status)=>({t:preset(4),id,status,text:'需求 '+id,history:[],valid:[],i:1})
 const storage={value:JSON.stringify([
  {team:0,runs:[run(1,'已撤销')]},
  {team:1,runs:[run(2,'已交付'),run(3,'已撤销')]},
  {team:2,runs:[run(4,'已撤销'),run(5,'已交付')]},
  {team:3,runs:[{...run(6,'撤销待确认'),cancelPending:true}]}
 ]),getItem(){return this.value},setItem(_,v){this.value=v}}
 const src=block('const rooms=new Map()','async function resumeCheckpoint(')+block('function showPreviousRuns(','function fillExample(')
 const reload=()=>new Function('localStorage',
  'let live=null,runSeq=0;const k=1,confirm=()=>false,teams=[1,2,3,4],room13=()=>rooms.get(1),$=()=>({}),paint13=()=>{},runtimeNote=()=>""\n'+src+
  ';restoreRunCheckpoints();return {rooms,showPreviousRuns,saveRunCheckpoint,resetRoom}')(storage)
 const a=reload()
 assert.equal(a.rooms.has(0),false)
 assert.equal(a.rooms.get(1).runs.length,0)
 assert.equal(a.rooms.get(1).previous[0].id,2)
 assert.deepEqual(a.rooms.get(2).runs.map(r=>r.id),[5])
 assert.equal(a.rooms.get(3).runs[0].cancelPending,true)
 a.saveRunCheckpoint()
 assert.doesNotMatch(storage.value,/已撤销/)
 const b=reload()
 b.resetRoom() // Declining the reset must also preserve earlier conversations.
 assert.equal(b.rooms.get(1).runs.length,0)
 b.showPreviousRuns()
 assert.deepEqual(b.rooms.get(1).runs.map(r=>r.id),[2])
 assert.equal(b.rooms.get(1).previous.length,0)
 assert.equal(reload().rooms.get(1).runs[0].id,2)
})
