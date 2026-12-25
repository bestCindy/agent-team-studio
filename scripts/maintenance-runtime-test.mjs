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

import {execFileSync} from 'node:child_process'
import path from 'node:path'
import os from 'node:os'
import {copyProject,editBatch,changedCoverage,verifySubmit,editsAt} from './studio-runner.mjs'
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim()
const team=preset(4)
assert.equal(team.workflow,'studio-pr-v1')
const key='sk-'+'t'.repeat(24)
async function start(offline,example='bug'){
 let state=await remote('create',{team,offline,example,text:'修复求和逻辑'})
 assert.equal(state.status,200,JSON.stringify(state.data))
 let {data:s}=state
 const {id,access,runnerAccess}=s
 const call=(action,data={},credentials=access,revision=s.revision)=>remote('step',{id,access:credentials,revision,action,...data},key)
 const step=async(action='next',data={})=>{
  let res=await call(action,data,action==='workspace'?runnerAccess:access)
  assert.equal(res.status,200,JSON.stringify(res.data))
  s=res.data
  assert.ok(!s.run.error,s.run.error+' at '+s.run.i)
  return s.run
 }
 return {step,call,runnerAccess,get r(){return s.run},get rev(){return s.revision}}
}
// A valid user session must answer every product question before dispatch.
{
 const s=await start(true,'feature')
 await s.step()
 await s.step()
 const waiting=s.rev
 const invalid=await s.call('approve',{answers:['输入框下方','']})
 assert.match(invalid.data.run.error,/第 2 题/)
 assert.equal(invalid.data.run.maint.wait,'scope')
 assert.equal(invalid.data.run.plan,undefined)
 const latest=invalid.data.revision
 const old=await s.call('approve',{answers:['旧','旧']},undefined,waiting)
 assert.equal(old.data.revision,latest)
 assert.equal(old.data.run.maint.wait,'scope')
 const ok=await s.call('approve',{answers:['输入框下方','允许编辑']},undefined,latest)
 assert.equal(ok.data.run.i,4)
 assert.equal(ok.data.run.maint.scopeAnswers[1].answer,'允许编辑')
}
for(const example of ['bug','feature','high']){
 const s=await start(true,example),{step}=s
 let scope=0,dispatch=0,revised=false
 for(let n=0;n<45&&!s.r.status;n++){
  const m=s.r.maint
  if(m.wait){
   const old=s.rev
   await step()
   assert.equal(old,s.rev)
  }
  if(m.wait==='scope'){
   assert(!s.r.plan)
   if(!scope++)await step('reject',{feedback:'保留输入'})
   else await step('approve')
  }else if(m.wait==='dispatch'){
   dispatch++
   assert.equal(s.r.valid[6].decision,'pass')
   assert(!s.r.approved)
   await step('approve')
  }else if(m.wait==='pr'){
   if(!revised){
    const next=await step('reject',{feedback:'增加错误恢复断言',owner:'frontend'})
    revised=true;assert.equal(next.i,8)
    assert(!next.maint.pr&&!next.maint.unit&&!next.valid[12])
    if(example==='high')assert(next.valid[9])
   }else await step('approve',{tree:m.tree,round:m.round})
  }else await step()
 }
 assert.equal(s.r.status,'演示完成 · 未提交')
 assert.equal(dispatch,example==='high'?1:0)
 assert.equal(scope,example==='bug'?0:2)
 assert.equal(s.r.history.filter(h=>h.i===9).length,example==='high'?1:0)
 assert.equal(s.r.history.filter(h=>h.i===11).length,3)
 assert.equal(s.r.history.filter(h=>h.i===12).length,3)
 assert.equal(s.r.history.filter(h=>h.i===13).length,2)
 assert.equal(s.r.history.filter(h=>h.i===6).length,example==='high'?1:0)
 console.log('Maintenance path passed:',example)
}
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'studio-maint-test-'))
const provider=global.fetch
try{
 const dir=path.join(temp,'work')
 const original='export const sum = (a,b) => a-b\nexport function legacy() { return 42 }\n'
 fs.writeFileSync(path.join(temp,'sum.mjs'),original)
 fs.writeFileSync(path.join(temp,'sum-test.mjs'),"import assert from 'node:assert/strict'\nimport {sum} from './sum.mjs'\nassert.equal(sum(2,3),5)\n")
 git(temp,'init','-q','-b','main');git(temp,'add','.')
 git(temp,'-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','fixture')
 const head=copyProject(temp,dir),repo=preset(4).repository.repo,base='main'
 const command=(...args)=>execFileSync(process.execPath,args,{cwd:dir,encoding:'utf8',stdio:'pipe',env:{...process.env,NODE_TEST_CONTEXT:undefined,NODE_V8_COVERAGE:undefined}})
 assert.throws(()=>command('sum-test.mjs'))
 assert.throws(()=>editsAt(dir,[{path:'../sum.mjs',before:'a-b',after:'a+b'}]))
 assert.throws(()=>editsAt(dir,[{path:'sum.mjs',before:'a',after:'b'}]))
 let reply
 global.fetch=async()=>Response.json({choices:[{message:{content:JSON.stringify(reply)}}]})
 const s=await start(false)
 const step=async(data={})=>{reply={decision:'pass',evidence:'checked',output:'ok',risk:'low',...data};return s.step()}
 const report=(op,data)=>s.step('workspace',{report:{op,...data}})
 assert.equal(s.r.maint.request.op,'open')
 assert.equal((await s.call('approve',{},s.runnerAccess)).status,403)
 assert.equal((await s.call('workspace')).status,403)
 await report('open',{head,base,repo,files:['sum.mjs','sum-test.mjs']})
 await step({type:'bug'})
 await step({read:[{path:'sum.mjs',line:1}]})
 assert.equal(s.r.maint.request.op,'read')
 await report('read',{source:[{path:'sum.mjs',text:original}]})
 await step();await step();await step()
 assert.equal(s.r.i,7)
 await step({tasks:[{owner:'backend',task:'修复求和',dependencies:[]}]})
 assert.equal(s.r.i,9)
 // A faulty first attempt must go back to the responsible engineer.
 await step({edits:[{path:'sum.mjs',before:'a-b',after:'a*b'}]})
 const first=editBatch(dir,s.r.maint.request)
 await report('edit',first)
 assert.equal(s.r.maint.request.op,'unit')
 let failure
 try{command('sum-test.mjs')}catch(e){failure=e.stderr}
 assert.match(failure,/6 !== 5/)
 await report('unit',{tree:first.tree,ok:false,total:1,covered:1,detail:failure})
 assert.equal(s.r.i,9)
 assert.equal(s.r.maint.fix.owner,'backend')
 assert.match(s.r.maint.fix.reason,/6 !== 5/)
 assert.equal(s.r.maint.unit,null)
 assert.equal(s.r.maint.pr,null)
 await step({edits:[{path:'sum.mjs',before:'a*b',after:'a+b'}]})
 assert.equal(s.r.maint.request.tree,first.tree)
 const v=editBatch(dir,s.r.maint.request)
 assert.match(v.diff,/\+export const sum.*a\+b/)
 assert.equal(fs.readFileSync(path.join(temp,'sum.mjs'),'utf8'),original)
 await report('edit',v)
 const cov=command('--test','--experimental-test-coverage','--test-reporter=lcov','sum-test.mjs')
 const diff=git(dir,'diff','--cached','-U0','HEAD')
 const verified=changedCoverage(diff,cov)
 assert.equal(verified.ok,true,JSON.stringify(verified))
 assert.equal(verified.total,1)
 assert.equal(changedCoverage(diff,'SF:sum.mjs\nDA:1,0\nDA:2,1').ok,false)
 assert.equal(changedCoverage(diff,'').ok,false)
 await report('unit',{...verified,tree:v.tree,detail:'node coverage'})
 await step()
 assert.equal(s.r.maint.request.op,'e2e')
 command('sum-test.mjs')
 await report('e2e',{ok:true,tree:v.tree,detail:'sum(2,3) → 5'})
 await step();await step({title:'修复求和'});await step()
 assert.equal(s.r.maint.wait,'pr')
 const old=s.rev
 const bad=await s.call('approve',{tree:first.tree,round:1})
 assert.match(bad.data.run.error,/版本已变化/)
 assert(!bad.data.run.maint.approval)
 const approved=await s.call('approve',{tree:v.tree,round:2},undefined,old+1)
 assert.equal(approved.data.run.maint.request.op,'publish')
 const dup=await s.call('approve',{tree:v.tree,round:2},undefined,old+1)
 assert.equal(dup.data.revision,approved.data.revision)
 verifySubmit(dup.data.run.maint.request,{tree:v.tree,round:2,head,repo,base})
 assert.throws(()=>verifySubmit(dup.data.run.maint.request,{tree:'unexpected',round:2,head,repo,base}))
 assert.equal(git(dir,'rev-parse','HEAD'),head)
 assert.equal(dup.data.run.status,undefined)
 console.log('Actual isolated Git edits, failing then passing test, LCOV, review gates, approval version and no remote writes verified')
}finally{
 global.fetch=provider
 fs.rmSync(temp,{recursive:true,force:true})
}

