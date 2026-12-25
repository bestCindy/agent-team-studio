import assert from 'node:assert/strict'
import fs from 'node:fs'
const html=fs.readFileSync('studio.html','utf8')
const ui=html.split('<script>')[1].split('</script>')[0]
new Function(ui)
assert.doesNotMatch(html,/id="mcpBtn"|openPromptwatch\(|mcpBindGeo\(/)
const piece=(start,end)=>ui.slice(ui.indexOf(start),ui.indexOf(end,ui.indexOf(start)))
const elements={}
const nodes=[{role:'Visibility',mcpRole:'visibility',mcpRequired:'promptwatch',skillNames:[],toolRefs:[]},{role:'Competitors',mcpRole:'competitor',mcpRequired:'promptwatch',skillNames:[],toolRefs:[]}];
const service={name:'PW',endpoint:'https://server.promptwatch.com/mcp',consent:true,transport:'Streamable HTTP',catalog:[{name:'list_projects'},{name:'get_visibility_timeseries'},{name:'get_top_competitors'}]}
const library={servers:[service]}
const test=new Function('nodes','library','elements',piece('const PW_MCP=','function mcpAllowed')+piece('function panel(a){','\nlet cat=')+piece('function mcpRecommendNode(i){','function reauthMcpNode()')+piece('function ensureNodeTools(','function start13(')+piece('function applyCap(){','function errorCap(')+`
let live=null,binding=true,cat=1,idx=0,picked=[]
const steps=()=>nodes,E=x=>String(x),$=id=>elements[id]??=( {} ),listing=()=>{},dlg={close(){}},draw=()=>{}
return {panel,ensureNodeTools,applyCap,mcpRecommendNode,setIdx:i=>{idx=i;picked=[...nodes[i].toolRefs]},getPicked:()=>picked}
`)(nodes,library,elements)
assert.match(test.panel(nodes[0]),/本节点的能力/)
assert.match(test.panel(nodes[0]),/pick\(0\)/)
assert.match(test.panel(nodes[0]),/pick\(1\)/)
assert.equal(test.ensureNodeTools(),false)
test.mcpRecommendNode(0)
assert.deepEqual(test.getPicked(),['PW/list_projects','PW/get_visibility_timeseries'])
assert.deepEqual(nodes[0].toolRefs,[])
test.applyCap()
assert.deepEqual(nodes[1].toolRefs,[])
assert.equal(test.ensureNodeTools(),false)
assert.match(elements.attention.innerHTML,/Competitors/)
test.setIdx(1)
test.mcpRecommendNode(0)
test.applyCap()
assert.deepEqual(nodes[1].toolRefs,['PW/list_projects','PW/get_top_competitors'])
assert.deepEqual(nodes[0].toolRefs,['PW/list_projects','PW/get_visibility_timeseries'])
assert.equal(test.ensureNodeTools(),true)
console.log('Node-scoped configuration, explicit confirmation, isolated recommended tools, missing-tool routing passed')
