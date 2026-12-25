import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {preset} from '../worker/runtime-core.generated.mjs'
const html=fs.readFileSync('studio.html','utf8')
const slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)))
const script=[
 slice('async function protectKey(','async function readKey('),
 slice('function githubKey(','const MCP_VERSIONS'),
 slice('function studioRepository(','function preset('),
 slice('const teamGitRepo=','let studioTimer'),
 slice('function studioStatus(','function studioSummary('),
 slice('function checkpointRun(','function saveRunCheckpoint(')
].join('\n')
const token='github_pat_'+'t'.repeat(25)
const tick=()=>new Promise(resolve=>setImmediate(resolve))
function harness(){
 const team=preset(4)
 const elements={},get=id=>elements[id]??={value:'',isConnected:true}
 const view={ticket:{code:'locator',expires:Date.now()+600000},get,team,http:[],server:[],store:new Map(),path:'.github/workflows/studio-cloud.yml'}
 const dlg={addEventListener(k,f){this.onclose=f},close(){dlg.open=false;this.onclose?.()}}
 const modal=(title,body)=>{dlg.open=true;view.body=body}
 const keyStore=async(a,v,k)=>{
  if(view.block)throw Error()
  if(a==='put')view.store.set(k,structuredClone(v))
  if(a==='delete')view.store.delete(k)
  return view.store.get(k)
 }
 const net=async(url,opts)=>{
  view.http.push({url,opts})
  assert.ok(url.startsWith('https://api.github.com/repos/bestCindy/agent-team-studio/actions/workflows/studio-cloud.yml'))
  assert.equal(opts.headers.Authorization,'Bearer '+token)
  assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error')
  if(view.netFail)throw Error('Network')
  return {ok:!view.error,status:view.error||200,json:async()=>({state:'active',path:view.path})}
 }
 const server=async(r,path,data)=>{
  assert.equal(path,'cloud');assert.equal(data.id,'job');assert.equal(data.access,'owner')
  assert.ok(!JSON.stringify(data).includes(token))
  view.server.push(data)
  if(view.abort)r.control.abort()
  return view.ticket
 }
 const api=new Function('team','$','fetch','runtimeFetch','keyStore','modal','dlg','vaultOp','E','unchangedDemo','paint13',
  'let live;const studioConnect=()=>null;\n'+script+'\nreturn {load:r=>live=r,bindingFor,teamGitHub,refreshGitHubLabel,storedGitHub,launchGitHub,studioStatus,studioWelcome,checkpointRun}')( ()=>team,get,net,server,keyStore,modal,dlg,f=>f(),String,()=>true,()=>{})
 const job=()=>{const r={t:structuredClone(team),serverId:'job',serverAccess:'owner',control:new AbortController(),maint:{wait:'runner',request:{op:'open'}}};api.load(r);return r}
 const open=()=>api.teamGitHub()
 const bind=async()=>{await open();get('teamGitKey').value=token;await get('gitBind').onclick()}
 return {...api,view,open,bind,job,get,dlg}
}
test('Team connection checks the workflow without a dispatch, encrypts locally, dispatches once on demand and disconnects',async()=>{
 const {view,job,get,bind,open,storedGitHub,launchGitHub,studioWelcome,studioStatus,refreshGitHubLabel,checkpointRun}=harness()
 assert.match(studioWelcome(view.team),/连接 GitHub/)
 assert.doesNotMatch(studioWelcome(view.team),/试一条需求|填入需求|演示流程|修复 Bug|新增功能|高风险改动/)
 await bind()
 assert.equal(view.http.length,1)
 assert.ok(!view.http[0].opts.body)
 const row=[...view.store.values()][0]
 assert.equal(row.key.extractable,false)
 assert.ok(!JSON.stringify(row).includes(token))
 assert.equal(await storedGitHub(view.team),token)
 assert.equal(await storedGitHub({...view.team,name:'另一团队'}),'')
 assert.equal(await storedGitHub(preset(1)),'')
 for(const change of [{provider:'other'},{repo:'else/other'},{base:'dev'}]){
  const invalid=job()
  Object.assign(invalid.t.repository,change)
  assert.equal(await storedGitHub(invalid.t),'')
  await launchGitHub(invalid)
  assert.equal(view.server.length,0)
  assert.equal(view.http.length,1)
 }
 await refreshGitHubLabel()
 assert.match(get('teamGitButton').textContent,/已连接/)
 get('teamGitKey').oninput()
 const r=job()
 await Promise.all([launchGitHub(r),launchGitHub(r)])
 await launchGitHub(r)
 assert.equal(view.server.length,1)
 assert.equal(view.server[0].dispatch,'auto')
 assert.equal(view.http.length,2)
 assert.deepEqual(JSON.parse(view.http[1].opts.body),{ref:'main',inputs:{connection:'locator'}})
 assert.ok(!JSON.stringify(checkpointRun(r)).includes(token))
 assert.match(studioStatus(r),/云端启动中/)
 assert.match(r.gitLaunch.detail,/已接受请求.*等待云端执行器连接.*自动继续/)
 assert.doesNotMatch(r.gitLaunch.detail,/准备私有仓库/)
 const next=job()
 view.ticket={reserved:true}
 await launchGitHub(next);assert.match(next.gitLaunch.detail,/已请求/)
 assert.equal(view.http.length,2)
 await open()
 await get('gitForget').onclick()
 assert.equal(view.store.size,0)
 assert.equal(get('teamGitKey').value,'')
 const other=job()
 await launchGitHub(other);assert.equal(other.gitLaunch.detail,'')
 assert.equal(view.http.length,2)
})
test('Connect at a paused repository request, refresh credentials, handle expiry, offline and unconfirmed requests',async()=>{
 const {view,job,bind,get,open,launchGitHub,dlg}=harness()
 const first=job()
 await bind()
 assert.equal(dlg.open,false)
 assert.equal(view.server[0].dispatch,'start')
 assert.match(first.gitLaunch.detail,/已接受/)
 first.maint.cloud={}
 await open()
 const second=job()
 view.error=403
 await launchGitHub(second)
 assert.match(second.gitLaunch.detail,/403/)
 view.error=0
 await open()
 await get('gitBind').onclick()
 assert.match(second.gitLaunch.detail,/已接受/)
 view.netFail=true
 const lost=job()
 await launchGitHub(lost);assert.match(lost.gitLaunch.detail,/回执/)
 view.netFail=false
 view.ticket={expires:1,code:'bad'}
 const expired=job();await launchGitHub(expired);assert.match(expired.gitLaunch.detail,/重新连接/)
 const count=view.http.length
 const demo=job();demo.offline=true;await launchGitHub(demo)
 const other=job();other.t=preset(0);await launchGitHub(other)
 view.abort=true;const aborted=job();await launchGitHub(aborted)
 assert.equal(view.http.length,count)
 await tick()
})
test('Token form declines invalid input, disabled workflow and unavailable credential storage',async()=>{
 const {view,open,get,bind}=harness()
 await open();get('teamGitKey').value='invalid';await get('gitBind').onclick()
 assert.match(get('gitHint').textContent,/细粒度/)
 view.path='other';await bind();assert.match(get('gitHint').textContent,/未启用/)
 view.path='.github/workflows/studio-cloud.yml';view.error=404;await bind()
 assert.match(get('gitHint').textContent,/404/)
 assert.equal(view.store.size,0)
 view.block=true;await open();await get('gitForget').onclick()
 assert.match(get('gitHint').textContent,/未能删除/)
})
test('No delayed grant when the settings sheet is closed or the task changes',async()=>{
 const {view,open,get,dlg}=harness()
 await open()
 const save=get('gitBind')
 save.disabled=true;await save.onclick()
 save.disabled=false
 get('teamGitKey').value=token
 const pending=save.onclick()
 dlg.close()
 await pending
 assert.equal(view.store.size,0)
 await open()
 get('teamGitKey').value=token
 view.netFail=true
 await save.onclick()
 assert.ok(!save.disabled)
 assert.equal(view.server.length,0)
})
