import assert from 'node:assert/strict'
import {initMaintenance,runMaintenance} from '../worker/maintenance.mjs'
import {preset} from '../worker/runtime-core.generated.mjs'
import {changedCoverage} from './studio-runner.mjs'
const r={t:preset(4),offline:false,history:[],valid:[],i:0,requests:0,rework:0}
initMaintenance(r)
const run=(action,data,x)=>runMaintenance(r,action,data,async()=>({decision:'pass',output:'完成',evidence:'核对',...x}))
const next=x=>run('next',{},x)
const send=report=>run('workspace',{report})
const head='a'.repeat(40)
await assert.rejects(next({type:'bug'}),/等待/)
await send({op:'open',repo:r.t.repository.repo,base:'main',head,files:['index.js']})
await next({type:'bug'})
await next()
await next({risk:'high'});await next({risk:'medium'})
assert.equal(r.i,6)
await next({decision:'reject',feedback:'补回退'})
assert.equal(r.i,4)
await next({risk:'low'});await next({risk:'low'})
assert.equal(r.i,6)
await next()
await assert.rejects(next({tasks:[{owner:'backend',task:'A',dependencies:['frontend']},{owner:'frontend',task:'B',dependencies:['backend']}]}))
await next({tasks:[{owner:'frontend',task:'A',dependencies:['ai']},{owner:'ai',task:'B',dependencies:[]}]})
assert.equal(r.maint.wait,'dispatch')
await assert.rejects(next())
await run('approve',{})
const edit=async (i,n)=>{
 assert.equal(r.i,i)
 const tree=String(n).repeat(40)
 await next({edits:[{path:'index.js',before:'a',after:'b'}]})
 await send({op:'edit',tree,diff:'diff '+n})
 return tree
}
await edit(10,1)
const v2=await edit(8,2)
await send({op:'unit',tree:v2,ok:true,total:101,covered:100,owner:'ai'})
assert.equal(r.i,10)
assert.equal(r.taskState.frontend.status,'done')
const v3=await edit(10,3)
await assert.rejects(send({op:'unit',tree:v2,ok:true,total:1,covered:1}))
await send({op:'unit',tree:v3,ok:true,total:1,covered:1})
await next()
await send({op:'e2e',tree:v3,ok:false,detail:'重试失败',owner:'frontend'})
assert.equal(r.i,8)
assert(!r.valid[12]&&!r.maint.unit&&!r.maint.e2e)
const diff='diff --git a/src/api.js b/src/api.js\n--- a/src/api.js\n+++ b/src/api.js\n@@ -6,2 +6,2 @@\n-old\n-removed\n+new\n+second\n'
assert.deepEqual(changedCoverage(diff,'SF:src/api.js\nDA:3,0\nDA:6,2\nDA:7,0\n'),{ok:false,total:2,covered:1,missed:['src/api.js:7'],missing:[]})
assert(changedCoverage(diff,'SF:src/api.js\nDA:3,0\nDA:6,1\nDA:7,1\n').ok)
console.log('Risk escalation, architecture rejection, dependency order, failed unit and E2E gates, current-version checks passed')

