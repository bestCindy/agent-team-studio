import assert from "node:assert/strict"
import fs from "node:fs"
import test from "node:test"
const html=fs.readFileSync("studio.html","utf8")
const between=(a,b)=>html.slice(html.indexOf("function "+a+"("),html.indexOf("function "+b+"("))

test('Both distribution targets include the same mobile stylesheet',async()=>{
 await import('./embed.mjs')
 await import('./build-pages.mjs')
 const css=fs.readFileSync('studio-mobile.css','utf8')
 assert.equal(fs.readFileSync('dist/pages/studio-mobile.css','utf8'),css)
 assert.match(fs.readFileSync('dist/pages/index.html','utf8'),/<link rel="stylesheet" href="studio-mobile.css">/)
 const entry=fs.readFileSync('worker/entry.generated.mjs','utf8')
 assert.ok(entry.includes(JSON.stringify('<style>'+css+'</style>').slice(1,-1)))
 const {default:worker}=await import('../dist/server/index.js')
 const site=await worker.fetch(new Request('https://test.local/'))
 assert.ok((await site.text()).includes('<style>'+css+'</style>'))
})

function phoneFixture(){
 const nodes=new Map()
 function get(id){
  if(!nodes.has(id)){
   const classes=new Set()
   nodes.set(id,{id,scrollTop:0,scrollHeight:900,clientHeight:300,
    classList:{contains:k=>classes.has(k),remove:k=>classes.delete(k),
     toggle(k,on=!classes.has(k)){if(on)classes.add(k);else classes.delete(k);return on}},
    addEventListener(name,fn){this[name]=fn},
    querySelectorAll:()=>[],querySelector:sel=>get(sel),setAttribute(k,v){this[k]=v},
    focus(){document.activeElement=this},blur(){document.activeElement=null},matches:()=>true})
  }
  return nodes.get(id)
 }
 const document=get('doc')
 document.body=get('body')
 const controls={document,window:get('window'),layout:get('layout'),get,
  room:{draft:'reply',runs:[]},navigator:{},template:{name:'Test',workflow:'studio-pr-v1',task:'input'}}
 controls.layout.matches=true
 document.body.classList.toggle('chatMode',true)
 const src=[
  html.slice(html.indexOf('function closeEdit('),html.indexOf("root.addEventListener('click',")),
  between('canOfferDemo','prepareSendStatus'),between('refreshRules','changeKind'),between('focusTask','memberTree'),
  between('showRoom','keyBadge').trimEnd().replace(/\s*async$/,''),
  between('studioConnect','studioPair'),between('studioOpinion','studioReject'),
  html.slice(html.indexOf('function paint13('),html.indexOf('let runSeq=')),
  html.slice(html.indexOf('const phoneLayout='),html.indexOf('restoreRunCheckpoints();draw();'))
 ].join('\n')
 const api=new Function('ctx',
  'const {document,window,layout,get:$,room,navigator,template}=ctx\n'+
  'const matchMedia=()=>layout,team=()=>template,teams=[template],k=0,room13=()=>room,root=$("root")\n'+
  'const tab=()=>{},arrows=()=>{},refresh=()=>{},edit=()=>{$(".body").scrollTop=0},selectMember=i=>ctx.member=i\n'+
  'const dlg=$("dlg"),modal=(title,text)=>{ctx.title=title;ctx.view=text}, E=String,studioApi=String\n'+
  'const refreshGitHubLabel=()=>{},resizeMessage=()=>{},settleForm=()=>ctx.settled=true,studioPair=()=>ctx.download=true\n'+
  'const phaseAt=()=>({role:"Owner"}),runtimeNote=()=>"",keyBadge=()=>{},paintRail=()=>{},studioStatus=()=>"desktop"\n'+
  'const welcome13=()=>"intro",thread13=()=>"progress",unchangedDemo=()=>true,toggleMode=()=>{},sendChat=demo=>ctx.demo=demo\n'+
  'let live=null,sendPending=false,rosterOpen=true\nfunction setRoster(show){ctx.open=rosterOpen=show}\n'+src+
  '\nreturn {load:r=>live=r,showRoom,paint13,phoneTools,phoneDemo,phoneDraft,goLatest,studioConnect,studioOpinion,shareSession,focusTask,refreshRules,closeEdit}')(controls)
 return {...api,ctx:controls,get}
}

test('Phone opens at the start, toggles members, preserves draft and restores the selected node',()=>{
 const {ctx,get,showRoom,phoneTools,phoneDemo,phoneDraft,goLatest,focusTask,refreshRules,closeEdit}=phoneFixture()
 showRoom()
 assert.equal(ctx.open,false)
 assert.equal(get('feed').scrollTop,0)
 assert.equal(get('chat').value,'reply')
 phoneTools()
 assert.match(ctx.view,/创建团队/)
 assert.match(ctx.view,/导出团队/)
 assert.doesNotMatch(ctx.view,/预设演示|高风险改动/)
 assert.equal(get('example').hidden,true)
 assert.equal(get('offlineSend').hidden,true)
 phoneDemo()
 assert.equal(ctx.demo,undefined)
 delete ctx.template.workflow
 showRoom();phoneTools()
 assert.equal(get('example').hidden,false)
 assert.equal(get('offlineSend').hidden,false)
 assert.match(ctx.view,/运行预设演示/)
 phoneDemo()
 assert.equal(ctx.demo,true)
 ctx.template.workflow='studio-pr-v1'
 showRoom()
 assert.equal(get('example').hidden,true)
 phoneDraft()
 assert.equal(ctx.document.activeElement,get('chat'))
 let prevented=0
 const press={isPrimary:true,button:0,target:{closest:()=>true},preventDefault:()=>prevented++}
 get('#composer .row').pointerdown(press)
 get('dlg').pointerdown(press)
 assert.equal(prevented,2)
 phoneDraft()
 assert.equal(ctx.document.activeElement,null)
 goLatest()
 assert.equal(get('feed').scrollTop,900)
 ctx.layout.matches=false;ctx.layout.change()
 assert.equal(ctx.open,true)
 ctx.layout.matches=true;ctx.document.keydown({key:'Escape'})
 assert.equal(ctx.open,false)
 focusTask(2,'work')
 assert.equal(ctx.member,2)
 get('.body').scrollTop=450
 refreshRules()
 assert.equal(get('.body').scrollTop,450)
 closeEdit()
 assert.equal(ctx.document.activeElement,get('.node.active'))
})

