import assert from 'node:assert/strict'
import fs from 'node:fs'
import worker from '../dist/server/index.js'
const site='https://team-studio-cc-82rx.xinycindy.chatgpt.site'
const pages='https://bestcindy.github.io'
const ui=fs.readFileSync('studio.html','utf8')
const helper=ui.slice(ui.indexOf('const STUDIO_BACKEND='),ui.indexOf('const PW_MCP='))
const endpoint=(origin)=>new Function('location',helper+';return studioApi')({origin})
assert.equal(endpoint(pages)('/api/generate'),site+'/api/generate')
assert.equal(endpoint(site)('/api/mcp'),'/api/mcp')
const req=(path,options)=>worker.fetch(new Request(site+path,options))
const pre=(path,origin,method,headers='Content-Type, X-DS-Key')=>req(path,{method:'OPTIONS',headers:{Origin:origin,'Sec-Fetch-Site':'cross-site','Access-Control-Request-Method':method,'Access-Control-Request-Headers':headers}})
for(const [path,header] of [['/api/generate','content-type,x-ds-key'],['/api/mcp','content-type,x-mcp-key']]){
 const r=await pre(path,pages,'POST',header)
 assert.equal(r.status,204)
 assert.equal(r.headers.get('Access-Control-Allow-Origin'),pages)
 assert.equal(r.headers.get('Access-Control-Allow-Credentials'),null)
 assert.equal((await pre(path,'https://attacker.example','POST')).status,403)
 assert.equal((await pre(path,pages,'DELETE')).status,403)
 assert.equal((await pre(path,pages,'POST','authorization')).status,403)
 const missing=await req(path,{method:'POST',headers:{Origin:pages,'Sec-Fetch-Site':'cross-site','Content-Type':'application/json'},body:'{}'})
 assert.equal(missing.status,400)
 assert.equal(missing.headers.get('Access-Control-Allow-Origin'),pages)
 const blocked=await req(path,{method:'POST',headers:{Origin:'https://attacker.example','Content-Type':'application/json'},body:'{}'})
 assert.equal(blocked.status,403)
 assert.equal(blocked.headers.get('Access-Control-Allow-Origin'),null)
}
let invoked=0
global.fetch=async(url,init)=>{
 invoked++
 assert.equal(url,'https://api.deepseek.com/chat/completions')
 assert.match(new Headers(init.headers).get('Authorization'),/^Bearer sk-/)
 return Response.json({choices:[{message:{content:JSON.stringify({name:'Demo'})}}]})
}
for(const origin of [site,pages]){
 const r=await req('/api/generate',{method:'POST',headers:{Origin:origin,'Sec-Fetch-Site':origin===site?'same-origin':'cross-site','Content-Type':'application/json','X-DS-Key':'sk-'+'x'.repeat(25)},body:JSON.stringify({mode:'team',text:'Demo'})})
 assert.equal(r.status,200)
 assert.deepEqual((await r.json()).result,{name:'Demo'})
 assert.equal(r.headers.get('Access-Control-Allow-Origin'),origin)
}
assert.equal(invoked,2)
const health=await req('/api/health',{headers:{Origin:pages,'Sec-Fetch-Site':'cross-site'}})
assert.equal(health.status,200)
assert.equal((await health.json()).status,'ok')
assert.equal(health.headers.get('Access-Control-Allow-Origin'),pages)
console.log('GitHub Pages exact-origin CORS, both APIs, credential-free health, invalid-origin rejection, same-origin compatibility, and mock model request passed')
