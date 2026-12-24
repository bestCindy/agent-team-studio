import fs from 'node:fs'
import assert from 'node:assert/strict'
import worker from './dist/server/index.js'
const ui=fs.readFileSync('studio.html','utf8').split('<script>')[1].split('</script>')[0]
const core=ui.slice(ui.indexOf('let seed='),ui.indexOf('const team=()=>'))+'\nconst library={skills:[]};\n'+ui.slice(ui.indexOf('const sampleRuns='),ui.indexOf('function runForm('))+ui.slice(ui.indexOf('function dispatchPlan('),ui.indexOf('function historyHtml('))
const {teams,transition,sampleStep,contextFor,requestStep,unchangedDemo}=new Function(core+';return {teams,transition,sampleStep,contextFor,requestStep,unchangedDemo}')()
const key='sk-'+'q'.repeat(22)
for(const t of teams){
 assert(unchangedDemo(t))
 assert(t.steps.every(a=>a.kind==='人工'||a.prompt&&a.proof))
 const init=()=>({t,text:t.task,i:0,valid:[],history:[],key,control:new AbortController(),rework:0,feedback:'',requests:0})
 const r=init()
 let status=''
 while(!status){
  assert(r.history.length<12)
  const fake=sampleStep(r)
  if(t.steps[r.i]?.kind==='人工'){transition(r,{decision:'pass',output:'approved',evidence:'click'});continue}
  global.fetch=async(url,params)=>{
   assert.equal(url,'https://api.deepseek.com/chat/completions')
   assert.equal(params.headers.Authorization,'Bearer '+key)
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
assert.equal(migrated.length,4)
assert.deepEqual(migrated[2],cached[2])
assert.equal(reload({studio6:JSON.stringify({teams:migrated,k:3,idx:0})}).length,4)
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
