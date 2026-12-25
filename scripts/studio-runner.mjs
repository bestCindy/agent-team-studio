// Run in a local project or a short-lived GitHub Actions job. Only operator-supplied commands run in the disposable test checkout.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {spawnSync,execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {createInterface} from 'node:readline/promises'
const studio='https://team-studio-cc-82rx.xinycindy.chatgpt.site'
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:4000000})
const check=(b,msg)=>{if(!b)throw Error(msg)}
const secret=/(?:sk-[\w-]{15,}|github_pat_[\w-]{18,}|gh[pousr]_[\w-]{18,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/
const safePath=p=>typeof p==='string'&&p.length<240&&/^(?:[a-zA-Z0-9_-][\w.-]*\/)*[a-zA-Z0-9_-][\w.-]*\.(?:[cm]?[jt]sx?|html|css|vue|svelte|md|py|go|java|rs)$/.test(p)&&!/(?:^|\/)(?:node_modules|dist|coverage|vendor|secrets?|credentials?)(?:[./]|$)/i.test(p)
const isTest=p=>/(^|[./_-])(?:__tests__|tests?|spec|e2e)(?:[./_-]|$)/i.test(p)
const scrub=s=>secret.test(s)?'[日志含凭证，已阻止上传]':s.slice(-1400)
function file(root,p){
 check(safePath(p),'文件不在允许范围 '+p)
 let abs=root
 for(const part of p.split('/')){
  abs=path.join(abs,part)
  check(!fs.lstatSync(abs,{throwIfNoEntry:false})?.isSymbolicLink(),'禁止符号链接')
 }
 return abs
}
function read(root,p){
 const abs=file(root,p)
 check(fs.statSync(abs).size<=750000,'文件过大')
 const raw=fs.readFileSync(abs,'utf8')
 check(!secret.test(raw)&&!raw.includes('\x00'),'不可上传敏感或二进制文件')
 return raw
}
export function editsAt(root,edits){
 const files=new Map()
 for(const {path:p,before,after} of edits){
  const abs=file(root,p),old=files.has(p)?files.get(p):fs.existsSync(abs)?read(root,p):null
  check(typeof before==='string'&&typeof after==='string'&&before!==after,'无有效变更')
  check(!secret.test(after)&&!after.includes('\x00'),'禁止写入凭证或二进制')
  if(before==='')check(old===null,'新文件已存在 '+p)
  else check(old!=null&&old.indexOf(before)>=0&&old.indexOf(before)===old.lastIndexOf(before),'原文未唯一匹配，请重新读取 '+p)
  files.set(p,before===''?after:old.replace(before,()=>after))
 }
 for(const [p,body] of files){
  const abs=file(root,p)
  fs.mkdirSync(path.dirname(abs),{recursive:true});fs.writeFileSync(abs,body)
 }
 return [...files.keys()]
}
// Intersect new-side diff lines with the unit test instrumenter's executable lines.
export function changedCoverage(diff,lcov,root=''){
 const coverage=new Map(),missed=[],missing=[]
 let lines,hit=0,total=0
 for(const s of lcov.split(/\r?\n/)){
  if(s.startsWith('SF:')){
   const p=s.slice(3).replaceAll('\\','/').replace(/^\.\//,'')
   const key=p.startsWith(root+'/')?p.slice(root.length+1):p.replace(/^\/work\//,'')
   if(!coverage.has(key))coverage.set(key,new Map())
   lines=coverage.get(key)
  }
  const match=s.match(/^DA:(\d+),(\d+)(?:,|$)/)
  if(match&&lines)lines.set(+match[1],(lines.get(+match[1])||0)+Number(match[2]))
 }
 let p=null,n=0,seen=0,code=false
 const finish=()=>{if(p&&code&&!seen)missing.push(p)}
 for(const s of diff.split('\n')){
  if(s.startsWith('diff --git ')){finish();p=null;n=0;seen=0;code=false;continue}
  if(!n&&s.startsWith('+++ b/')){p=s.slice(6).trim();continue}
  const hunk=s.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
  if(hunk){n=+hunk[1];continue}
  if(!p||!n)continue
  if(s[0]===' '){n++;continue}
  if(s[0]!=='+')continue
  const line=n++
  if(isTest(p)||/\.(?:md|css)$/i.test(p))continue
  const count=coverage.get(p)?.get(line)
  if(count===undefined){if(p==='studio.html'&&s.slice(1).trim()&&!/^\s*(?:\/\/|[{}();,]*$|<|\*)/.test(s.slice(1)))missing.push(p+':'+line);if(!/^\s*(?:\/\/.*|[{}();,]*|\* .*|\/\*.*)?$/.test(s.slice(1)))code=true;continue}
  seen++;total++
  if(count>0)hit++
  else missed.push(p+':'+line)
 }
 finish()
 return {ok:total>0&&hit===total&&!missing.length,total,covered:hit,missed,missing}
}
export function copyProject(source,dir){
 check(!fs.existsSync(dir),'工作副本目录已存在')
 git(source,'clone','--quiet','--no-hardlinks','--',source,dir)
 return git(dir,'rev-parse','HEAD').trim()
}
export function editBatch(dir,action){
 const tree=git(dir,'write-tree').trim()

 const record=path.join(dir,'.git','studio-edit')
 const expected=action.tree||git(dir,'rev-parse','HEAD^{tree}').trim()
 if(tree!==expected&&fs.existsSync(record)){
  const prior=JSON.parse(fs.readFileSync(record,'utf8'))
  if(prior.tree===tree&&prior.expected===expected&&JSON.stringify(prior.edits)===JSON.stringify(action.edits))return {tree,diff:prior.diff}
 }
 check(tree===expected,'本地版本不同，请核对工作副本')
 const paths=editsAt(dir,action.edits)
 git(dir,'add','--',...paths)
 const next=git(dir,'write-tree').trim()
 const diff=git(dir,'diff','--cached','--no-renames','--no-ext-diff','--no-color','HEAD')
 check(!secret.test(diff)&&diff.length<=35000&&diff&&tree!==next,'差异为空、包含凭证、或超过 35,000 字符')
 fs.writeFileSync(record,JSON.stringify({expected,tree:next,diff,edits:action.edits}),{mode:0o600})
 return {tree:next,diff}
}


export function runTests(source,dir,op,owner,commands){
 const copy=fs.mkdtempSync(path.join(os.tmpdir(),'studio-test-'))
 try{
  git(dir,'checkout-index','-a','--prefix='+copy+'/')
  if(op==='unit'&&commands.legacy)legacyFiles(copy)
  const report=path.join(copy,'coverage/lcov.info')
  fs.rmSync(report,{force:true})
  const deps=process.env.STUDIO_MODULES?path.resolve(process.env.STUDIO_MODULES):path.join(source,'node_modules')
  const mounts=fs.existsSync(deps)?['-v',deps+':/work/node_modules:ro']:[]
  const res=spawnSync('docker',['run','--rm','--network=none','--cap-drop=ALL','--security-opt=no-new-privileges','--pids-limit=250','--memory=2g','-v',copy+':/work',...mounts,'-w','/work','-u',process.getuid()+':'+process.getgid(),'-e','HOME=/tmp','node:24','sh','-ec',commands[op]],{encoding:'utf8',timeout:300000,maxBuffer:4000000})
  if(res.error)throw Error('无法运行隔离测试，请检查 Docker、镜像和命令：'+res.error.message)
  const log=scrub((res.stdout||'')+'\n'+(res.stderr||'')).trim()
  check(res.status!==125&&res.status!==127,'测试环境不可用：'+log)
  const result={op,ok:res.status===0,detail:log||op+' · exit '+res.status,tree:git(dir,'write-tree').trim(),owner}
  if(op==='unit'){
   if(res.status!==0&&!fs.existsSync(report))return {...result,total:0,covered:0}
   check(fs.existsSync(report)&&fs.lstatSync(report).isFile()&&fs.realpathSync(report)===report,'缺少新生成的 coverage/lcov.info')
   const cov=changedCoverage(git(dir,'diff','--cached','--no-renames','-U0','HEAD'),fs.readFileSync(report,'utf8'),copy)
   if(cov.missing.length||!cov.total)return {...result,ok:false,total:0,covered:0,detail:'覆盖率无法映射，请补充单测或修复插桩：'+cov.missing.slice(0,15).join(', ')}
   const culprit=cov.missed[0]?.split(':')[0]
   return {...result,owner:culprit||owner,ok:result.ok&&cov.ok,covered:cov.covered,total:cov.total,detail:cov.missed.length?'未覆盖 '+cov.missed.slice(0,25).join(', ')+' '+log:log}
  }
  return result
 }finally{fs.rmSync(copy,{recursive:true,force:true})}
}
export function verifySubmit(a,ctx){
 check(a?.op==='publish'&&a.tree===ctx.tree&&a.repo===ctx.repo&&a.base===ctx.base&&a.head===ctx.head&&a.round===ctx.round&&a.title&&a.body,'批准的版本与工作副本不匹配')
}
async function publish(dir,a,ctx,id){
 verifySubmit(a,{...ctx,tree:git(dir,'write-tree').trim()})
 const branch='studio/'+id+'-r'+a.round
 const remote='https://github.com/'+ctx.repo+'.git'
 const gh=(...args)=>execFileSync('gh',args,{cwd:dir,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()
 const existing=()=>gh('pr','list','--repo',ctx.repo,'--head',branch,'--base',ctx.base,'--state','all','--json','url,headRefOid')
 const remoteHead=()=>git(dir,'ls-remote',remote,'refs/heads/'+ctx.base).split(/\s/)[0]
 check(remoteHead()===ctx.head,'目标分支已变动，请基于新版本重新评估')
 const saved=path.join(dir,'.git','studio-commit')
 let sha=fs.existsSync(saved)?fs.readFileSync(saved,'utf8').trim():''
 if(!sha||git(dir,'rev-parse',sha+'^{tree}').trim()!==a.tree){
  sha=git(dir,'commit-tree',a.tree,'-p',ctx.head,'-m',a.title).trim()
  fs.writeFileSync(saved,sha)
 }
 const prs=JSON.parse(existing())
 if(prs.length){check(prs[0].headRefOid===sha,'同名 PR 并非本次提交');return prs[0].url}
 const ref='refs/heads/'+branch
 const prev=git(dir,'ls-remote',remote,ref).split(/\s/)[0]
 check(!prev||prev===sha,'远端分支已存在且内容不同')
 if(!prev)git(dir,'push','--force-with-lease='+ref+':',remote,sha+':'+ref) // Empty expected ref permits creation only.
 try{return gh('pr','create','--repo',ctx.repo,'--base',ctx.base,'--head',branch,'--title',a.title,'--body',a.body)}catch{throw Error('已推独立分支，PR 创建失败。请检查 Actions 的 PR 权限或打开 https://github.com/'+ctx.repo+'/compare/'+ctx.base+'...'+branch)}
}
// Retain the completed report while recovering connectivity. Only the POST
// is retried, never the local operation which produced it.
export function runnerApi(id,access,send=fetch,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 const request=async(route,data={})=>{
  const res=await send(studio+'/api/runs/'+route,{method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify({id,access,...data}),signal:AbortSignal.timeout(25000)})
  if(!res.ok)throw Object.assign(Error('工作会话请求失败 · HTTP '+res.status),{status:res.status})
  return res.json()
 }
 return async(route,data={})=>{
  for(let attempt=0;;attempt++){
   try{
    if(attempt&&route==='step'){
     const latest=await request('state')
     if(latest.revision!==data.revision||latest.run.status)return latest
     if(latest.executing)throw Error('服务端正在接收结果')
    }
    const reply=await request(route,data)
    if(route==='step'&&reply.revision===data.revision)throw Error('等待服务端保存结果')
    return reply
   }catch(e){
    if(e.status&&![408,429,500,502,503,504].includes(e.status))throw e
    if(attempt===3)throw Error('自动重连 3 次未成功，请检查网络后用同一连接文件重新启动执行器。')
    await wait([1000,3000,8000][attempt])
   }
  }
 }
}

// Server-issued capabilities never enter GitHub event inputs. Only the locator is passed.
export async function claimCloud(code,env=process.env,send=fetch){
 check(env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY?.toLowerCase()==='bestcindy/agent-team-studio'&&env.GITHUB_REF==='refs/heads/main','只允许目标私有仓库的 main')
 check(/^(?:check|[0-9a-f-]{36}\.[0-9a-f]{32})$/.test(code),'连接码格式错误')
 const url=new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL)
 url.searchParams.set('audience','studio:'+code)
 const opts={redirect:'error',signal:AbortSignal.timeout(25000)}
 const identity=await send(url,{...opts,headers:{Authorization:'Bearer '+env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}})
 check(identity.ok,'GitHub 未签发身份凭据')
 const {value:proof}=await identity.json()
 const res=await send(studio+'/api/runs/claim',{...opts,method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code,proof})})
 check(res.ok,'Studio 身份核对失败 HTTP '+res.status+'，请核对工作流与连接码有效期')
 return res.json()
}

export function cloudCommands(source){
 const pkg=JSON.parse(fs.readFileSync(path.join(source,'package.json'),'utf8'))
 if(pkg.scripts?.['test:unit']&&pkg.scripts?.['test:e2e'])return {unit:'npm run test:unit',e2e:'npm run test:e2e'}
 check(pkg.name==='agent-team-studio'&&['build.mjs','test.mjs','team-test.mjs'].every(p=>fs.existsSync(path.join(source,p))),'无法确定仓库的测试入口')
 return {legacy:true,unit:'node build.mjs && node .studio-unit.mjs',e2e:'node build.mjs && node team-test.mjs'}
}
export function legacyFiles(copy,helpers=/*__TEST_HELPERS__*/null){
 check(helpers,'请使用 Studio 提供的完整执行器')
 for(const [name,body] of Object.entries(helpers))fs.writeFileSync(path.join(copy,name),body,{flag:'wx'})
}
export function checkCloudCopy(source,dir,commands,run=runTests){
 const snapshot=copyProject(source,dir)
 const {tree}=editBatch(dir,{edits:[
  {path:'studio-smoke.mjs',before:'',after:'export const increment = n => n + 1\n'},
  {path:commands.legacy?'studio-smoke-test.mjs':'scripts/studio-smoke-test.mjs',before:'',after:"import assert from 'node:assert/strict'\nimport {increment} from '"+(commands.legacy?'./':'../')+"studio-smoke.mjs'\nassert.equal(increment(2),3)\n"}
 ]})
 const unit=run(source,dir,'unit','self-test',commands)
 check(unit.tree===tree&&unit.ok&&unit.total>0&&unit.total===unit.covered,'单测或增量覆盖率自检未通过')
 console.log('Unit + changed lines: '+unit.covered+'/'+unit.total)
 const e2e=run(source,dir,'e2e','self-test',commands)
 check(e2e.tree===tree&&e2e.ok,'E2E 自检未通过')
 check(git(source,'rev-parse','HEAD').trim()===snapshot&&!git(source,'status','--porcelain','--untracked-files=no').trim(),'仓库基线发生变化')
 console.log('E2E passed. Temporary changes only. No push or PR.')
}

export async function main(){
 const source=process.cwd(),session=process.argv[2]
 check(session,'从仓库根目录运行 node studio-runner.mjs /路径/studio-session.json')
 const cloud=session==='--cloud'
 const code=process.env.CONNECTION?.trim()||'check'
 const commands=cloud?cloudCommands(source):{unit:process.env.STUDIO_UNIT||'npm run test:unit',e2e:process.env.STUDIO_E2E||'npm run test:e2e'}
 const auth=cloud?await claimCloud(code):JSON.parse(fs.readFileSync(session,'utf8'))
 if(cloud&&code==='check'){
  check(auth.ok,'无法验证云端身份')
  console.log('Studio API + GitHub identity verified.')
  return checkCloudCopy(source,path.join(process.env.RUNNER_TEMP,'check-copy'),commands)
 }
 const {id,access}=auth
 check(/^[a-f0-9-]{36}$/.test(id)&&/^[a-f0-9]{64}$/.test(access),'无效的工作会话')
 const api=runnerApi(id,access)
 const repo=git(source,'remote','get-url','origin').trim().match(/^(?:https:\/\/github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+?)(?:\.git)?$/)?.[1]
 const base=git(source,'branch','--show-current').trim(),head=git(source,'rev-parse','HEAD').trim()
 check(repo&&base,'请从 GitHub 仓库的本地目标分支启动')
 const dir=path.join(os.homedir(),'.studio-runs',id)
 if(cloud)check(head===process.env.GITHUB_SHA&&base==='main'&&repo.toLowerCase()==='bestcindy/agent-team-studio','检出的仓库版本不匹配')
 const start=await api('state')
 check(start.run.maint&&!start.run.offline&&!start.run.status,'请使用真实且进行中的维护会话')
 console.log('仓库',repo,base,head,'\n独立副本',dir,'\n测试',commands)
 console.log('允许发送文件清单、选定源码、diff 和测试摘要到 Studio 及模型服务。仅本次 PR 获得页面明确批准后才能推送独立分支。')
 if(!cloud){
 const term=createInterface({input:process.stdin,output:process.stdout})
 const yes=await term.question('确认连接请输入仓库名 '+repo+'：');term.close()
 check(yes===repo,'已取消')
 }
 fs.mkdirSync(path.dirname(dir),{recursive:true,mode:0o700})
 if(!fs.existsSync(dir))copyProject(source,dir)
 check(git(dir,'rev-parse','HEAD').trim()===head,'工作副本与目标不同')
 const ownersFile=path.join(dir,'.git','studio-owners')
 const assigned=new Map(fs.existsSync(ownersFile)?JSON.parse(fs.readFileSync(ownersFile,'utf8')):[])
 const files=git(dir,'ls-files').split('\n').filter(safePath)
 let prev=-1
 for(;;){
  const {run:r,revision}=await api('state')
  if(r.status){console.log(r.status,r.maint.url||'');return}
  if(cloud)check(r.maint.cloud?.runId===process.env.GITHUB_RUN_ID,'任务已解绑')
  const m=r.maint,a=m.request
  if(!a||m.wait!=='runner'||revision===prev||r.error){await new Promise(ok=>setTimeout(ok,3000));continue}
  if(a.op!=='open')check(m.head===head&&m.base===base&&m.repo===repo,'工作副本不匹配')
  console.log('v'+m.round,a.op)
  let result={op:a.op}
  try{
   if(a.op==='open')Object.assign(result,{repo,base,head,files:files.slice(0,450)})
   else if(a.op==='read')result.source=a.reads.map(({path:p,line,find})=>{
    if(!safePath(p)||!fs.existsSync(file(dir,p)))return {path:p,error:'文件不存在或不允许读取'}
    const data=read(dir,p).split('\n')
    const found=find?data.findIndex((row,index)=>index>=line-1&&row.includes(find)):-1
    if(find&&found<0)return {path:p,error:'未匹配定位词',lines:data.length}
    const first=found<0?line-1:Math.max(0,found-3)
    return {path:p,line:first+1,lines:data.length,text:data.slice(first,first+100).join('\n').slice(0,5200)}
   })
   else if(a.op==='edit'){
    try{
     Object.assign(result,editBatch(dir,a))
     for(const e of a.edits)assigned.set(e.path,e.owner)
     fs.writeFileSync(ownersFile,JSON.stringify([...assigned]))
    }catch(e){if(/未唯一匹配|文件已存在/.test(e.message))result.conflict=e.message;else throw e}
   }else if(a.op==='unit'||a.op==='e2e'){
    check(git(dir,'write-tree').trim()===a.tree,'测试版本与当前代码不符')
    result=runTests(source,dir,a.op,m.lastOwner,commands)
    result.owner=assigned.get(result.owner)||m.lastOwner
   }else if(a.op==='publish'){
    check(m.approval&&m.approval.tree===m.tree&&m.pr.title===a.title&&m.pr.body===a.body,'未批准当前 PR')
    result.url=await publish(dir,a,{repo,head,base,round:m.round},id)
    result.tree=a.tree
   }else throw Error('未知操作')
  }catch(e){console.error(cloud?'操作失败，请在 Studio 查看详情':e.message);result={op:a.op,error:scrub(e.message)}}
  const received=await api('step',{revision,action:'workspace',report:result})
  if(received.run.error)console.error(cloud?'请在 Studio 查看处理建议':received.run.error)
  prev=revision
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1})

