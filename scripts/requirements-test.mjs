import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {initMaintenance,runMaintenance} from '../worker/maintenance.mjs'
import {contextFor,requestStep} from '../worker/delivery.mjs'
import {preset,scopeSheet} from '../worker/runtime-core.generated.mjs'

const html=fs.readFileSync('studio.html','utf8')
const part=(a,b)=>html.slice(html.indexOf('function '+a+'('),html.indexOf('function '+b+'('))
const legacy=[
 '1. 目标：增加主题切换','2. 待确认问题：',
 '- 适用范围：全站还是局部页面/组件？',
 '- 初始主题来源：跟随系统还是默认浅色？',
 '- 按钮位置与形态：导航栏/设置页/悬浮按钮？文案或图标？',
 '- 可访问性：是否需要 aria-label、键盘可达、对比度要求？',
 '- 现有样式体系是否已支持主题变量（CSS 变量/设计令牌）？',
 '- 是否需要记忆用户选择并在刷新后保持？',
 '', '3. 非目标（暂定）：不新增多主题系统。','4. 验收条件：刷新后主题保持。'
].join('\n')
const fresh=()=>{
 const r={id:12,serverRevision:4,t:preset(4),text:'增加主题切换',offline:false,i:0,history:[],valid:[],feedback:''}
 initMaintenance(r)
 return r
}
const step=(r,x)=>runMaintenance(r,'next',{},s=>requestStep(s,{model:async()=>({decision:'pass',evidence:'checked',output:'product',...x})}))
const start=async x=>{
 const r=fresh()
 await runMaintenance(r,'workspace',{report:{op:'open',repo:r.t.repository.repo,base:'main',head:'a'.repeat(40),files:['index.js']}})
 await step(r,{type:'feature'})
 await step(r,x)
 return r
}
test('Question lists support existing numbered documents, markdown and structured questions',()=>{
 const parse=new Function(part('scopeSheet','textRows')+'return scopeSheet')()
 const doc=parse(legacy)
 assert.equal(doc.questions.length,6)
 assert.match(doc.questions[2],/按钮？文案或图标？$/)
 assert.match(doc.summary,/目标.*\n\n3. 非目标.*\n4. 验收条件/)
 assert.doesNotMatch(doc.summary,/适用范围/)
 assert.deepEqual(doc,scopeSheet(legacy))
 assert.deepEqual(parse('## **待确认问题**\n1. 主题\n2. 范围\n\n## 验收标准\n- 持久化',['主题','新问题']).questions,['主题','范围','新问题'])
 assert.deepEqual(parse('待确认问题：- 谁能看？\n- 何时展示？').questions,['谁能看？','何时展示？'])
 assert.deepEqual(parse('目标\n- 是否生效？\n- 交付文档').questions,['是否生效？'])
 assert.deepEqual(parse('无待确认事项').questions,[])
})
test('Previously paused work needs complete answers to proceed to architecture',async()=>{
 const r=await start({output:legacy})
 delete r.maint.questions
 for(const answers of [undefined,{},['  '],['x'.repeat(801)],Array(7).fill('a')]){
  await assert.rejects(runMaintenance(r,'approve',{answers}))
  assert.equal(r.maint.wait,'scope')
  assert.equal(r.plan,undefined)
 }
 const answers=['全站','跟随系统','导航栏图标','支持键盘','请工程师确认','刷新后保持']
 await runMaintenance(r,'approve',{answers})
 assert.equal(r.i,4)
 assert.equal(r.maint.wait,'')
 assert.equal(r.maint.head,'a'.repeat(40))
 assert.match(r.valid[2].output,/答：导航栏图标/)
 assert.deepEqual(JSON.parse(contextFor(r).text).scopeAnswers,scopeSheet(legacy).questions.map((question,i)=>({question,answer:answers[i]})))
})
test('Structured answers survive revision and are not truncated to the upstream preview',async()=>{
 const r=await start({questions:['范围？','配色？']})
 assert.deepEqual(r.maint.questions,['范围？','配色？'])
 await runMaintenance(r,'reject',{feedback:'重写验收条件',answers:['全站','']})
 assert.equal(r.i,1)
 assert.equal(JSON.parse(contextFor(r).text).scopeAnswers[0].answer,'全站')
 await step(r,{questions:['配色？','范围？']})
 const text='浅蓝'.repeat(360)
 await runMaintenance(r,'approve',{answers:[text,'仅首页']})
 assert.deepEqual(JSON.parse(contextFor(r).text).scopeAnswers,[{question:'配色？',answer:text},{question:'范围？',answer:'仅首页'}])
 const another=await start({questions:[]})
 await runMaintenance(another,'approve',{})
 assert.equal(another.i,4)
})
test('Feature demo presents questions before dispatch',async()=>{
 const r=fresh()
 r.offline=true
 initMaintenance(r,'feature')
 await step(r)
 await step(r)
 assert.equal(r.maint.questions.length,2)
 await runMaintenance(r,'approve',{answers:['输入框下方','允许']})
 assert.equal(r.i,4)
})


