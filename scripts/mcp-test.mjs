import {fixture} from './runtime-fixture.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import worker from '../dist/server/index.js'
const ui=fs.readFileSync('studio.html','utf8').split('<script>')[1].split('</script>')[0]
const shared=ui.slice(ui.indexOf('/* MCP_SHARED_BEGIN */'),ui.indexOf('/* MCP_SHARED_END */'))
const endpoint='https://server.promptwatch.com/mcp',key='mock-project-key-123456'
const schema={type:'object',properties:{project:{type:'string'}},required:['project']}
const metrics=['listProjects','getVisibilityTimeSeries','getTopCompetitors']
const tools=[...metrics.map(name=>({name,inputSchema:schema,description:'Read metrics'})),{name:'deleteProject',inputSchema:schema},{name:'getCitations',inputSchema:schema,annotations:{destructiveHint:true}}]
let called=[]
global.fetch=async(url,init)=>{
 assert.equal(url,endpoint);assert.equal(init.headers.Authorization,'Bearer '+key)
 const {method,id,params}=JSON.parse(init.body)
 assert(!init.body.includes(key))
 called.push(method)
 if(method==='notifications/initialized'){assert.equal(init.headers['Mcp-Session-Id'],'test-session');return new Response(null,{status:202})}
 const result=method==='initialize'?{protocolVersion:'2025-11-25',capabilities:{tools:{}}}:method==='tools/list'?{tools}:method==='tools/call'?(assert(metrics.includes(params.name)),{structuredContent:{visibility:24,domain:'example.com',credential:key}}):null
 if(method==='tools/call')return new Response('event: message\ndata: '+JSON.stringify({jsonrpc:'2.0',id,result})+'\n\n',{headers:{'Content-Type':'text/event-stream'}})
 return Response.json({jsonrpc:'2.0',id,result},{headers:{'Mcp-Session-Id':'test-session'}})
}
const relay=body=>worker.fetch(new Request('https://site.example/api/mcp',{method:'POST',headers:{'Content-Type':'application/json','X-MCP-Key':key},body:JSON.stringify(body)}))
let response=await relay({op:'discover'})
assert.equal(response.status,200)
const {result:catalog}=await response.json()
assert.deepEqual(catalog.tools.map(x=>x.name),metrics)
assert.equal((await relay({op:'call',name:'deleteProject',args:{}})).status,403)
assert.equal((await relay({op:'discover',endpoint:'https://attacker.invalid/mcp'})).status,400)
response=await relay({op:'call',name:'getVisibilityTimeSeries',args:{project:'mock'}})
assert.equal(response.status,200)
const result=(await response.json()).result
assert.match(result.text,/24/)
assert(!result.text.includes(key))
assert(called.includes('tools/call'))
const {mcpAllowed,publicMcpUrl}=new Function(shared+';return {mcpAllowed,publicMcpUrl}')()
assert.equal(mcpAllowed({name:'read',annotations:{readOnlyHint:true}},'https://third.example/mcp'),true)
assert.equal(mcpAllowed({name:'write'},'https://third.example/mcp'),false)
assert.throws(()=>publicMcpUrl('http://localhost:8000/mcp'))
assert.throws(()=>publicMcpUrl('https://192.168.1.1/mcp'))
const server={name:'Promptwatch',endpoint,transport:'Streamable HTTP',catalog:catalog.tools,consent:true}
const {teams,requestStep,transition}=fixture(server,key,async(m,operation,secret,name,args)=>{assert.equal(secret,key);assert.equal(operation,'call');assert.equal(name,'getVisibilityTimeSeries');return {text:'{"visibility":24}',truncated:false}})
const t=teams.find(t=>t.demo===3)
t.steps[1].toolRefs=['Promptwatch/getVisibilityTimeSeries']
const r={t,i:1,text:'分析 mock 项目',requests:0,key:'sk-'+'x'.repeat(30),control:new AbortController(),history:[],valid:[{name:'协调人',output:'项目 mock',evidence:'范围'}],feedback:''}
let n=0
global.fetch=async (path,init)=>{
 assert.equal(path,'/api/generate')
 assert(!init.body.includes(key))
 const d=JSON.parse(init.body);assert.equal(d.mode,'mcp-step')
 const content=JSON.parse(d.text)
 if(n++===0){assert.equal(content.observations.length,0);return Response.json({result:{call:{id:'Promptwatch/getVisibilityTimeSeries',arguments:{project:'mock'}}}})}
 assert.match(content.observations[0].result,/24/)
 return Response.json({result:{decision:'pass',output:'24%',evidence:'真实 mock 查询'}})
}
const x=await requestStep(r)
assert.equal(r.mcpCount,1)
assert.equal(r.activeToolEvents[0].status,'done')
assert.match(x.evidence,/实际 MCP 查询/)
transition(r,x)
assert.equal(r.history[0].tools[0].status,'done')
assert.equal(r.i,2)
await assert.rejects(()=>requestStep(r),/需要真实 MCP 数据/)
r.i=1
global.fetch=async()=>Response.json({result:{decision:'pass',output:'24%',evidence:'claimed'}})
await assert.rejects(()=>requestStep(r),/缺少该角色所需的实际查询证据/)
global.fetch=async()=>Response.json({result:{call:{id:'Promptwatch/deleteProject',arguments:{}}}})
await assert.rejects(()=>requestStep(r),/未绑定的工具/)
console.log('MCP discover, SSE call, credential redaction, pinned relay, read-only filters, runtime observations, required evidence and unknown-tool rejection passed (mock fixtures)')
