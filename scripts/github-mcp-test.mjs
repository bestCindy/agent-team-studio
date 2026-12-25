import {fixture} from './runtime-fixture.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
const ui=fs.readFileSync('studio.html','utf8').split('<script>')[1].split('</script>')[0]
const shared=ui.slice(ui.indexOf('/* MCP_SHARED_BEGIN */'),ui.indexOf('/* MCP_SHARED_END */'))
const endpoint='https://api.githubcopilot.com/mcp/readonly',key='github_pat_'+'a'.repeat(45),repo='demo-owner/demo-repository'
const schema={type:'object',properties:{owner:{type:'string'},repo:{type:'string'},path:{type:'string'}},required:['owner','repo','path']}
const tools=[{name:'get_file_contents',inputSchema:schema},{name:'list_commits',inputSchema:{type:'object',properties:{owner:{type:'string'},repo:{type:'string'}}}},{name:'create_or_update_file',inputSchema:schema,annotations:{readOnlyHint:true}},{name:'push_files',inputSchema:schema,annotations:{readOnlyHint:true}},{name:'get_commit',inputSchema:schema,annotations:{destructiveHint:true}}]
let calls=[]
global.fetch=async(url,init)=>{
 assert.equal(url,endpoint)
 assert.equal(init.headers.Authorization,'Bearer '+key)
 assert.equal(init.headers['X-MCP-Readonly'],'true')
 assert(!init.body.includes(key))
 const {method,id,params}=JSON.parse(init.body)
 if(method==='notifications/initialized')return new Response(null,{status:202})
 if(method==='tools/call'){
  assert.equal(params.name,'get_file_contents')
  assert.equal(params.arguments.owner,'demo-owner')
  assert.equal(params.arguments.repo,'demo-repository')
  calls.push(params.arguments.path)
 }
 return Response.json({jsonrpc:'2.0',id,result:method==='initialize'?{protocolVersion:'2025-11-25',capabilities:{tools:{}}}:method==='tools/list'?{tools}:{structuredContent:{data:'taskReady sample',secret:key}}})
}
const relay=body=>worker.fetch(new Request('https://local/api/github-mcp',{method:'POST',headers:{'Content-Type':'application/json','X-MCP-Key':key},body:JSON.stringify(body)}))
let res=await relay({op:'discover',repo})
assert.equal(res.status,200)
const catalog=(await res.json()).result
assert.deepEqual(catalog.tools.map(t=>t.name),['get_file_contents','list_commits'])
assert.deepEqual(calls,['/'])
const args={owner:'demo-owner',repo:'demo-repository',path:'scripts/task-scheduler-test.mjs'}
for(const name of ['push_files','create_or_update_file','create_pull_request','create_branch'])assert.equal((await relay({op:'call',repo,name,args})).status,403)
assert.equal((await relay({op:'call',repo,name:'get_file_contents',args:{...args,repo:'other'}})).status,403)
assert.equal((await relay({op:'call',repo,name:'get_file_contents',args:{...args,path:'.env'}})).status,403)
assert.equal((await relay({op:'discover',repo,endpoint:'https://other.example'})).status,400)
assert.deepEqual(calls,['/'])
res=await relay({op:'call',repo,name:'get_file_contents',args})
assert.equal(res.status,200)
const result=await res.json()
assert.match(result.result.text,/taskReady/)
assert(!result.result.text.includes(key))
const service={name:'GitHub',endpoint,repoScope:repo,transport:'Streamable HTTP',catalog:catalog.tools,consent:true}
const {teams,requestStep,sampleStep,unchangedDemo}=fixture(service,key,async(m,op,secret,name,params)=>{assert.equal(op,'call');assert.equal(secret,key);assert.equal(name,'get_file_contents');return {text:'{"file":"test.mjs","contents":"sample"}',truncated:false}})
const t=teams.find(t=>t.demo===1)
assert.match(t.task,/Agent Team Studio/)
assert.match(t.goal,/只读/)
assert.equal(t.steps[1].mcpRequired,'github')
assert(unchangedDemo(t))
assert.match(sampleStep({t,i:1,rework:0}).output,/taskReady/)
assert.doesNotMatch(sampleStep({t,i:1,rework:0}).output,/"skipped"/)
assert.match(sampleStep({t,i:1,rework:1}).output,/"skipped"/)
assert.match(sampleStep({t,i:5,rework:1}).output,/未创建 PR/)
t.steps[1].toolRefs=['GitHub/get_file_contents']
assert(unchangedDemo(t),'binding GitHub does not disable offline demo')
const r={t,i:1,text:'仓库分析',key:'sk-'+'x'.repeat(24),requests:0,control:new AbortController(),history:[],valid:[],feedback:''}
let n=0
global.fetch=async(path,params)=>{
 assert.equal(path,'/api/generate')
 assert(!params.body.includes(key))
 const request=JSON.parse(params.body)
 assert.equal(request.mode,'mcp-step')
 assert.match(request.role.prompt,/demo-owner\/demo-repository/)
 const body=JSON.parse(request.text)
 if(n++===0)return Response.json({result:{call:{id:'GitHub/get_file_contents',arguments:args}}})
 assert.match(body.observations[0].result,/test.mjs/)
 return Response.json({result:{output:'补丁草案',decision:'pass',evidence:'实际文件来源'}})
}
assert.match((await requestStep(r)).evidence,/实际 MCP 查询/)
global.fetch=async()=>Response.json({result:{output:'无查询',decision:'pass',evidence:'claimed'}})
await assert.rejects(()=>requestStep(r),/缺少该角色所需的实际查询证据/)
console.log('GitHub readonly relay: pinned upstream, scoped repo, root verification, forbidden mutation/secret/cross-repo paths, token redaction and node evidence passed (mock)')

// Guard must reject standalone tokens but not a source file named task-scheduler-test.mjs.
const guardCode=ui.slice(ui.indexOf('function start13('),ui.indexOf('async function retry13(')).match(/if\(!text\|\|(.*)\.test\(text\)\)/)[1]
const guard=new Function('return '+guardCode)()
assert(!guard.test('检查 scripts/task-scheduler-test.mjs'))
assert(!guard.test(t.task))
assert(guard.test('key: '+key))
assert(guard.test('key: sk-'+'x'.repeat(24)))
console.log('Credential guard accepts task-scheduler filename and blocks standalone keys')
