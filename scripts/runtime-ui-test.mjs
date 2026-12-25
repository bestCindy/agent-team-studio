import assert from 'node:assert/strict'
import fs from 'node:fs'
const html=fs.readFileSync('studio.html','utf8')
const src=html.slice(html.indexOf('async function advanceRemote('),html.indexOf('const rooms=new Map()'))
const test=new Function('state',`
 let live=state.run
 const phaseAt=()=>({kind:'执行'}),saveRunCheckpoint=()=>{},runtimeSecrets=async()=>({})
 const runtimeFetch=async(r,path)=>path==='state'?{id:'id',revision:1,engine:'langgraph',run:{i:1}}:{id:'id',revision:2,engine:'langgraph',run:{i:3,status:'已交付'}}
 const applyRemote=(r,x)=>Object.assign(r,x.run,{serverRevision:x.revision})
 const paint13=()=>{if(live?.i===3)throw Error('Unexpected terminal render')}
 const endRun=(r,status)=>{state.end=status;live=null}
 `+src+';return advanceRemote(live)')
const state={run:{serverId:'id',serverAccess:'a',serverRevision:1,offline:false,busy:false,i:1}}
await test(state)
assert.equal(state.end,'已交付')
assert.equal(state.run.busy,false)
console.log('Client runtime finalizes terminal snapshot before rendering; no phantom next node')

// Browser authorization and disclosure: only the role's bound catalog entries
// go to the server. A requested third-party call stays on the current device.
const source=html.slice(html.indexOf('async function resolveBrowserTool('),html.indexOf('async function advanceRemote('))
const shared=html.slice(html.indexOf('/* MCP_SHARED_BEGIN */'),html.indexOf('/* MCP_SHARED_END */'))
const service={name:'Research',endpoint:'https://mcp.example.org/tools',consent:true,transport:'Streamable HTTP',catalog:[{name:'read',annotations:{readOnlyHint:true}},{name:'unbound',annotations:{readOnlyHint:true}}]}
const library={skills:[{name:'included',body:'allowed'},{name:'other',body:'private'}],servers:[service]}
const r={i:0,t:{steps:[{skillNames:['included'],toolRefs:['Research/read']}]},pendingTool:{server:service.name,endpoint:service.endpoint,name:'read',args:{topic:'a'},callId:'id'},key:'model-secret',control:new AbortController()}
let queries=0
const {resolveBrowserTool,runConfig}=new Function('library','mcpTransport',shared+
 "const phaseAt=r=>r.t.steps[r.i],vaultOp=fn=>fn(),readMcpSecret=async()=> 'mcp-secret';"+source+
 ';return {resolveBrowserTool,runConfig}')(library,async(m,op,key,name,args)=>{
  assert.equal(m,service);assert.equal(op,'call');assert.equal(key,'mcp-secret')
  assert.deepEqual(args,{topic:'a'});queries++;return {text:'result mcp-secret model-secret'}
 })
const body=runConfig(r)
assert.deepEqual(body.library.skills,[library.skills[0]])
assert.equal(body.library.servers[0].catalog.length,1)
assert(!JSON.stringify(body).includes('secret'))
assert(!JSON.stringify(await resolveBrowserTool(r)).includes('secret'))
r.pendingTool.endpoint='https://unapproved.example.org/'
await assert.rejects(()=>resolveBrowserTool(r),/未获本机授权/)
r.pendingTool.endpoint=service.endpoint;service.consent=false
await assert.rejects(()=>resolveBrowserTool(r),/未获本机授权/)
assert.equal(queries,1)
const restore=html.slice(html.indexOf('function restoreRunCheckpoints('),html.indexOf('async function resumeCheckpoint('))
const recover=new Function('localStorage','teams','let runSeq=0;const rooms=new Map(),CHECKPOINT_KEY="test";'+restore+';restoreRunCheckpoints();return rooms.get(0).runs')
const record={i:0,t:r.t,history:[],valid:[]}
const runs=recover({getItem:()=>JSON.stringify([{team:0,runs:[record,{...record,serverMode:true,expiresAt:1},{...record,serverMode:true,expiresAt:Date.now()+100000}]}])},[r.t])
assert.deepEqual(runs.map(x=>x.restorable),[false,false,true])
console.log('Browser consent, filtering, local redaction and checkpoint migration passed')