test('Inline and review fields sync, missing or stale answers never authorize progression',async()=>{
 const live=await start({questions:['范围？','还需要 <图标> 吗？']})
 const save=[],events=[],nodes={},node=k=>nodes[k]??={dataset:{},focus(){this.focused=true},setAttribute(){},removeAttribute(){}}
 const form={getBoundingClientRect:()=>({top:45})}
 const feed={dataset:{},scrollTop:4,querySelector:()=>form,getBoundingClientRect:()=>({top:15})}
 const dlg={open:false,close(){this.open=false},querySelector:node}
 const doc={activeElement:{hasAttribute:()=>true},querySelectorAll:k=>[node(k)]}
 const src=[
  part('scopeSheet','textRows'),part('scopeFormData','studioApprove'),
  part('checkpointRun','saveRunCheckpoint'),part('unit13','thread13')
 ].join('\n')
 const api=new Function('live','$','document','dlg','save','events',
  'const E=t=>String(t).replaceAll("<","&lt;"),settleForm=()=>{},phaseAt=()=>({role:"PM"}),eventLine=()=>"",reviewEvent=()=>null,bot=()=>"",taskIcon=()=>"",num=String\n'+
  'const modal=(title,body)=>{dlg.open=true;dlg.body=body},advanceRemote=(r,action,data)=>events.push({action,...data}),saveRunCheckpoint=()=>save.push(checkpointRun(live))\n'+src+
  'return {scopeFields,unit13,reviewScope,writeScope,positionScope,studioReject,keepAnswerFocus}')(live,node,doc,dlg,save,events)
 assert.match(api.unit13(live,2,2),/还需要 &lt;图标> 吗/)
 api.positionScope(live,feed)
 assert.equal(feed.scrollTop,22)
 feed.scrollTop=4
 api.positionScope(live,feed)
 assert.equal(feed.scrollTop,4)
 api.positionScope(live,feed,true)
 assert.equal(feed.scrollTop,22)
 assert.match(node('attention').innerHTML,/已答 0 \/ 2/)
 const answer=(i,value)=>api.writeScope({...node(i),dataset:{scopeIndex:String(i)},value})
 answer(0,' 全站 ')
 assert.equal(node('[data-scope-count]').textContent,'已答 1 / 2')
 assert.deepEqual(save.at(-1).scopeDraft.values,[' 全站 ',''])
 let held=false
 api.keepAnswerFocus({button:0,isPrimary:true,preventDefault:()=>held=true})
 assert.ok(held)
 api.reviewScope()
 assert.match(dlg.body,/全站/)
 node('scopeConfirm').onclick()
 assert.match(node('scopeWarning').textContent,/第 2 题/)
 assert.ok(node('[data-scope-index="1"]').focused)
 live.serverRevision++
 answer(1,'图标')
 node('scopeConfirm').onclick()
 assert.equal(events.length,0)
 api.reviewScope()
 node('scopeBack').onclick()
 node('opinion').value='重新整理'
 api.studioReject()
 assert.deepEqual(events[0].answers,[' 全站 ','图标'])
 assert.equal(events[0].action,'reject')
 api.reviewScope()
 node('scopeConfirm').onclick()
 node('scopeConfirm').onclick()
 assert.deepEqual(events.slice(1),[{action:'approve',answers:['全站','图标']}])
 live.maint.questions=[]
 live.history.push({})
 assert.doesNotMatch(api.scopeFields(live),/textarea/)
})

test('The next step receives no copy of the approval payload',async()=>{
 const live={i:2,serverId:'run',serverRevision:1,serverAccess:'access',busy:false}
 const actions=[]
 const transport=async(r,path,payload)=>{
  if(path==='state')return {serverRevision:1}
  actions.push(payload)
  return actions.length===1?{i:4,serverRevision:2}:{i:7,serverRevision:3,awaitPlan:true}
 }
 const source=html.slice(html.indexOf('async function advanceRemote('),html.indexOf('const rooms=new Map()'))
 const dispatch=new Function('live','runtimeFetch',
  'const phaseAt=r=>({kind:r.i===2?"人工":"执行"}),runtimeSecrets=async()=>({}),applyRemote=Object.assign,saveRunCheckpoint=()=>{},paint13=()=>{}\n'+source+'return advanceRemote')(live,transport)
 await dispatch(live,'approve',{answers:['全站']})
 assert.equal(actions.length,2)
 assert.equal(actions[0].answers[0],'全站')
 assert.equal(actions[1].answers,undefined)
})
test('Build emits the same parser for the worker as the client',async()=>{
 const cwd=process.cwd(),tmp=fs.mkdtempSync(cwd+'/scope-test-')
 try{
  process.chdir(tmp)
  fs.mkdirSync('worker')
  fs.writeFileSync('studio.html',html)
  await import('./runtime-core.mjs')
  const source=fs.readFileSync('worker/runtime-core.generated.mjs','utf8')
  assert.ok(source.includes(part('scopeSheet','textRows')))
  assert.match(source,/export \{[^}]*\bscopeSheet\b/)
 }finally{
  process.chdir(cwd)
  fs.rmSync(tmp,{recursive:true,force:true})
 }
})