test('Review replaces drafting and only the scoped runner session can be transferred',async()=>{
 const {ctx,get,load,paint13,phoneTools,studioConnect,studioOpinion,shareSession}=phoneFixture()
 const run={serverId:'abc',runnerAccess:'runner',key:'unrelated',maint:{wait:'pr'},
  taskGraph:[{node:0,id:'ui'}],t:{steps:[{role:'前端工程师'}]}}
 load(run)
 ctx.room.runs=[run]
 paint13(true)
 assert.equal(get('nextDraft').hidden,true)
 assert.match(get('attention').innerHTML,/查看 PR 并处理/)
 studioOpinion()
 assert.match(ctx.view,/前端工程师/)
 assert.match(ctx.view,/发回修改/)
 phoneTools()
 assert.doesNotMatch(ctx.view,/创建团队/)
 ctx.layout.matches=false
 paint13()
 assert.equal(get('attention').innerHTML,'desktop')
 ctx.layout.matches=true
 shareSession()
 assert.ok(ctx.download)
 ctx.download=false
 ctx.navigator.canShare=()=>true
 ctx.navigator.share=async d=>{ctx.file=d.files[0]}
 studioConnect()
 assert.match(ctx.view,/传到自己的电脑/)
 shareSession()
 assert.deepEqual(JSON.parse(await ctx.file.text()),{id:'abc',access:'runner'})
 ctx.navigator.share=async()=>{throw {name:'AbortError'}}
 shareSession()
 await Promise.resolve()
 assert.equal(ctx.download,false)
 run.offline=true
 shareSession()
 assert.equal(ctx.download,false)
})

test('Keyboard viewport leaves the edit field between both fixed actions',()=>{
 const styles={},classes={}
 const pane={tagName:'DIALOG',scrollTop:0,getBoundingClientRect:()=>({top:86,bottom:418}),
  querySelector:s=>({offsetHeight:s==='.prFooter'?50:44})}
 const field={id:'opinion',matches:()=>true,closest:()=>pane,
  getBoundingClientRect:()=>({top:335,bottom:410})}
 const document={activeElement:field,documentElement:{
  style:{setProperty:(k,v)=>styles[k]=v},classList:{toggle:(k,v)=>classes[k]=v}}}
 const adjust=new Function('document','window','touchLayout',
  'let viewFrame\n'+between('scrollDelta','planForm')+'return adjustForm')(document,
  {visualViewport:{height:332,offsetTop:86}},{matches:true})
 adjust()
 assert.equal(styles['--vt'],'86px')
 assert.equal(styles['--vh'],'332px')
 assert.equal(pane.scrollTop,54)
 assert.deepEqual(classes,{typing:true,composing:false})
 field.id='chat'
 field.closest=()=>null
 adjust()
 assert.equal(classes.composing,true)
 document.activeElement=null
 adjust()
 assert.deepEqual(classes,{typing:false,composing:false})
})

test('Mobile review shows the checked diff, keeps demo approval distinct and blocks stale approval',()=>{
 const ui={reviseMobile:{},approveMobile:{}}
 const events=[]
 const dlg={open:false,close(){this.open=false}}
 const run={serverRevision:1,offline:true,valid:{1:{output:'feature'},11:{output:'8/8'},12:{output:'passed'}},
  maint:{wait:'pr',tree:'abc',round:1,base:'main',repo:'owner/repo',unit:{detail:'unit'},
   e2e:{detail:'browser'},pr:{title:'fix',body:'description'},diff:'-before\n+<script>\n plain\n'}}
 const render=new Function('live','$','E','dlg','modal','studioOpinion','studioApprove',
  between('prettyDiff','shareSession')+'return phoneReview')(run,id=>ui[id],
   s=>String(s).replaceAll('<','&lt;'),dlg,(title,body)=>{dlg.open=true;ui.title=title;ui.body=body},
   ()=>events.push('change'),()=>events.push('approve'))
 render()
 assert.match(ui.title,/模拟 PR/)
 assert.match(ui.body,/模拟批准/)
 assert.match(ui.body,/class="removed">-before/)
 assert.match(ui.body,/class="added">\+&lt;script>/)
 assert.doesNotMatch(ui.body,/<script>/)
 assert.match(ui.body,/8\/8/)
 run.serverRevision++
 ui.approveMobile.onclick()
 assert.deepEqual(events,[])
 run.offline=false
 render()
 assert.match(ui.body,/批准提交并创建 PR/)
 ui.reviseMobile.onclick()
 assert.deepEqual(events,['change'])
 run.maint.wait='scope'
 render()
 assert.match(ui.body,/feature/)
 assert.doesNotMatch(ui.body,/批准提交/)
 ui.approveMobile.onclick()
 ui.approveMobile.onclick()
 assert.deepEqual(events,['change','approve'])
 run.maint.wait='runner'
 render()
 assert.equal(dlg.open,false)
})
