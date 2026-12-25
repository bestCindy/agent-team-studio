import fs from 'node:fs'
import assert from 'node:assert/strict'
const source=fs.readFileSync('studio.html','utf8')
function block(a,b){
 const start=source.indexOf(a),end=source.indexOf(b,start)
 assert(start>=0&&end>start)
 return source.slice(start,end)
}
const draft='请分析本周转化 <b>1.5%</b>'
const room={draft,runs:[]}
const els={confirmSend:null,chat:{value:draft,blur(){}},feed:{},attention:{},send:{},offlineSend:{}}
const dialog=Object.assign(new EventTarget(),{
 open:false,close(){this.open=false;this.dispatchEvent(new Event('close'))}
})
const calls=[]
const sampleKey='sk-'+'fixture'.repeat(3)
let response=async()=>{throw new TypeError('network')}
const session=new Function('room','els','dlg','readKey','advance','confirm',`
let k=1,live=null
const $=id=>els[id],team=()=>({name:'测试团队',steps:[]}),room13=()=>room
const E=x=>x.replaceAll('<','&lt;'),modal=(title,html)=>{
 dlg.open=true;dlg.title=title;dlg.html=html;els.confirmSend={isConnected:true}
}
const vaultOp=f=>f(),check=()=>true,ensureNodeTools=()=>true,touchLayout={matches:true}
const paint13=()=>{},setRoster=()=>{},saveRunCheckpoint=()=>{},resizeMessage=()=>{}
function advanceRemote(r){advance(r)}
`+block('function sendDisclosure(','function settings13(')+block('let runSeq=0,sendPending=false','function openRequiredTools(')+block('function restoreUnsent(','async function retry13(')+
';return {sendChat,restoreUnsent,getLive:()=>live}')(room,els,dialog,async()=>sampleKey,r=>calls.push(r),()=>{throw Error('native dialog unavailable')})
await session.sendChat(false)
assert(dialog.open);assert.equal(calls.length,0)
assert.equal(dialog.title,'确认发送')
assert(!dialog.html.includes(sampleKey));assert(!dialog.html.includes('<b>1.5%'))
dialog.close()
assert.equal(els.chat.value,draft);assert.match(els.attention.textContent,/取消/)
assert.equal(calls.length,0)
await session.sendChat(false)
els.chat.value='输入法改变了内容'
els.confirmSend.onclick()
assert.equal(calls.length,0);assert.match(els.attention.textContent,/已改变/)
els.chat.value=draft
await session.sendChat(false)
const accept=els.confirmSend.onclick
accept();accept()
assert.equal(calls.length,1);assert.equal(calls[0].text,draft)
assert.equal(calls[0].key,sampleKey);assert.equal(els.chat.value,'')
const runtime=new Function('studioApi','fetch',block('async function runtimeFetch(','function applyRemote(')+';return runtimeFetch')(x=>x,(...a)=>response(...a))
await assert.rejects(runtime(calls[0],'create',{}),/网络/)
session.restoreUnsent(calls[0],'网络不可用')
assert.equal(session.getLive(),null);assert.equal(room.runs.length,0)
assert.equal(calls[0].key,'');assert.equal(els.chat.value,draft)
assert.match(els.attention.textContent,/发送失败/)
await session.sendChat(false)
els.confirmSend.onclick()
assert.equal(calls.length,2)
response=async(url,options)=>{
 assert.equal(url,'/api/runs/create')
 assert(!options.headers['X-DS-Key'])
 return Response.json({id:'test'})
}
assert.deepEqual(await runtime(calls[1],'create',{}),{id:'test'})
assert.doesNotMatch(block('function start13(','async function retry13('),/\bconfirm\(/)
console.log('Verified saved-key send, cancel, draft changes, single dispatch, create failure and resend without native dialogs')
