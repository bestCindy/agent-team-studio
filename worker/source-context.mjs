import {collectEditor} from './editor.mjs'
// Only ask the connected runner for excerpts from its own checkout. Anchors
// are hints, never replacement text or line numbers from a different revision.
const html='studio.html',mobile='studio-mobile.css'
const anchor=find=>({path:html,find})
const header=anchor('<header')
const palette=anchor('--sidebar:')
const startup=anchor('restoreRunCheckpoints();draw()')
const menu=anchor('function phoneTools(')
const phone={path:mobile}
const layoutTest={path:'scripts/phone-layout-test.mjs'}
const pages={path:'scripts/build-pages.mjs'}
const key=q=>JSON.stringify([q.path,q.line||1,q.find||''])
const topics=[
 [/主题|暗色|深色|夜间|配色|theme|dark\s*mode|color.scheme/i,[header,palette,startup,menu,phone,layoutTest]],
 [/发送|提交失败|sendChat|输入框/i,[anchor('function sendChat('),anchor('function sendFailure('),{path:'scripts/send-chat-test.mjs'}]],
 [/团队设置|GitHub|仓库绑定|teamSettings/i,[anchor('function teamSettings('),anchor('function storedGitHub('),{path:'scripts/team-settings-test.mjs'}]],
 [/手机|移动端|导航栏|工具栏|mobile|toolbar/i,[header,menu,phone,layoutTest]],
 [/重试|恢复|执行受阻|暂停|recovery/i,[anchor('function recoveryNotice('),anchor('function advanceRemote('),anchor('function retry13(')]]
]
function hints(text){
 const result=[]
 for(const [,path,line] of text.matchAll(/(?:^|[^\w./-])([\w./-]+\.(?:html|css|[cm]?[jt]sx?))(?::|#L)([1-9]\d{0,5})/g))result.push({path,line:Number(line)})
 for(const [,name,call] of text.matchAll(/\bfunction\s+([a-zA-Z_$][\w$]{1,64})|\b([a-zA-Z_$][\w$]{1,64})\(\)/g)){
  result.push(anchor('function '+(name||call)+'('))
 }
 return result
}
function relevant(text){
 return topics.filter(([pattern])=>pattern.test(text)).flatMap(([,targets])=>targets)
}
function prioritize(source,targets){
 // Two overlapping excerpts can contain the same anchor. Reserve only
 // one slot per target so another target cannot be crowded out.
 const kept=new Set(targets.map(q=>source.find(s=>matches(s,q))))
 return source.sort((a,b)=>Number(kept.has(a))-Number(kept.has(b)))
}
function matches(s,q){
 return s.path===q.path&&s.text&&(q.find?s.text.includes(q.find):s.line===(q.line||1))
}
function select(m,candidates,tried,limit){
 const available=new Set(m.files),seen=new Set(tried),reads=[]
 for(const q of candidates){
  if(!available.has(q.path)||q.path==='test.mjs'||q.path==='scripts/test.mjs'||seen.has(key(q))||m.source.some(s=>matches(s,q)))continue
  reads.push(q);seen.add(key(q))
  if(reads.length===limit)break
 }
 return reads
}
function task(r,i){
 return [r.text,r.taskGraph?.find(q=>q.node===i)?.task,r.feedback,...(r.maint.scopeAnswers||[]).map(a=>a.answer)].join(' ')
}
export function frontendReads(r){
 const text=task(r,8)
 const m=r.maint
 collectEditor(m,m.source)
 const targets=select({files:m.files,source:[]},[...relevant(text),...hints(text),header,palette,startup,phone,pages,menu],[],6)
 // Keep already matched targets at the end of the cache during an upgrade.
 prioritize(m.source,targets)
 return targets.filter(q=>!m.source.some(s=>matches(s,q)))
}
export function sourceRecovery(r,i,reason){
 const m=r.maint,stamp=[i,m.head,m.tree,m.round].join('/')
 const state=m.sourceRetry?.stamp===stamp?m.sourceRetry:{stamp,attempt:0,tried:[]}
 const text=task(r,i)
 const named=m.files.filter(p=>p!==html&&reason.includes(p)).map(path=>({path}))
 const candidates=[...hints(reason),...named,...relevant(reason),...hints(text),...relevant(text)]
 if(i===8||reason.includes(html))candidates.push(pages,menu,header,palette,startup,phone,layoutTest,anchor('function draw('),anchor('function showRoom('),anchor('function syncPhoneView('),anchor('const $=s=>'),{path:'scripts/embed.mjs'})
 const reads=select(m,candidates,state.tried,3)
 if(!reads.length&&!state.attempt)return []
 if(state.attempt>=2||m.reads>=8||!reads.length){
  const recent=m.source.filter(s=>s.text).map(s=>s.path+(s.line?' 第 '+s.line+' 行起':'')).slice(-3).join('、')
  throw Error('自动补读已停止。'+(recent?'最近读到 '+recent+'。':'本轮未获取可用片段。')+'工程师仍无法确定修改位置，未执行本次写入。')
 }
 m.sourceRetry={stamp,attempt:state.attempt+1,tried:state.tried.concat(reads.map(key))}
 return reads
}

// A failed search must not evict a successful read. Return misses separately
// so the model can adjust its query without treating an empty excerpt as code.
export function rememberSources(r,reads,source){
 const m=r.maint
 if(r.i===8)collectEditor(m,[...m.source,...source])
 const hits=new Map(),misses=[]
 const previous=r.i===8&&source.some(item=>item.text)?prioritize(m.source,relevant(task(r,8)).slice(0,3)):m.source
 for(const item of [...previous,...source]){
  if(!item.text)continue
  const id=JSON.stringify([item.path,item.line])
  // Adjacent line requests often return almost the same 5,200 characters.
  // Collapse only verified overlaps; retain both ends of the requested code.
  let merged=item
  for(const [other,prior] of hits){
   if(prior.path!==item.path||!prior.line||!item.line)continue
   const [first,last]=prior.line<item.line?[prior,item]:[item,prior]
   const offset=last.line-first.line
   if(!offset||offset>5)continue
   const prefix=first.text.split('\n',offset).join('\n')+'\n'
   const tail=first.text.slice(prefix.length)
   if(tail.length<256||!last.text.startsWith(tail)||prefix.length+last.text.length>6500)continue
   hits.delete(other)
   merged={...first,text:prefix+last.text}
   break
  }
  hits.delete(id);hits.set(JSON.stringify([item.path,merged.line]),merged)
 }
 source.forEach((item,i)=>{
  if(!item.text)misses.push({path:item.path,find:reads[i]?.find,error:item.error||'该范围没有内容'})
 })
 m.source=[...hits.values()].slice(-6)
 m.readErrors=misses.slice(-6)
}
