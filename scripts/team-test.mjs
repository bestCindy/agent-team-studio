import {fixture} from './runtime-fixture.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
const ui=fs.readFileSync('studio.html','utf8').split('<script>')[1].split('</script>')[0]
const core=ui.slice(ui.indexOf('let seed='),ui.indexOf('const team=()=>'))
const {teams,transition,sampleStep,contextFor,requestStep,unchangedDemo,linkedReview}=fixture()
const key='sk-'+'q'.repeat(22)
for(const t of teams){
 assert(unchangedDemo(t))
 const noOp=structuredClone(t)
 noOp.steps[0].rules={};noOp.steps[0].rulesEnabled=true
 assert(unchangedDemo(noOp),'Opening a blank rule does not disable the built-in scenario')
 delete noOp.steps[0].rulesEnabled
 assert(unchangedDemo(noOp),'Clearing a blank rule restores the same scenario')
 noOp.steps[0].rules={reject:'stop'}
 assert(!unchangedDemo(noOp),'A real routing change must not use canned delivery output')
 assert(t.steps.every(a=>a.kind==='人工'||a.prompt&&a.proof))
 // The repository-required team is tested against its dedicated GitHub MCP mock; keep generic provider fixture for marketing/operations.
 if([1,3].includes(t.demo))continue
 const init=()=>({t,text:t.task,i:0,valid:[],history:[],key,control:new AbortController(),rework:0,feedback:'',requests:0})
 const r=init()
 let status=''
 while(!status){
  assert(r.history.length<12)
  const fake=sampleStep(r)
  if(t.steps[r.i]?.kind==='人工'){transition(r,{decision:'pass',output:'approved',evidence:'click'});continue}
  global.fetch=async(url,params)=>{
   assert.equal(url,'https://api.deepseek.com/chat/completions')
   assert.equal(new Headers(params.headers).get('Authorization'),'Bearer '+key)
   assert(!params.body.includes(key))
   const body=JSON.parse(params.body)
   assert.equal(body.response_format.type,'json_object')
   const input=JSON.parse(body.messages[1].content)
   assert.equal(input.upstream.length,r.i)
   if(r.rework&&r.i===1)assert(input.revision.includes('审核意见'))
   if(r.i===t.steps.length)assert(input.upstream.some(x=>x.output==='approved'))
   return Response.json({choices:[{message:{content:JSON.stringify(fake)}}]})
  }
  const provider=global.fetch
  global.fetch=async(path,params)=>{assert.equal(path,'/api/generate');global.fetch=provider;return worker.fetch(new Request('https://local'+path,params))}
  status=transition(r,await requestStep(r))
 }
 assert.equal(status,'已交付');assert.equal(r.rework,1);assert.equal(r.valid.length,t.steps.length+1)
 assert.equal(r.requests,t.steps.length+2)
 const fail=init()
 assert.throws(()=>transition(fail,{decision:'pass',output:'x'}))
 for(let j=0;j<3;j++){
 while(fail.i<2)transition(fail,sampleStep(fail))
 status=transition(fail,{decision:'reject',output:'issue',evidence:'failed'})
 }
 assert.equal(status,'返工达上限')
 console.log(t.name,r.history.map(x=>x.i+1).join(' → '),'passed with stub provider')
}
for(const t of teams){
 const start=()=>({interactive:true,t,text:t.task,offline:true,i:0,history:[],valid:[],feedback:'',rework:0})
 const r=start()
 let status=''
 while(!status){
  assert(r.history.length<15)
  const answer=phaseAtTest(r)==='人工'?{output:'approved',decision:'pass',evidence:'click'}:sampleStep(r)
  status=transition(r,answer)
  if(r.awaitPlan){assert.equal(r.i,1);r.awaitPlan=false;r.approved=true}
 }
 assert.equal(status,'已交付')
 assert.equal(r.rework,1)
 console.log('interactive',t.name,r.history.map(a=>a.name).join(' → '))
 if(t.demo===1){
  const low=start();low.offline=false
  const pass={output:'result',decision:'pass',evidence:'checked',risk:'low',size:'small'}
  transition(low,pass);assert.equal(low.t.steps[2].role,'测试工程师')
  transition(low,pass);transition(low,{...pass,decision:'reject',issue:'design'})
  assert.equal(low.i,0);assert.equal(low.valid.length,0)
  transition(low,{...pass,risk:'high'});assert(low.awaitPlan)
  assert.equal(low.t.steps[1].role,'架构评审员')
 }
}
function phaseAtTest(r){return r.t.steps[r.i]?.kind}
const ops=teams.find(t=>t.demo===2)
assert.equal(ops.steps.length,6)
assert.equal(ops.steps[4].kind,'人工')
const example={t:ops,i:1,rework:0}
assert.match(sampleStep(example).output,/下降 1.1%/)
example.i=2
assert.equal(sampleStep(example).decision,'reject')
example.rework=1
example.i=1
assert.match(sampleStep(example).output,/下降 1.1 个百分点/)
example.i=5
assert.match(sampleStep(example).output,/周报/)
const reload=new Function('localStorage',core+';return teams')
const cached=structuredClone(teams.slice(0,2))
cached.push({name:'自建团队',steps:[]})
const migrated=reload({studio6:JSON.stringify({teams:cached,k:0,idx:0})})
assert.equal(migrated.length,6)
assert.deepEqual(migrated[2],cached[2])
assert.equal(reload({studio6:JSON.stringify({teams:migrated,k:3,idx:0})}).length,6)
const oldSoftware=structuredClone(teams[1])
oldSoftware.task=oldSoftware.task.replace('worker/delivery.mjs','studio.html')
oldSoftware.steps[1].prompt=oldSoftware.steps[1].prompt.replace('worker/delivery.mjs','studio.html')
oldSoftware.steps[1].toolRefs=['GitHub/get_file_contents']
const customized=structuredClone(oldSoftware)
customized.steps[1].prompt+=' 只审阅指定文件。'
const upgraded=reload({studio6:JSON.stringify({teams:[oldSoftware,customized],k:0,idx:0})})
assert(unchangedDemo(upgraded[0]))
assert.match(upgraded[0].task,/worker\/delivery.mjs/)
assert.deepEqual(upgraded[0].steps[1].toolRefs,oldSoftware.steps[1].toolRefs)
assert.equal(upgraded[1].steps[1].prompt,customized.steps[1].prompt)
assert(!unchangedDemo(upgraded[1]))
const renderRoster=new Function('team','room13','steps','live','E','k','$',ui.slice(ui.indexOf('function symbol14'),ui.indexOf('function unit13'))+';return paintRail')
for(const [k,t] of teams.entries()){
 const els={roster15:{},fold15:{},roomName:{}}
 renderRoster(()=>t,()=>({runs:[]}),()=>t.steps,null,String,k,id=>els[id])()
 assert.equal((els.roster15.innerHTML.match(/class="member15/g)||[]).length,t.steps.length)
 assert.equal(els.roomName.textContent,t.name)
 assert(!els.roster15.innerHTML.includes('我的组织'))
 assert.match(els.roster15.innerHTML,/<ul class="teamTree"/)
 assert(els.roster15.innerHTML.includes(t.steps[0].role))
}
const treeUI=ui.slice(ui.indexOf('function symbol14'),ui.indexOf('function unit13'))
const {taskProgress,memberTree}=new Function('E','k',treeUI+';return {taskProgress,memberTree}')(String,0)
const t=teams.find(t=>t.demo===2)
const r={t:structuredClone(t),id:1,interactive:true,offline:true,text:'周报',i:0,history:[],valid:[],rework:0}
const p=(i,active=true)=>taskProgress(r,r.t.steps[i],i,active)
assert.equal(taskProgress(null,t.steps[0],0,false).state,'pending')
assert.equal(p(0).state,'running')
assert.equal(p(0).tasks[1].state,'running')
assert.equal(p(1).state,'pending')
transition(r,sampleStep(r))
assert.equal(p(0).state,'waiting')
assert.equal(p(0).tasks.find(x=>x.target==='plan').state,'waiting')
assert.equal(p(1).state,'pending')
r.awaitPlan=false;r.approved=true
assert.equal(p(0).label,'已派工')
assert.equal(p(1).state,'running')
transition(r,sampleStep(r))
assert.equal(p(1).state,'done')
assert.equal(p(2).state,'running')
transition(r,sampleStep(r))
assert.equal(r.i,1)
assert.equal(p(1).state,'rework')
assert.equal(p(1).tasks[1].state,'running')
assert.equal(p(1).tasks[1].attempts,2)
assert.equal(p(2).state,'retry')
transition(r,sampleStep(r))
assert.equal(p(2).state,'rework')
transition(r,sampleStep(r));transition(r,sampleStep(r))
assert.equal(p(4).state,'waiting')
transition(r,{decision:'pass',output:'approved',evidence:'human approved'})
transition(r,sampleStep(r))
assert.equal(r.i,r.t.steps.length)
assert.equal(p(0).label,'核验中')
assert.equal(p(0).tasks.at(-1).state,'running')
r.error='network'
assert.equal(p(0).state,'blocked')
r.error=''
assert.equal(transition(r,sampleStep(r)),'已交付')
r.status='已交付'
assert.equal(p(0,false).tasks.at(-1).state,'done')
assert(r.t.steps.every((_,i)=>p(i,false).state==='done'))
const out=memberTree(t.steps,(a,i)=>{const progress=taskProgress(null,a,i,false);return {...progress,status:progress.label,expanded:i===0,action:'selectMember('+i+')'}})
assert.match(out,/<ul class="taskTree"/)
assert.match(out,/aria-expanded="true"/)
assert.match(out,/aria-expanded="false"/)
assert.match(out,/focusTask\(0,&quot;final&quot;\)/)
const stopped={...r,valid:[],history:[],i:0,status:'已停止'}
assert.equal(taskProgress(stopped,t.steps[0],0,false).state,'stopped')
console.log('Task tree pending, execution, approval, rollback, retry, final verification, failure and stop passed')
const {textRows,planField,planHTML}=new Function('E','num','live',ui.slice(ui.indexOf('function textRows('),ui.indexOf('function authorize13('))+';return {textRows,planField,planHTML}')(
 v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),i=>String(i+1).padStart(2,'0'),null
)
assert.equal(textRows('第一项；第二项。'),'<ul class="textRows"><li>第一项；</li><li>第二项。</li></ul>')
assert.equal(textRows('价格 3.6% → 2.5%，下降 1.1 个百分点'),'价格 3.6% → 2.5%，下降 1.1 个百分点')
assert.match(textRows('<script>坏内容</script>'),/&lt;script&gt;/)
const formatted=planHTML(r)
assert.match(formatted,/class="planHead"/)
assert.match(formatted,/class="planDependency">依赖 03/)
for(const label of ['工作内容','交付物','验收标准','未通过时'])assert(formatted.includes(label))
assert(out.includes('taskDetail'))
assert(out.includes('taskAcceptance'))
assert(out.includes(t.steps[0].gate))
const unitMarkup=new Function('E','num','bot','textRows','taskIcon','linkedReview',ui.slice(ui.indexOf('function eventLine('),ui.indexOf('function thread13('))+';return unit13')(String,i=>String(i+1).padStart(2,'0'),()=>'',textRows,()=>'<i/>',linkedReview)
const readable=unitMarkup(r,1,1,r.history[1])
assert(readable.includes('工作内容'))
assert(readable.includes('验收标准'))
assert(readable.includes('验收依据'))
assert(readable.includes('查看'))
console.log('Readable plan and event rows passed')
