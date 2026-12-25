import assert from 'node:assert/strict'
import fs from 'node:fs'
import worker from '../dist/server/index.js'
const ui=fs.readFileSync('studio.html','utf8').split('<script>')[1].split('</script>')[0]
new Function(ui)
const validate=new Function(ui.slice(ui.indexOf('function validateDraft'),ui.indexOf('function clipStatus'))+';return validateDraft')()
const a={role:'编辑',kind:'执行',prompt:'核对',gate:'事实准确',job:'编辑',proof:'链接',out:'稿件',toolRefs:['bad'],skillNames:['写作']}
const cat={skills:['写作'],tools:[]}
const d={name:'稿件组',input:'材料',goal:'交稿',steps:[a]}
assert.deepEqual(validate(d,'agent',cat).steps[0].toolRefs,[])
d.steps.push({...a,kind:'审核',back:1});assert.throws(()=>validate(d,'team',cat));d.steps[1].back=0
assert.equal(validate(d,'team',cat).steps.length,2)
const call=(mode,key='sk-'+'x'.repeat(25))=>worker.fetch(new Request('https://example.org/api/generate',{method:'POST',headers:{'Content-Type':'application/json','X-DS-Key':key},body:JSON.stringify({mode,text:'写作'})}))
assert.equal((await call('team','bad')).status,400)
for(const status of [401,402,429,500]){global.fetch=async()=>new Response('',{status});assert.equal((await call('agent')).status,status)}
for(const [mode,result] of [['team',d],['run','文案']]){
 global.fetch=async (url,init)=>{assert.equal(url,'https://api.deepseek.com/chat/completions');assert(!init.body.includes('sk-'+'x'.repeat(25)));return Response.json({choices:[{message:{content:mode==='run'?result:JSON.stringify(result)}}]})}
 assert.deepEqual((await (await call(mode)).json()).result,result)
}
global.fetch=async()=>Response.json({choices:[{message:{content:'  '}}]})
assert.equal((await call('team')).status,502)
console.log('Tests passed')
const delta=new Function(ui.slice(ui.indexOf('function scrollDelta'),ui.indexOf('function adjustForm'))+';return scrollDelta')()
for(const h of [230,320,380,440,510])for(const offset of [0,76,142])for(const height of [45,96,120])for(const top of [-30,50,220,410]){
 const lo=offset+26,hi=offset+h-26,move=delta(top,top+height,lo,hi)
 assert(top-move>=lo&&top+height-move<=hi)
}
for(const path of ['/','/studio-v8/','/studio-v9/','/studio-v10/','/studio-v11/','/studio-v12/','/studio-v13/','/studio-v14/','/studio-v15/','/studio-v16/','/studio-v17/','/studio-v18/','/studio-v19/','/studio-v20/','/studio-v21/']){
 const response=await worker.fetch(new Request('https://example.org'+path))
 assert.match(await response.text(),/<title>Agent Team Studio<\/title>/)
}
console.log('Mobile scroll calculations and routes passed')
const paste=new Function(ui.slice(ui.indexOf('function pasteValue'),ui.indexOf("document.addEventListener('click',async e=>",ui.indexOf('function pasteValue')))+';return pasteValue')()
const input={id:'dskey',value:'',dispatchEvent(){},selectionStart:0,selectionEnd:0,maxLength:20,setRangeText(x){this.value=x}}
assert.equal(paste(input,'  sk-example-dummy-123456  '),'已粘贴')
assert.equal(input.value,'sk-example-dummy-123456')
input.id='wish';input.value=''
assert.notEqual(paste(input,'sk-example-dummy-123456'),'已粘贴')
assert.equal(input.value,'')
assert.equal(paste(input,'帮我写稿'),'已粘贴')
assert.equal(input.value,'帮我写稿')
const protect=new Function(ui.slice(ui.indexOf('async function protectKey'),ui.indexOf('async function readKey'))+';return protectKey')()
const fixture='sk-'+('example'.repeat(4))
const protectedRow=structuredClone(await protect(fixture))
assert.equal(protectedRow.key.extractable,false)
const read=new Function('keyStore',ui.slice(ui.indexOf('async function readKey'),ui.indexOf('function keyPanel'))+';return readKey')(async()=>protectedRow)
assert.equal(await read(),fixture)
console.log('Local key round-trip passed')
