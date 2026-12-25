import fs from 'node:fs'
import assert from 'node:assert/strict'
const ui=fs.readFileSync('studio.html','utf8').split('<script>')[1].split('</script>')[0]
const src=ui.slice(ui.indexOf('let runSeq=0,sendPending=false'),ui.indexOf('function openRequiredTools('))
const helpers=new Function('state','els',`
let live=null,k=0
const team=()=>({name:'Team'}),unchangedDemo=()=>true
const $=id=>els[id],dlg={open:false}
const ensureNodeTools=show=>{state.dialog=show;return state.tools}
const vaultOp=fn=>{state.reads++;return state.keyPromise}
const readKey=()=>{}
const start13=(offline,key)=>{state.started.push([offline,key])}
const settings13=go=>{state.settings=go}
const endRun=()=>{}
`+src+';return {sendChat,getPending:()=>sendPending}') 
const els={chat:{value:'',focus(){},blur(){}},attention:{},send:{},offlineSend:{}}
const state={tools:false,reads:0,started:[],keyPromise:Promise.resolve(''),dialog:false}
const {sendChat,getPending}=helpers(state,els)
await sendChat(false)
assert.match(els.attention.textContent,/请先输入/)
els.chat.value='仓库审查'
await sendChat(false)
assert.equal(state.dialog,true)
assert.equal(state.reads,0)
assert.deepEqual(state.started,[])
await sendChat(true)
assert.deepEqual(state.started,[[true,'']])
state.tools=true
await sendChat(false)
assert.equal(state.settings,true)
assert.equal(els.chat.value,'仓库审查')
let release
state.keyPromise=new Promise(resolve=>{release=resolve})
let pending=sendChat(false)
assert.equal(getPending(),true)
assert.equal(els.send.disabled,true)
assert.match(els.send.textContent,/准备中/)
await sendChat(false) // duplicate click ignored
release('sk-'+'a'.repeat(24))
await pending
assert.equal(getPending(),false)
assert.equal(els.send.disabled,false)
assert.equal(state.started.length,2)
assert.equal(state.started[1][0],false)
assert.equal(state.reads,2)
console.log('Send flow: empty input, missing MCP dialog, offline alternative, key prompt, pending indication and duplicate suppression passed')
