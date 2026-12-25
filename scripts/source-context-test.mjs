import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {runtimeApi} from '../worker/runtime.ts'
import {editsAt} from './studio-runner.mjs'
import {preset} from '../worker/runtime-core.generated.mjs'
import {maintenanceContext,runMaintenance} from '../worker/maintenance.mjs'
import {frontendReads,rememberSources,sourceRecovery} from '../worker/source-context.mjs'

// Exercise the shipped runner's limits, matching and file protections.
const runner=fs.readFileSync('scripts/studio-runner.mjs','utf8')
const read=new Function('fs','path','dir','a',
 runner.slice(runner.indexOf('const check='),runner.indexOf('export function editsAt'))+
 'return '+runner.slice(runner.indexOf('a.reads.map('),runner.indexOf("else if(a.op==='edit')"))
)
const lookup=reads=>read(fs,path,process.cwd(),{reads:reads.map(q=>({line:1,...q}))})
const html='studio.html'
const files=[html,'studio-mobile.css','build.mjs','scripts/build-pages.mjs','scripts/embed.mjs','scripts/phone-layout-test.mjs','scripts/routes-test.mjs','scripts/send-chat-test.mjs']
function fixture(text='增加深色主题按钮'){
 const t=preset(4)
 return {i:8,t,text,taskGraph:[{id:'frontend',task:text,node:8,dependencies:[]}],taskState:{frontend:{status:'pending'}},
  maint:{...t.repository,head:'a'.repeat(40),files,source:[],reads:0,round:1},
  requests:0,valid:[],history:[],artifacts:[],offline:false}
}
const next=(r,reply)=>runMaintenance(r,'next',{},async()=>reply)
const respond=r=>runMaintenance(r,'workspace',{report:{op:'read',source:lookup(r.maint.request.reads)}})
const prompt=r=>maintenanceContext(r,{prompt:''},'')
const sourceText=m=>m.source.map(s=>s.text).join('\n')
test('Existing paused theme task resumes with the real toolbar, effective styles, startup and mobile controls',async t=>{
 const r=fixture(),m=r.maint
 const old=[{path:'scripts/phone-layout-test.mjs'},{path:'scripts/routes-test.mjs'},{path:'studio-mobile.css'},...['<header','function ',':root'].map(find=>({path:html,find}))]
 Object.assign(m,{reads:2,source:lookup(old),frontendVersion:m.head+'//1',sourceRetry:'8/'+m.head+'//1'})
 assert.doesNotMatch(sourceText(m),/--sidebar:|function phoneTools\(/)
 await next(r)
 assert.equal(m.request.op,'read')
 assert.deepEqual(m.request.reads.map(q=>q.find),['--sidebar:','restoreRunCheckpoints();draw()','function phoneTools('])
 await respond(r)
 assert.equal(m.reads,3)
 const input=prompt(r)
 assert.match(input.role.prompt,/workspace\.source/)
 const workspace=JSON.parse(input.text).workspace
 assert.equal(workspace.source.length,6)
 const text=sourceText(workspace)
 for(const marker of ['<header>','</header>','--sidebar:','restoreRunCheckpoints();draw()','function phoneTools(','header .toolbarActions{display:none}'])assert.ok(text.includes(marker),marker)
 const before=text.match(/<header>[\s\S]*?<\/header>/)[0]
 await next(r,{decision:'pass',output:'临时改动',evidence:'导航栏',edits:[{path:html,before,after:before.replace('</header>','<button data-lookup-test>主题</button></header>')}]})
 assert.equal(m.request.op,'edit')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'source-test-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 fs.copyFileSync(html,path.join(dir,html))
 editsAt(dir,m.request.edits)
 assert.match(fs.readFileSync(path.join(dir,html),'utf8'),/data-lookup-test/)
 assert.equal(m.approval,undefined)
 await runMaintenance(r,'workspace',{report:{op:'edit',tree:'b'.repeat(40),diff:'temporary change'}})
 assert.equal(m.request.op,'unit')
 assert.deepEqual(m.source,[])
 assert.equal(m.readErrors,undefined)
})
test('A fresh checkout prioritizes the current task and reuse does not trigger another prefetch',async()=>{
 const r=fixture('发送失败后重试'),m=r.maint
 const wanted=frontendReads(r)
 assert.equal(wanted[0].find,'function sendChat(')
 assert.equal(wanted[2].path,'scripts/send-chat-test.mjs')
 rememberSources(r,wanted,lookup(wanted))
 assert.deepEqual(frontendReads(r),[])
 await next(r,{read:[{path:html,find:'not-a-real-anchor'}]})
 assert.equal(m.request.reads[0].find,'not-a-real-anchor')
 const saved=structuredClone(m.source)
 await respond(r)
 assert.deepEqual(m.source,saved)
 assert.equal(JSON.parse(prompt(r).text).workspace.readErrors[0].find,'not-a-real-anchor')
 const req=[{path:html,find:'function sendChat('}]
 rememberSources(r,req,lookup(req))
 assert.equal(m.source.length,saved.length)
 assert.deepEqual(m.readErrors,[])
})
test('Feedback locates named functions and specific lines, ignores unknown paths and caps reads per revision',async()=>{
 const r=fixture('调整显示'),m=r.maint
 const reason='源码 studio.html:44、studio.html:44、../private.js:2、function showRoom 和 syncPhoneView()'
 const first=sourceRecovery(r,8,reason)
 assert.deepEqual(first,[{path:html,line:44},{path:html,find:'function showRoom('},{path:html,find:'function syncPhoneView('}])
 const second=sourceRecovery(r,8,reason)
 assert.ok(second.length>0&&second.every(q=>!first.some(a=>JSON.stringify(a)===JSON.stringify(q))))
 assert.throws(()=>sourceRecovery(r,8,reason),/未获取可用片段/)
 m.tree='c'.repeat(40)
 assert.deepEqual(sourceRecovery(r,8,reason),first)
 m.reads=8
 assert.throws(()=>sourceRecovery(r,8,reason),/自动补读/)
 m.reads=0
 m.round++
 m.files=['worker/app.mjs']
 assert.deepEqual(sourceRecovery(r,9,'缺少源码'),[])
 await assert.rejects(next(r,{decision:'blocked',feedback:'缺少源码'}),/缺少源码/)
 assert.deepEqual(sourceRecovery(r,9,'worker/app.mjs#L5 源码')[0],{path:'worker/app.mjs',line:5})
 rememberSources(r,[{path:'worker/app.mjs'}],[{path:'worker/app.mjs',text:''}])
 assert.match(m.readErrors[0].error,/没有内容/)
})

test('The persisted graph reads the right excerpts before calling the model and does not replay an old step',async t=>{
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 db.exec(fs.readFileSync('drizzle/0000_team_runs.sql','utf8'))
 const env={DB:{prepare:sql=>({bind:(...args)=>({first:()=>db.prepare(sql).get(...args),run:()=>({meta:db.prepare(sql).run(...args)})})})}}
 const prompts=[]
 const request=async(path,body,reply)=>{
  const req=new Request('https://test.local/api/runs/'+path,{method:'POST',headers:{'content-type':'application/json','x-ds-key':'sk-'+'a'.repeat(20)},body:JSON.stringify(body)})
  const res=await runtimeApi(req,env,async call=>{
   prompts.push(JSON.parse((await call.json()).text))
   return Response.json({result:{decision:'pass',output:'需求',evidence:'核验',...reply}})
  })
  assert.equal(res.status,200)
  const value=await res.json()
  assert.ok(!value.run.error,value.run.error)
  return value
 }
 const team=preset(4)
 let s=await request('create',{team,offline:false,text:'加一个切换按钮'})
 const {id,access,runnerAccess}=s
 const step=async(reply,action='next',more={})=>{
  const body={id,access:action==='workspace'?runnerAccess:access,revision:s.revision,action,...more}
  s=await request('step',body,reply)
  return body
 }
 const report=report=>step(null,'workspace',{report})
 const readBack=()=>report({op:'read',source:lookup(s.run.maint.request.reads)})
 await report({op:'open',repo:team.repository.repo,base:'main',head:'a'.repeat(40),files})
 await readBack()
 await step({type:'feature'})
 await step({questions:['切换什么？']})
 await step(null,'approve',{answers:['深色主题']})
 await step({risk:'low'})
 await step({risk:'low'})
 await step({tasks:[{owner:'frontend',task:'添加按钮',dependencies:[]}]})
 const prior=prompts.length
 const old=await step()
 assert.equal(s.run.maint.request.op,'read')
 assert.equal(prompts.length,prior)
 await readBack()
 assert.equal((await request('step',old)).revision,s.revision)
 assert.equal(prompts.length,prior)
 await step({decision:'blocked',feedback:'缺少 studio.html 中 showRoom() 对应的源码'})
 assert.match(sourceText(prompts.at(-1).workspace),/--sidebar:/)
 assert.equal(s.run.maint.request.reads[0].find,'function showRoom(')
 await readBack()
 await step({edits:[{path:html,before:'<header>',after:'<header data-lookup-test>'}]})
 const text=sourceText(prompts.at(-1).workspace)
 for(const marker of ['function showRoom(','--sidebar:','<header>','restoreRunCheckpoints();draw()'])assert.ok(text.includes(marker),marker)
 assert.equal(s.run.maint.request.op,'edit')
 assert.equal(s.run.maint.approval,undefined)
})

test('Overlapping reads preserve all verified insertion points and lead to a real isolated edit',async t=>{
 const r=fixture(),m=r.maint
 await next(r);await respond(r)
 assert.equal(m.reads,1)
 const text=fs.readFileSync(html,'utf8')
 const palette=text.split('\n').findIndex(s=>s.includes('--sidebar:'))+1
 const overlaps=[{path:html,line:palette-5},{path:html,line:palette-3}]
 await next(r,{read:overlaps})
 await respond(r)
 assert.equal(m.source.filter(s=>s.text.includes('--sidebar:')).length,1)
 const other=[{path:'scripts/send-chat-test.mjs'},{path:html,find:'function showRoom('},{path:html,find:'function draw('}]
 await next(r,{read:other});await respond(r)
 const snapshot=JSON.parse(prompt(r).text).workspace.editor
 assert.deepEqual(Object.keys(snapshot.sites).sort(),['phoneMenu','startup','styles','toolbar'])
 assert.match(snapshot.references.palette,/--sidebar:/)
 assert.match(snapshot.references.mobile,/display:none/)
 const stalled={decision:'blocked',feedback:'请补充 studio.html 源码'}
 await next(r,stalled)
 await respond(r)
 const count=m.reads
 await next(r,stalled)
 assert.equal(m.reads,count)
 assert.equal(m.request,null)
 assert.equal(m.editor.draftOnly,true)
 assert.match(prompt(r).role.prompt,/直接基于已给的插入点/)
 await assert.rejects(next(r,stalled),/未返回可用修改/)
 const edits=[
  {site:'toolbar',insert:'<button id="sampleTheme" onclick="sampleToggle()">主题</button>'},
  {site:'phoneMenu',insert:"\n  ['主题','sampleToggle()'],"},
  {site:'styles',insert:'html.sampleDark{color-scheme:dark}'},
  {site:'startup',insert:"function sampleToggle(){return document.documentElement.classList.toggle('sampleDark')}"},
  {path:'scripts/sample-test.mjs',before:'',after:'export const expected = true\n'}
 ]
 await next(r,{decision:'pass',output:'临时验证',evidence:'当前工作副本',edits})
 assert.equal(m.request.op,'edit')
 assert.equal(m.approval,undefined)
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-sites-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 fs.writeFileSync(path.join(dir,html),text)
 editsAt(dir,m.request.edits)
 const edited=fs.readFileSync(path.join(dir,html),'utf8')
 assert.ok(edited.includes('<div class="toolbarActions"><button id="sampleTheme"'))
 assert.ok(edited.includes("['主题','sampleToggle()'],"))
 assert.ok(edited.includes('html.sampleDark{color-scheme:dark}\n</style>'))
 const script=edited.split('<script>')[1].split('</script>')[0]
 assert.doesNotThrow(()=>new Function(script))
 const classes=new Set()
 const toggle=new Function('document',edits[3].insert+';return sampleToggle')({documentElement:{classList:{toggle(name){if(classes.delete(name))return false;classes.add(name);return true}}}})
 assert.equal(toggle(),true);assert.equal(toggle(),false)
 assert.equal(fs.readFileSync(html,'utf8'),text)
 await runMaintenance(r,'workspace',{report:{op:'edit',tree:'c'.repeat(40),diff:'sample'}})
 assert.equal(m.editor,undefined)
 assert.equal(m.request.op,'unit')
})
test('Repeated reads cannot grant a site or reuse an invalidated source or another role',async()=>{
 const r=fixture(),m=r.maint
 await next(r);await respond(r)
 const valid=structuredClone(m.editor)
 const ask={read:[{path:html,find:'<div class="toolbarActions">'}]}
 await next(r,ask)
 assert.equal(m.editor.draftOnly,true)
 assert.equal(m.reads,1)
 const edit=item=>next(r,{decision:'pass',output:'修改',evidence:'片段',edits:[item]})
 for(const item of [{site:'constructor',insert:'x'},{site:'fake',insert:'x'},{site:'toolbar',path:'other.js',insert:'x'},{site:'toolbar',insert:''},{site:'styles',before:'a',insert:'x'}]){
  await assert.rejects(edit(item),/文件修改格式错误/)
 }
 m.editor.version='old'
 await assert.rejects(edit({site:'toolbar',insert:'x'}),/文件修改格式错误/)
 m.editor=structuredClone(valid)
 delete m.editor.sites.phoneMenu
 await next(r,ask)
 assert.equal(m.request.op,'read')
 await respond(r)
 m.editor=structuredClone(valid)
 r.text='优化搜索排序'
 r.taskGraph[0].task=r.text
 await next(r,ask)
 assert.equal(m.request.op,'read')
 await respond(r)
 r.text='深色主题'
 m.reads=8
 await next(r,{read:[{path:html,line:600}]})
 assert.equal(m.editor.draftOnly,true)
 assert.equal(m.reads,8)
})
