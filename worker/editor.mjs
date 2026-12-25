// A small set of optional insertion points for the Studio UI. Discover them
// from returned source, not from the deployed bundle. The runner still checks
// uniqueness and the expected tree, just as for a normal replacement.
const html='studio.html'
const points=[
 ['toolbar','<div class="toolbarActions">','after','桌面工具栏内部，插入按钮 HTML'],
 ['phoneMenu',"['团队设置','teamSettings()'],",'after','手机菜单数组，插入 [标题,函数调用字符串] 和逗号'],
 ['styles','</style>','before','样式表末尾，插入 CSS'],
 ['startup','restoreRunCheckpoints();draw()','before','页面初始化前，插入 JS 函数和调用']
]
const version=m=>[m.head,m.tree,m.round].join('/')
export function editorContext(m){
 return m.editor?.version===version(m)?m.editor:undefined
}
export function collectEditor(m,sources){
 const context=editorContext(m)||{version:version(m),sites:{},references:{}}
 for(const s of sources){
  if(!s.text||!m.files.includes(s.path))continue
  if(s.path==='studio-mobile.css'){
   const at=s.text.indexOf('header .toolbarActions')
   if(at>=0)context.references.mobile=s.text.slice(at,at+280)
   continue
  }
  if(s.path!==html)continue
  const variables=s.text.match(/:root\s*\{[^{}]{0,700}--sidebar:[^{}]{0,700}\}/)
  if(variables)context.references.palette=variables[0]
  for(const [name,match,position,usage] of points){
   const at=s.text.indexOf(match)
   if(at<0)continue
   const line=(s.line||1)+s.text.slice(0,at).split('\n').length-1
   context.sites[name]={path:html,line,position,match,usage,context:s.text.slice(Math.max(0,at-70),at+match.length+130)}
  }
 }
 if(Object.keys(context.sites).length||Object.keys(context.references).length)m.editor=context
}
export function translateEdit(m,edit){
 if(edit?.site===undefined)return edit
 const context=editorContext(m)
 const site=typeof edit.site==='string'&&context&&Object.hasOwn(context.sites,edit.site)&&context.sites[edit.site]
 if(!site||typeof edit.insert!=='string'||!edit.insert.trim()||edit.before!==undefined||edit.after!==undefined||edit.path!==undefined&&edit.path!==site.path)throw Error('文件修改格式错误。请使用当前工作副本中已定位的 site 和非空 insert。')
 const before=site.match
 const after=site.position==='after'?before+edit.insert:edit.insert+'\n'+before
 return {path:site.path,before,after}
}

// Recover a single frontend generation only. Do not replay tools or a parallel
// batch, transform a blocked reply into a pass, or authorize any writes here.
export function preparePatch(r,answers,reads){
 const m=r.maint,context=editorContext(m)
 if(!context||answers.length!==1||answers[0].i!==8||r.t.steps[8].toolRefs.length)return false
 const {x}=answers[0]
 const sourceBlock=(m.sourceRetry?.stamp==='8/'+context.version||m.reads>=8)&&x.decision==='blocked'&&/源码|代码片段|文件内容|定位|source code|studio\.html/i.test([x.feedback,x.output].join(' '))
 const repeated=reads.length&&reads.every(q=>q?.path===html&&q.find&&(!q.line||q.line===1)&&Object.values(context.sites).some(s=>s.match.includes(q.find)))
 if(!sourceBlock&&!repeated&&!(reads.length&&m.reads>=8))return false
 if(!/主题|深色|暗色|夜间|导航栏|工具栏|手机菜单|配色|theme|dark\s*mode|toolbar/i.test([r.text,r.taskGraph?.find(q=>q.node===8)?.task,...(m.scopeAnswers||[]).map(a=>a.answer)].join(' ')))return false
 if(!context.sites.toolbar||!context.sites.styles||!context.sites.startup||!context.sites.phoneMenu)return false
 if(context.draftOnly)throw Error('已定位桌面工具栏、手机菜单、样式表和启动脚本，但前端工程师仍未返回可用修改。本轮未写入文件。')
 context.draftOnly=true
 return true
}
