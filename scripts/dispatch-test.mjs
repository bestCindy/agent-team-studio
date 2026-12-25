import test from 'node:test'
import assert from 'node:assert/strict'
import {assignments,ownerId} from '../worker/dispatch.mjs'
import {runMaintenance,maintenanceContext,maintenanceFailure} from '../worker/maintenance.mjs'
import {preset} from '../worker/runtime-core.generated.mjs'

const fixture=risk=>({i:7,requests:0,t:preset(4),valid:[,,,,{output:'技术方案',evidence:'项目文件'}],skipped:[],history:[],
 maint:{round:1,risk,files:[],reads:0,tasks:[]}})
const plan=(r,tasks)=>runMaintenance(r,'next',{},async()=>({decision:'pass',output:'开发计划',evidence:'按职责分工',tasks}))

test('Role keys, localized names and repeated frontend work compile to one assignment per engineer',async()=>{
 const r=fixture('low')
 await plan(r,[
  {owner:'前端工程师',id:'panel',task:'实现工具栏按钮',dependencies:['api']},
  {owner:' Front-End Developer ',task:'实现手机菜单',dependencies:['panel','BE','AI 工程师']},
  {owner:'FE',task:'实现手机菜单'},
  {owner:'前端开发',task:'补齐单测'},
  {owner:'后端开发工程师',task:'提供配置接口',id:'api'},
  {owner:'AI',task:'调整调度器',dependencies:['后端']}
 ])
 assert.deepEqual(r.maint.tasks,[
  {id:'frontend',task:'实现工具栏按钮\n实现手机菜单\n补齐单测',dependencies:['backend','ai']},
  {id:'backend',task:'提供配置接口',dependencies:[]},
  {id:'ai',task:'调整调度器',dependencies:['backend']}
 ])
 assert.equal(r.i,9)
 assert.equal(r.approved,true)
 assert.deepEqual(r.plan[0].after,[9,10])
 assert.equal(r.taskState.frontend.status,'pending')
 assert.equal(ownerId('ＡＩ工程师'),'ai')
})
test('Keyed dispatch supports one or more specialties without bypassing the high-risk gate',async()=>{
 const r=fixture('high')
 await plan(r,{frontend:{task:'更新页面',dependencies:['backend']},backend:'更新接口',ai:null})
 assert.equal(r.maint.wait,'dispatch')
 assert.equal(r.approved,false)
 assert.equal(r.i,9)
 assert.deepEqual(r.skipped,[10])
 await assert.rejects(plan(r,{}),/等待确认/)
 await runMaintenance(r,'approve',{})
 assert.equal(r.approved,true)
 const medium=fixture('medium')
 await plan(medium,{frontend:'主题按钮与单测'})
 assert.deepEqual(medium.skipped,[9,10])
 assert.equal(medium.i,8)
 assert.equal(medium.maint.wait,'')
})
test('Invalid, ambiguous or cyclic plans fail atomically and provide a specific correction',async()=>{
 for(const input of [null,{},[],{bad:null},{frontend:[]},{frontend:{owner:'backend',task:'bad'}},[null],
  [{owner:'QA',task:'测试'}],{ai:' '},{frontend:'x'.repeat(1001)},
  [{owner:'frontend',task:'A',id:'backend'}],
  [{owner:'frontend',task:'A',id:'F1'},{owner:'frontend',task:'B',id:'F1'}],
  [{owner:'frontend',task:'A',id:'a',dependencies:['b']},{owner:'frontend',task:'B',id:'b'}],
  {backend:{task:'A',dependencies:'ai'}},{ai:{task:'A',dependencies:['unknown']}},
  {frontend:{task:'A',dependencies:['前端']}}]){
  assert.throws(()=>assignments(input),/派工计划无效/)
 }
 const r=fixture('high')
 await assert.rejects(plan(r,{frontend:{task:'A',dependencies:['ai']},ai:{task:'B',dependencies:['frontend']}}),/循环依赖/)
 assert.equal(r.approved,undefined)
 assert.equal(r.taskGraph,undefined)
 assert.equal(r.history.length,0)
 let current=r
 for(let i=0;i<3;i++){
  try{await plan(current,[{owner:'QA',task:'未授权的角色'}]);assert.fail('unexpected dispatch')}
  catch(error){current=maintenanceFailure(current,'next',error,i+1)}
  assert.equal(current.maint.recovery.attempt,Math.min(i+1,2))
  assert.equal(current.i,7)
  assert.equal(current.maint.wait,undefined)
 }
 assert.match(current.error,/第 1 项的岗位无法识别/)
 const input=maintenanceContext(current,{prompt:''},'')
 assert.match(input.role.prompt,/请重建岗位表/)
 assert.match(JSON.parse(input.text).correction,/测试和评审由后续节点执行/)
 await plan(current,{frontend:{task:'实现并补充单测',dependencies:[]}})
 assert.equal(current.maint.wait,'dispatch')
 assert.equal(current.approved,false)
})
