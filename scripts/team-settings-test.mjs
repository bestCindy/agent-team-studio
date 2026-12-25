import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {preset} from '../worker/runtime-core.generated.mjs'
import {initMaintenance,runMaintenance,maintenanceContext} from '../worker/maintenance.mjs'

const html=fs.readFileSync('studio.html','utf8')
function part(a,b){
 const start=html.indexOf(a),end=html.indexOf(b,start)
 assert(start>=0&&end>start,a)
 return html.slice(start,end)
}
const script=[
 part('function studioRepository(','function preset('),
 part('function installDemos(','// Each team starts'),
 part('function draw(){','let compact=true;'),
 part('function newTeam(','function check(show'),
 part('function download(','let library='),
 part('async function protectKey(','async function readKey('),
 part('function githubKey(','const MCP_VERSIONS'),
 part('function applyRemote(','async function runtimeSecrets('),
 part('function runConfig(','async function advanceRemote('),
 part('const studioLinks=','async function studioCloud('),
 part('function settings13(',"dlg.addEventListener('close',keyBadge)"),
 part('function showRequiredToolDialog(','function ensureNodeTools('),
 part('function studioSummary(','function focusUnit('),
 part('let runSeq=0,sendPending=false','function openRequiredTools(')
].join('\n')
const pat='github_pat_'+'x'.repeat(26)
function settings(){
 const elements=new Map()
 const el=id=>{
  if(!elements.has(id))elements.set(id,{value:'',blur(){},isConnected:true,querySelectorAll:()=>[{},{}]})
  return elements.get(id)
 }
 const sample=[0,1,2,3,4].map(preset)
 delete sample[4].repository
 const ctx={teams:sample,store:new Map(),calls:[],className:'design',sent:0}
 const api=new Function('ctx','$','preset',String.raw`
 const teams=ctx.teams,team=()=>teams[k],steps=()=>team().steps,location={hash:'#studio-team'}
 let k=0,idx=0,page=1,compact=true,live=null
 const unchangedDemo=()=>true,E=String,memberTree=()=>'',symbol14=()=>'',bot=()=>'',prepare=()=>{},num=String
 const drawState=()=>{ctx.active=k},refresh=drawState,edit=()=>{},tab=()=>{},showRoom=drawState,closeEdit=()=>{}
 const document={body:{classList:{contains:n=>n===ctx.className}},querySelector:()=>({}),createElement:()=>({click(){}})}
 const URL={createObjectURL:blob=>{ctx.file=blob},revokeObjectURL(){}},setTimeout=(f,ms)=>ms===3000?f():globalThis.setTimeout(f,ms)
 const switchRoom=n=>{k=n;draw();showRoom()},toggleMode=()=>ctx.className='chatMode'
 const dlg={close(){this.open=false;this.release?.()},addEventListener:(_,f)=>dlg.release=f}
 const modal=(title,body)=>{dlg.open=true;ctx.title=title;ctx.body=body}
 const keyStore=async(op,val,slot)=>{
  if(ctx.blocked)throw Error()
  if(op==='put')ctx.store.set(slot,structuredClone(val))
  if(op==='delete')ctx.store.delete(slot)
  return ctx.store.get(slot)
 }
 const keyPanel=()=>'',sendDisclosure=()=>'',studioApi=String
 const fetch=async(url,opts)=>{
  ctx.calls.push({url,opts})
  return {ok:!ctx.bad,status:403,json:async()=>({path:'.github/workflows/studio-cloud.yml',state:'active'})}
 }
 const vaultOp=fn=>fn(),readKey=async()=>'fixture',ensureNodeTools=()=>true,start13=()=>ctx.sent++
 const library={skills:[],servers:[]},deps=()=>({}),active=()=>true,exportRoute=()=>'',retryCap=t=>t.maxRework
 const managerFinalGate=()=>'',managerFinalPhase=()=>({prompt:''})
`+script+'\nreturn {team,settings13,showRequiredToolDialog,welcome13,teamSettings,create,creationChoice,newTeam,dlg,storedGitHub,download,drawStudio,sendChat,runConfig,applyRemote,studioSummary,select:n=>k=n,run:r=>live=r}')(ctx,el,preset)
 return {ctx,el,...api}
}
const settle=()=>new Promise(f=>setImmediate(f))
test('A missing key or tool does not bring the Studio demo selector back',async()=>{
 const {ctx,select,settings13,showRequiredToolDialog}=settings()
 settings13(true)
 assert.doesNotMatch(ctx.body,/运行预设演示/)
 showRequiredToolDialog(1)
 assert.doesNotMatch(ctx.body,/运行预设演示/)
 select(1)
 settings13(true)
 assert.match(ctx.body,/运行预设演示/)
 showRequiredToolDialog(1)
 assert.match(ctx.body,/运行预设演示/)
 await settle()
})
test('Settings manage the current team, restore older teams, and stay read-only during a run',async()=>{
 const {ctx,el,team,teamSettings,select,run}=settings()
 assert.deepEqual(team().repository,preset(4).repository)
 teamSettings()
 await settle()
 assert.match(ctx.body,/bestCindy\/agent-team-studio/)
 assert.match(ctx.body,/main 分支.*临时副本.*批准后.*创建 PR/)
 assert.match(el('generalState').textContent,/未连接/)
 await el('generalGit').onclick()
 assert.match(ctx.body,/细粒度令牌/)
 ctx.blocked=true;teamSettings();await settle()
 assert.match(el('generalState').textContent,/不可用/)
 run({});teamSettings()
 assert.doesNotMatch(ctx.body,/generalSave/)
 run(null);select(2);teamSettings()
 assert.doesNotMatch(ctx.body,/GitHub 仓库/)
 el('generalName').value='运营二组'
 el('generalRetries').value='31'
 el('generalSave').onclick()
 assert.match(el('generalError').textContent,/整数/)
 el('generalRetries').value='4'
 el('generalSave').onclick()
 assert.equal(team().name,'运营二组')
 assert.equal(team().maxRework,4)
 assert.equal(ctx.teams[4].name,'Studio 研发团队')
})
test('Creation and send validate the correct team without leaking the token or starting a job',async()=>{
 const {ctx,el,team,welcome13,newTeam,creationChoice,create,dlg,storedGitHub,download,drawStudio,sendChat,runConfig,applyRemote,studioSummary,select,teamSettings}=settings()
 assert.match(welcome13(),/Task Manager.*bestCindy/)
 assert.doesNotMatch(welcome13(),/preview13|sendChat|fillExample|高风险改动/)
 await sendChat(true)
 assert.equal(ctx.sent,0)
 el('chat').value='切换主题'
 await sendChat(false)
 assert.equal(ctx.sent,0)
 assert.match(ctx.body,/teamGitKey/)
 assert.equal(el('chat').value,'切换主题')
 dlg.close()
 newTeam()
 assert.match(ctx.body,/Studio 研发团队/)
 el('tpl').selectedIndex=5;creationChoice()
 assert.match(el('createTeamAction').textContent,/连接 GitHub/)
 el('nameT').value='研发组 A'
 await create()
 assert.equal(ctx.teams.length,5)
 el('teamGitKey').value=pat
 ctx.bad=true;await el('gitBind').onclick()
 assert.equal(ctx.teams.length,5)
 assert.equal(ctx.store.size,0)
 ctx.bad=false;await el('gitBind').onclick()
 assert.equal(ctx.active,5)
 assert.equal(ctx.className,'chatMode')
 assert.equal(team().name,'研发组 A')
 assert.equal(ctx.calls.length,2)
 assert.ok(ctx.calls.every(x=>!x.opts.body))
 assert.equal(ctx.store.size,1)
 assert.equal(await storedGitHub(team()),pat)
 assert.equal(await storedGitHub({...team(),connectionId:'other'}),'')
 assert.equal(await storedGitHub(ctx.teams[4]),'')
 drawStudio(team())
 assert.match(el('canvas').innerHTML,/检出 bestCindy\/agent-team-studio/)
 assert.match(el('left').innerHTML,/团队设置/)
 const r={t:structuredClone(team()),text:'主题',offline:false}
 const config=runConfig(r)
 assert.equal(config.team.connectionId,undefined)
 assert.equal(config.team.repository.base,'main')
 applyRemote(r,{id:'id',engine:'langgraph',run:{t:config.team}})
 assert.equal(await storedGitHub(r.t),pat)
 assert.match(studioSummary({maint:{repo:team().repository.repo,base:'main',head:'a'.repeat(40)}}),/main.*aaaaaaaa/)
 download()
 const file=JSON.parse(await ctx.file.text())
 assert.deepEqual(file.repository,team().repository)
 assert.equal(file.workspace.before,'s1')
 assert.equal(file.connectionId,undefined)
 assert.ok(!JSON.stringify(file).includes(pat))
 await sendChat(false)
 assert.equal(ctx.sent,1)
 teamSettings()
 await el('generalGit').onclick()
 await el('gitForget').onclick()
 assert.equal(await storedGitHub(team()),'')
 dlg.close()
 for(const i of [0,1,2,3]){
  select(i)
  assert.match(welcome13(),/示例任务.*使用这条需求.*预设演示/)
 }
 select(0);newTeam()
 el('nameT').value='新运营团队';el('tpl').selectedIndex=2
 creationChoice();create()
 assert.equal(team().name,'新运营团队')
 assert.equal(team().repository,undefined)
})
test('Repository and commit precede planning, persisted source requests recover with distinct reads and stay bounded',async()=>{
 const r={t:preset(4),text:'主题切换按钮',offline:false,history:[],valid:[],i:0,requests:0,rework:0}
 const target=r.t.repository,head='1'.repeat(40)
 assert.throws(()=>initMaintenance(r,null,{...target,repo:'other/repo'}),/主仓库/)
 initMaintenance(r)
 const workspace=report=>runMaintenance(r,'workspace',{report})
 const next=data=>runMaintenance(r,'next',{},async()=>({decision:'pass',output:'完成',evidence:'检查',...data}))
 const open={op:'open',repo:target.repo,base:'main',head,files:['build.mjs','studio.html','test.mjs','studio-mobile.css']}
 assert.equal(r.maint.request.op,'open')
 await assert.rejects(workspace({...open,base:'other'}),/不一致/)
 await workspace(open)
 assert.equal(r.maint.request.reads[0].path,'build.mjs')
 const sendReads=()=>workspace({op:'read',source:r.maint.request.reads.map(({path,find})=>({path,line:1,text:find||'build source'}))})
 await sendReads()
 const context=()=>JSON.parse(maintenanceContext(r,{prompt:''},'').text).workspace
 assert.equal(context().head,head)
 assert.equal(context().source[0].path,'build.mjs')
 await next({read:[{path:'studio.html',find:'<header'}]});await sendReads()
 assert.equal(r.i,0)
 await next({type:'feature'});await next({questions:[]})
 await runMaintenance(r,'approve',{})
 assert.equal(r.maint.wait,'')
 await next({risk:'low'});await next({risk:'medium'})
 await next({tasks:[{owner:'frontend',task:'新增按钮',dependencies:[]}]})
 await runMaintenance(r,'next',{},()=>assert.fail('Must inspect before coding'))
 const reads=r.maint.request.reads
 assert.equal(context().source.find(x=>x.path==='studio.html').text,'<header')
 assert.deepEqual(reads.filter(x=>x.path==='studio.html').map(x=>x.find),['--sidebar:','restoreRunCheckpoints();draw()','function phoneTools('])
 assert.ok(!reads.some(x=>x.path==='test.mjs'))
 await sendReads()
 assert.equal(context().head,head)
 const stalled={decision:'blocked',feedback:'请提供 studio.html 导航栏源码和 build.mjs'}
 await next(stalled)
 assert.equal(r.maint.request.op,'read')
 await sendReads()
 const tried=r.maint.sourceRetry.tried
 await next(stalled)
 assert.ok(r.maint.request.reads.every(q=>!tried.includes(JSON.stringify([q.path,q.line,q.find]))))
 await sendReads()
 await assert.rejects(next(stalled),/自动补读/)
 await next({read:[{path:'test.mjs'}]})
 await workspace({op:'read',error:'不可上传敏感或二进制文件'})
 assert.match(context().readErrors.at(-1).error,/保护/)
 await next({edits:[{path:'studio.html',before:'x',after:'y'}]})
 assert.equal(r.maint.request.op,'edit')
 assert.equal(r.maint.approval,undefined)
})
