import {cloudSession} from './cloud.mjs'
import { initMaintenance, runMaintenance, maintenanceFailure } from './maintenance.mjs'
import { Annotation, StateGraph, START, END } from '@langchain/langgraph/web'
import { preset, scenarios, routeErrors, phaseAt, runTaskNode, runParallelPair, parallelPairAt, transition, requestStep, GH_MCP, PW_MCP, githubScope, githubKey, publicMcpUrl, mcpAllowed, unchangedDemo } from './delivery.mjs'

const MAX_STATE = 480_000
const TTL = 24*60*60*1000
const LEASE = 4*60*1000
const SECRET_PATTERN = /(^|[^a-zA-Z0-9_])(?:sk-[a-zA-Z0-9_-]{12,}|github_pat_[a-zA-Z0-9_]{20,}|gh[pousr]_[a-zA-Z0-9_]{20,})/g
const sha = async (s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('')
const token = ()=>crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','')
const same = (a:string,b:string)=>{if(a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0}
const json = (body:any,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}})
const serial = (value:any,secrets:string[]=[])=>JSON.stringify(value,(_k,v)=>{
  if(typeof v!=='string')return v
  for(const s of secrets)if(s&&s.length>=8)v=v.split(s).join('[已隐藏凭证]')
  return v.replace(SECRET_PATTERN,(_match:string,prefix:string)=>prefix+'[已隐藏凭证]')
})
function checkpoint(r:any,secrets:string[]=[]){
 const {key,control,busy,activeToolEvents,parallelNodes,activeTask,...state}=r
 const raw=serial(state,secrets)
 if(raw.length>MAX_STATE)throw Error('运行记录超过服务端容量，请缩小任务后重新开始。')
 return raw
}
function publicRun(r:any){
 const {toolContinuation,library,runnerHash,cloudTicket,cloudLaunchAt,...run}=r
 return run
}
function validateTeam(t:any,offline:boolean){
 if(!t||!Array.isArray(t.steps)||t.steps.length<1||t.steps.length>16||t.steps[0]?.kind!=='执行')throw Error('团队需有 1–16 个角色，首位为执行型 Team Manager。')
 if(offline){
  if(!Number.isInteger(t.demo)||!scenarios[t.demo]||!unchangedDemo(t))throw Error('仅未修改的内置团队支持预设演示。')
  return preset(t.demo)
 }
 if(typeof t.goal!=='string'||!t.goal.trim()||typeof t.input!=='string'||!t.input.trim()||!Number.isInteger(t.maxRework??2)||(t.maxRework??2)<1||(t.maxRework??2)>30)throw Error('请完善交付目标、输入和返工上限（1–30）。')
 for(const a of t.steps){
  if(!['执行','审核','人工'].includes(a.kind)||['role','job','out','gate'].some(k=>typeof a[k]!=='string'||!a[k].trim()||a[k].length>2000)||!Array.isArray(a.skillNames)||a.skillNames.some((v:any)=>typeof v!=='string')||!Array.isArray(a.toolRefs)||a.toolRefs.length>12||a.toolRefs.some((v:any)=>typeof v!=='string'))throw Error('团队配置不完整或工具绑定无效。')
 }
 const bad=routeErrors(t)
 if(bad.length)throw Error(bad.join('；'))
 const teamFields=['name','goal','input','task','workflow','demo','demoRevision','maxRework']
 const nodeFields=['role','kind','job','out','gate','proof','prompt','back','rules','rulesEnabled','skillNames','toolRefs','mcpRequired','mcpRole','managerFinalGate','managerFinalPrompt','skill','mcp','parallelWithNext']
 return {...Object.fromEntries(teamFields.map(k=>[k,t[k]])),maxRework:t.maxRework??2,steps:t.steps.map((a:any)=>Object.fromEntries(nodeFields.map(k=>[k,a[k]])))}
}
function safeEndpoint(endpoint:any){try{return typeof endpoint==='string'&&publicMcpUrl(endpoint)===endpoint}catch{return false}}
function libraryFor(t:any,v:any,offline:boolean){
 if(offline)return {skills:[],servers:[]}
 const refs=new Set(t.steps.flatMap((a:any)=>a.toolRefs||[]))
 const skills=new Set(t.steps.flatMap((a:any)=>a.skillNames||[]))
 return {
  skills:(Array.isArray(v?.skills)?v.skills:[]).filter((s:any)=>skills.has(s.name)&&typeof s.body==='string').map((s:any)=>({name:s.name,body:s.body})),
  servers:(Array.isArray(v?.servers)?v.servers:[]).filter((m:any)=>safeEndpoint(m.endpoint)&&m.consent&&m.transport==='Streamable HTTP'&&[...refs].some((x:any)=>x.startsWith(m.name+'/'))).map((m:any)=>({
    name:m.name,endpoint:m.endpoint,consent:true,transport:m.transport,repoScope:m.repoScope,
    catalog:(Array.isArray(m.catalog)?m.catalog:[]).filter((c:any)=>refs.has(m.name+'/'+c.name)&&mcpAllowed(c,m.endpoint)).map((c:any)=>({name:c.name,description:c.description,inputSchema:c.inputSchema,annotations:{readOnlyHint:true}}))
  }))
 }
}
type Action='next'|'approve'|'reject'|'stop'|'tool-result'|'workspace'|'retry-workspace'
type IO={replaying?:()=>boolean,model:(r:any,body:any)=>Promise<any>,mcp:(...args:any[])=>Promise<any>,secret:(m:any)=>Promise<string|null>}
type Relay=(request:Request)=>Promise<Response>
const RunState=Annotation.Root({run:Annotation<any>(),action:Annotation<Action>()})
function finish(r:any,status:string|undefined){
 if(status)r.status=status
 return {run:r}
}
function buildGraph(io:IO,key:string,signal:AbortSignal,d:any){
 const withRun=(state:any)=>({...structuredClone(state.run),key,control:{signal}})
 const result=(r:any,status?:string)=>({run:JSON.parse(checkpoint({...r,...(status?{status}:{})},[key]))})
 const runAgent=async(state:any)=>{
  const r=withRun(state)
  try{
   r.error='';delete r.needsModelKey
   const invoke=async(child:any)=>{
    // MCP stations execute one task at a time. Replay only the already recorded
    // model replies and tool results when a browser-only call suspends the node.
    const id=child.activeTask?.id||'station:'+child.i
    if(!phaseAt(child).toolRefs?.length||r.offline)return requestStep(child,io)
    const continuation=r.toolContinuation?.id===id?r.toolContinuation:{id,entries:[]}
    r.toolContinuation=continuation
    let cursor=0
    const entries=continuation.entries
    const read=(type:string)=>{const entry=entries[cursor];if(entry&&entry.type!==type)throw Error('工具检查点不一致');return entry}
    const scoped:IO={
     replaying:()=>cursor<entries.length,
     secret:async(m:any)=>[GH_MCP,PW_MCP].includes(m.endpoint)?io.secret(m):'',
     model:async(c:any,body:any)=>{
      const entry=read('model')
      if(entry){cursor++;return structuredClone(entry.value)}
      const value=await io.model(c,body);entries.push({type:'model',value});cursor++;return value
     },
     mcp:async(m:any,op:string,secret:string,name:string,args:any)=>{
      const entry=read('tool')
      if(entry){cursor++;return structuredClone(entry.value)}
      if([GH_MCP,PW_MCP].includes(m.endpoint)){
       const value=await io.mcp(m,op,secret,name,args);entries.push({type:'tool',value});cursor++;return value
      }
      r.pendingTool={callId:crypto.randomUUID(),endpoint:m.endpoint,server:m.name,name,args,taskId:id,node:child.i}
      throw Error('等待浏览器执行只读查询')
     }
    }
    const value=await requestStep(child,scoped)
    delete r.toolContinuation
    return value
   }
   if(r.maint){
    if(state.action==='retry-workspace')return result(r)
    const before=structuredClone(state.run)
    try{await runMaintenance(r,state.action,d,invoke);delete r.maint.recovery;return result(r)}
    catch(e:any){
     if(r.pendingTool)throw e
     return result(maintenanceFailure(before,state.action,e,r.requests))
    }
   }
   const paired=r.taskGraph&&parallelPairAt(r.t,r.i)
   const x=paired?await runParallelPair(r,invoke):r.taskGraph&&r.i>0&&r.i<r.t.steps.length?await runTaskNode(r,invoke):await invoke(r)
   const node=r.i;let status=transition(r,paired?x[0]:x)
   if(!status&&paired&&r.i===node+1&&x[0].decision==='pass')status=transition(r,x[1])
   return result(r,status)
  }catch(e:any){
   if(r.pendingTool){
    const st=r.taskState?.[r.pendingTool.taskId]
    if(st){st.status='retry';st.attempts=Math.max(0,st.attempts-1);delete st.error}
    r.error=''
   }else{
    // A malformed model result must not be replayed on every retry.
    const entries=r.toolContinuation?.entries
    if(entries?.at(-1)?.type==='model')entries.pop()
    if(e?.needsModelKey)r.needsModelKey=true
    r.error=String(e?.message||'节点执行失败').slice(0,400)
   }
   return result(r)
  }
 }
 const choice=(s:any)=>{
  const r=s.run
  if(r.status)return 'wait'
  if(s.action==='stop')return 'stop'
  if(r.maint)return 'maintenance'
  if(r.awaitPlan)return s.action==='next'?'wait':'dispatch'
  if(phaseAt(r).kind==='人工')return s.action==='next'?'wait':'approval'
  if(s.action!=='next'&&s.action!=='tool-result')return 'wait'
  if(!r.i)return 'plan'
  if(r.i===r.t.steps.length)return 'final'
  return phaseAt(r).kind==='审核'?'review':'agent'
 }
 return new StateGraph(RunState)
  .addNode('maintenance',runAgent).addEdge('maintenance',END)
  .addNode('plan',runAgent)
  .addNode('agent',runAgent)
  .addNode('review',runAgent)
  .addNode('final',runAgent)
  .addNode('dispatch',(s:any)=>{const r=structuredClone(s.run);r.error='';if(s.action==='approve'){r.awaitPlan=false;r.approved=true;return finish(r,undefined)}return finish(r,'未批准派工')})
  .addNode('approval',(s:any)=>{const r=structuredClone(s.run);r.error='';return finish(r,transition(r,{decision:s.action==='approve'?'pass':'reject',output:s.action==='approve'?'已批准以上版本的产物，仅限本次交付。':'本轮人工审批拒绝。',evidence:'本轮人工确认 · '+new Date().toISOString()}))})
  .addNode('stop',(s:any)=>{
   const r=structuredClone(s.run)
   r.error='';r.awaitPlan=false
   delete r.pendingTool
   delete r.toolContinuation
   for(const task of Object.values(r.taskState||{}) as any[])if(!['done','skipped'].includes(task.status))task.status='stopped'
   if(r.maint){
    Object.assign(r.maint,{wait:'',request:null,approval:null})
    delete r.maint.pending
    delete r.maint.recovery
    delete r.maint.fix
   }
   return finish(r,'已撤销')
  })
  .addNode('wait',(s:any)=>({run:s.run}))
  .addConditionalEdges(START,choice,{maintenance:'maintenance',plan:'plan',agent:'agent',review:'review',final:'final',approval:'approval',dispatch:'dispatch',stop:'stop',wait:'wait'})
  .addEdge('plan',END).addEdge('agent',END).addEdge('review',END).addEdge('final',END).addEdge('dispatch',END).addEdge('approval',END).addEdge('stop',END).addEdge('wait',END).compile()
}
function ioFor(relay:Relay,req:Request,key:string,secrets:any):IO{
 const send=async(path:string,body:any,headers:Record<string,string>)=>{
  const response=await relay(new Request(new URL(path,req.url),{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body),signal:req.signal}))
  const d:any=await response.json()
  if(!response.ok){
   const error:any=Error(d.error||'远程服务未成功')
   error.retryModel=path==='/api/generate'&&[408,429,500,502,503,504].includes(response.status)&&!String(d.error).includes('不安全')
   error.needsModelKey=path==='/api/generate'&&[401,402,403].includes(response.status)
   throw error
  }
  return d.result
 }
 return {
  model:async(r:any,body:any)=>{r.requests=(r.requests||0)+1;return send('/api/generate',body,{'X-DS-Key':key})},
  secret:async(m:any)=>typeof secrets[m.endpoint]==='string'?secrets[m.endpoint]:null,
  mcp:async(m:any,op:string,secret:string,name:string,args:any)=>{
   if(![GH_MCP,PW_MCP].includes(m.endpoint))throw Error('服务端仅允许已审核的只读连接。')
   if(m.endpoint===GH_MCP&&(!githubScope(m.repoScope)||!githubKey(secret)))throw Error('缺少授权仓库的只读凭证。')
   return send(m.endpoint===GH_MCP?'/api/github-mcp':'/api/mcp',{op,...(m.endpoint===GH_MCP?{repo:m.repoScope}:{}),name,args},{'X-MCP-Key':secret})
  }
 }
}
export async function runtimeApi(req:Request,env:any,relay:Relay){
 const path=new URL(req.url).pathname,db=env?.DB
 if(!db)return json({error:'服务端运行数据库暂不可用，请稍后重试。'},503)
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return json({error:'无效请求'},400)
 const raw=await req.text()
 if(raw.length>160_000)return json({error:'运行请求过大'},413)
 let d:any
 try{d=JSON.parse(raw)}catch{return json({error:'无效 JSON'},400)}
 const now=Date.now()
 if(path==='/api/runs/cloud'||path==='/api/runs/claim')return cloudSession({claim:path.endsWith('/claim'),d,now,db,sha,token,same,json})
 if(path==='/api/runs/create'){
  try{
   if(typeof d?.offline!=='boolean')throw Error('请选择运行模式')
   const t=validateTeam(d.team,d.offline)
   const text=d.offline?scenarios[t.demo].task:d.text
   if(typeof text!=='string'||!text.trim()||text.length>8500)throw Error('请填写有效交付需求')
   const library=libraryFor(t,d.library,d.offline)
   if(!d.offline)for(const a of t.steps){
    if(a.kind==='人工')continue
    if(a.skillNames.some((name:string)=>!library.skills.some((s:any)=>s.name===name&&s.body.trim())))throw Error(a.role+' 的 Skill 未配置，请补全后重新发起。')
    if(a.toolRefs.some((ref:string)=>!library.servers.some((m:any)=>m.catalog.some((c:any)=>m.name+'/'+c.name===ref))))throw Error(a.role+' 的 MCP 未连接或未声明只读权限。')
   }
   const context=!d.offline&&typeof d.context?.request==='string'&&Array.isArray(d.context?.result)?{request:d.context.request.slice(0,800),result:d.context.result.filter((x:any)=>typeof x==='string').slice(-2).map((x:string)=>x.slice(0,1400))}:undefined
   const r={context,interactive:true,taskScheduler:true,t,text,offline:d.offline,library,i:0,rework:0,history:[],valid:[],feedback:'',requests:0}
   if(t.workflow==='studio-pr-v1')initMaintenance(r,d.example,d.team.repository)
   const runnerAccess=t.workflow==='studio-pr-v1'&&!r.offline?token():undefined
   if(runnerAccess)Object.assign(r,{runnerHash:await sha(runnerAccess)})
   const snap=checkpoint(r)
   const id=crypto.randomUUID(),access=token(),hash=await sha(access)
   await db.prepare('DELETE FROM team_runs WHERE expires_at < ?').bind(now).run()
   await db.prepare('INSERT INTO team_runs(id, token_hash, snapshot, expires_at) VALUES (?, ?, ?, ?)').bind(id,hash,snap,now+TTL).run()
   return json({id,access,runnerAccess,revision:0,run:publicRun(JSON.parse(snap)),engine:'langgraph',expiresAt:now+TTL})
  }catch(e:any){return json({error:String(e?.message||'创建运行失败').slice(0,400)},400)}
 }
 if(!d||!['/api/runs/step','/api/runs/state'].includes(path)||typeof d.id!=='string'||!/^[a-f0-9-]{36}$/.test(d.id)||typeof d.access!=='string'||!/^[a-f0-9]{64}$/.test(d.access))return json({error:'无效运行标识'},400)
 const hash=await sha(d.access)
 const row=await db.prepare('SELECT * FROM team_runs WHERE id = ?').bind(d.id).first()
 const runner=!!row&&!same(row.token_hash,hash)&&same(JSON.parse(row.snapshot).runnerHash||'',hash)
 if(!row||!runner&&!same(row.token_hash,hash)||row.expires_at<now)return json({error:'运行不存在或已过期；请新建任务。'},404)
 const current=JSON.parse(row.snapshot)
 const view=()=>json({id:d.id,revision:row.revision,run:publicRun(current),executing:row.lease_until>now,engine:'langgraph',expiresAt:row.expires_at})
 if(path==='/api/runs/state')return view()
 if(runner!==(d.action==='workspace'))return json({error:'当前凭证无此操作权限'},403)
 if(!['next','approve','reject','stop','tool-result','workspace','retry-workspace'].includes(d.action)||!Number.isInteger(d.revision))return json({error:'无效操作'},400)
 // Compare-and-swap prevents repeated clicks from invoking a second model or approving a newer version.
 // The owner can replace an active lease to cancel. Late results still need the old lease to commit.
 if(d.revision!==row.revision||(row.lease_until>now&&d.action!=='stop'))return view()
 if(current.status)return view()
 if(d.action==='retry-workspace'&&(!current.error||current.maint?.wait!=='runner'))return json({error:'当前无法重试'},409)
 if(d.action==='workspace'&&current.maint?.wait!=='runner')return json({error:'未请求本地操作'},409)
 if(current.maint?.wait&&d.action==='next')return view()
 if(current.pendingTool&&d.action==='next')return view()
 if(d.action==='tool-result'){
  const result=d.toolResult,pending=current.pendingTool
  if(!pending||result?.callId!==pending.callId||typeof result.text!=='string'||!result.text.trim()||result.text.length>14080||!current.toolContinuation||current.toolContinuation.id!==pending.taskId)return json({error:'查询结果与待执行工具不匹配'},409)
  // Client reports are explicitly distinguished from server-verified responses.
  current.toolContinuation.entries.push({type:'tool',value:{text:result.text,truncated:!!result.truncated,source:'browser'}})
  delete current.pendingTool
 }
 if(d.action==='next'&&(current.awaitPlan||phaseAt(current).kind==='人工'))return view()
 if(['approve','reject'].includes(d.action)&&!current.awaitPlan&&phaseAt(current).kind!=='人工')return json({error:'当前没有待审批节点'},409)
 const key=req.headers.get('x-ds-key')||''
 if(!current.offline&&['next','tool-result'].includes(d.action)&&!/^sk-[a-zA-Z0-9_-]{12,180}$/.test(key))return json({error:'请检查模型 Key'},401)
 const secrets=Object.fromEntries(Object.entries(d.secrets||{}).filter(([k,v])=>[GH_MCP,PW_MCP].includes(k)&&typeof v==='string'&&v.length<=2048))
 const lease=crypto.randomUUID()
 const locked=await db.prepare('UPDATE team_runs SET lease_id=?,lease_until=? WHERE id=? AND revision=? AND (lease_until<=? OR ?=1)').bind(lease,now+LEASE,d.id,row.revision,now,d.action==='stop'?1:0).run()
 if(locked.meta.changes!==1)return json({error:'节点正在运行，请稍后继续。'},409)
 try{
  const graph=buildGraph(ioFor(relay,req,key,secrets),key,req.signal,d)
  const next=await graph.invoke({run:current,action:d.action},{recursionLimit:8})
  const snap=checkpoint(next.run,[key,...Object.values(secrets) as string[]])
  const saved=await db.prepare('UPDATE team_runs SET snapshot=?,revision=revision+1,lease_id=NULL,lease_until=0,expires_at=? WHERE id=? AND revision=? AND lease_id=?').bind(snap,Date.now()+TTL,d.id,row.revision,lease).run()
  if(saved.meta.changes!==1)return json({error:'运行版本已变化，请读取最新状态。'},409)
  return json({id:d.id,revision:row.revision+1,run:publicRun(JSON.parse(snap)),engine:'langgraph',expiresAt:Date.now()+TTL})
 }catch(e:any){
  await db.prepare('UPDATE team_runs SET lease_id=NULL,lease_until=0 WHERE id=? AND lease_id=?').bind(d.id,lease).run()
  return json({error:'本节点未成功保存，可从上一个服务端检查点重试。'},502)
 }
}
