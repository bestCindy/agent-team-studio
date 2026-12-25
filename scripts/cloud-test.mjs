import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {cloudSession,verifyJob} from '../worker/cloud.mjs'
import {preset} from '../worker/runtime-core.generated.mjs'
import worker from '../worker/index.js'
import {runtimeApi} from '../worker/runtime.ts'
import {claimCloud,cloudCommands,checkCloudCopy,legacyFiles,main,runTests} from './studio-runner.mjs'
import {maintenanceContext} from '../worker/maintenance.mjs'

const repo='bestCindy/agent-team-studio',head='1'.repeat(40)
const gh={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_SHA:head,GITHUB_RUN_ID:'10',ACTIONS_ID_TOKEN_REQUEST_URL:'https://actions.invalid/oidc',ACTIONS_ID_TOKEN_REQUEST_TOKEN:'temporary'}
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
test('GitHub proof, workflow binding across visibility changes, expiration, replay protection and owner isolation',async t=>{
 const db=new DatabaseSync(':memory:')
 db.exec(fs.readFileSync('drizzle/0000_team_runs.sql','utf8'))
 const env={DB:{prepare:sql=>({bind:(...args)=>({first:()=>db.prepare(sql).get(...args),run:()=>({meta:db.prepare(sql).run(...args)})})})}}
 const send=async(route,body,expect=200)=>{
  const req=new Request('https://test.local/api/runs/'+route,{method:'POST',headers:{'content-type':'application/json','x-ds-key':'sk-'+'a'.repeat(20)},body:JSON.stringify(body)})
  const res=route==='step'?await runtimeApi(req,env,async()=>Response.json({result:{decision:'pass',output:'缺陷',evidence:'已定位',type:'bug'}})):await worker.fetch(req,env)
  const data=await res.json();assert.equal(res.status,expect,data.error);return data
 }
 const {id,access,runnerAccess}=await send('create',{team:preset(4),offline:false,text:'修复交互缺陷'})
 const owner={id,access}
 const pending=await send('step',{...owner,revision:0,action:'next'})
 assert.equal(pending.run.requests,0)
 assert.equal(pending.run.maint.request.op,'open')
 await send('cloud',{id,access:runnerAccess},404)
 await send('cloud',{},400)
 const old=await send('cloud',owner)
 const {code,expires}=await send('cloud',{...owner,dispatch:'auto'})
 assert.equal(old.code,code)
 assert.deepEqual(await send('cloud',{...owner,dispatch:'auto'}),{reserved:true})
 assert.ok(expires>Date.now())
 assert.equal((await send('cloud',owner)).code,code)
 assert.ok(!JSON.stringify(await send('state',owner)).includes(code.split('.')[1]))
 await send('claim',{},400)
 await send('claim',{code,proof:'bad'},403)
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['verify','sign'])
 const jwk={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'fixture'}
 const now=Date.now(),seconds=Math.floor(now/1000)
 const sign=async(aud,overrides={})=>{
  const data=encode({kid:jwk.kid,alg:'RS256'})+'.'+encode({iss:'https://token.actions.githubusercontent.com',aud:'studio:'+aud,repository:repo,repository_visibility:'private',ref:gh.GITHUB_REF,event_name:'workflow_dispatch',workflow_ref:repo+'/.github/workflows/studio-cloud.yml@refs/heads/main',run_id:'10',sha:head,nbf:seconds-1,iat:seconds,exp:seconds+180,...overrides})
  return data+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,Buffer.from(data))).toString('base64url')
 }
 const proof=await sign(code,{repository_visibility:'public'})
 t.mock.method(globalThis,'fetch',async url=>{assert.equal(url,'https://token.actions.githubusercontent.com/.well-known/jwks');return Response.json({keys:[jwk]})})
 for(const invalid of [{repository:'else/repo'},{repository:'someone/agent-team-studio',repository_visibility:'public',workflow_ref:'someone/agent-team-studio/.github/workflows/studio-cloud.yml@refs/heads/main'},{ref:'refs/heads/other'},{repository_visibility:'internal'},{event_name:'push'},{workflow_ref:'other'},{run_id:0},{exp:seconds-1}])await send('claim',{code,proof:await sign(code,invalid)},403)
 await assert.rejects(verifyJob(proof,code,now,async()=>new Response('',{status:503})))
 await assert.rejects(verifyJob(proof.slice(0,-5)+'aaaaa',code,now))
 await send('claim',{code:'check',proof:await sign('check')})
 const wrong=id+'.'+'a'.repeat(32)
 await send('claim',{code:wrong,proof:await sign(wrong)},410)
 const session=await claimCloud(code,gh,async(url,opts)=>{
  if(url instanceof URL){assert.equal(url.searchParams.get('audience'),'studio:'+code);return Response.json({value:proof})}
  assert.ok(!opts.body.includes('temporary'));return Response.json(await send('claim',JSON.parse(opts.body)))
 })
 await send('claim',{code,proof},409)
 await send('state',{id,access:runnerAccess},404)
 const current=await send('state',session)
 assert.equal(current.run.maint.cloud.runId,'10')
 await send('step',{...session,action:'approve',revision:current.revision},403)
 const report={op:'open',repo,base:'main',head,files:['studio.html','team-test.mjs']}
 const connected=await send('step',{...session,action:'workspace',report,revision:current.revision})
 assert.equal(connected.run.maint.repo,repo)
 await send('cloud',owner,409)
 assert.match(maintenanceContext({...connected.run,i:8},{prompt:''},'').role.prompt,/test.mjs/)
 connected.run.maint.files.push('scripts/collect-unit.mjs')
 assert.match(maintenanceContext({...connected.run,i:8},{prompt:''},'').role.prompt,/scripts\/ 下新增/)
 await send('step',{...owner,revision:connected.revision,action:'stop'})
 db.close()
})
test('Mobile dialog supports clipboard fallback and dispatch without sending PAT to Studio',async()=>{
 const html=fs.readFileSync('studio.html','utf8')
 const src=html.slice(html.indexOf('async function studioCloud('),html.indexOf('function studioPair('))
 const r={serverId:'run',serverAccess:'owner',maint:{request:{op:'open'}}},elements={},get=id=>elements[id]??={isConnected:true,focus(){},select(){this.selected=true}}
 const modal=(title,text)=>elements.view=text
 const ticket={code:'locator',expires:Date.now()+10000}
 const dlg={open:true,addEventListener:(k,f)=>elements.close=f}
 let ok=false,reply=204
 const api=new Function('live','$','dlg','modal','runtimeFetch','navigator','E','githubKey','fetch',src+';return {studioCloud,studioConnect}')(r,get,dlg,modal,async(a,route,d)=>{assert.deepEqual(d,{id:'run',access:'owner'});assert.equal(route,'cloud');return ticket},{clipboard:{writeText:async text=>{assert.equal(text,'locator');if(!ok)throw Error()}}},String,v=>v==='secret',async(url,init)=>{
  assert.ok(url.startsWith('https://api.github.com/'));assert.equal(init.headers.Authorization,'Bearer secret')
  assert.deepEqual(JSON.parse(init.body),{ref:'main',inputs:{connection:'locator'}})
  if(reply===0)throw Error()
  return {status:reply,ok:reply===204}
 })
 await api.studioCloud()
 assert.match(elements.view,/Run workflow/)
 const copy=get('cloudCopy'),key=get('cloudKey'),start=get('cloudStart'),output=get('cloudResult')
 await copy.onclick();assert.ok(get('cloudCode').selected)
 ok=true;await copy.onclick();assert.equal(copy.textContent,'已复制')
 key.value='';await start.onclick();assert.match(output.textContent,/细粒度/)
 for(reply of [403,0,204]){
  start.disabled=false;key.value='secret';await start.onclick();assert.equal(key.value,'')
  assert.match(output.textContent,reply===403?/403/:reply?/已接受/:/回执/)
 }
 await start.onclick();assert.match(output.textContent,/已变更/)
 elements.close()
 r.maint.cloud={runId:'10'};api.studioConnect();assert.match(elements.view,/runs\/10/)
})

test('Cloud CLI isolates tests and publishes only the approved tree to an offline remote fixture',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-cli-')),cwd=process.cwd(),source=root+'/source'
 fs.mkdirSync(source)
 const exe=execFileSync('which',['git'],{encoding:'utf8'}).trim()
 const git=(...args)=>execFileSync(exe,args,{cwd:source,encoding:'utf8'}).trim()
 const original={...process.env},args=process.argv
 t.after(()=>{process.chdir(cwd);process.argv=args;for(const k in process.env)if(!(k in original))delete process.env[k];Object.assign(process.env,original);fs.rmSync(root,{recursive:true,force:true})})
 git('init','-qb','main')
 git('remote','add','origin','https://github.com/'+repo+'.git')
 for(const file of ['build.mjs','test.mjs','team-test.mjs'])fs.writeFileSync(source+'/'+file,'')
 fs.writeFileSync(source+'/package.json',JSON.stringify({name:'agent-team-studio'}))
 assert.ok(cloudCommands(source).legacy)
 legacyFiles(root,{'.studio-unit.mjs':'// unit'})
 fs.writeFileSync(source+'/package.json',JSON.stringify({scripts:{'test:unit':'unit','test:e2e':'e2e'}}))
 git('add','.');git('-c','user.name=Test','-c','user.email=test@example.com','commit','-qm','isolated fixture')
 const sha=git('rev-parse','HEAD')
 const script=(name,body)=>fs.writeFileSync(root+'/'+name,'#!/bin/sh\nset -eu\n'+body,{mode:0o700})
 script('docker',String.raw`case "$*" in *"--network=none"*"--cap-drop=ALL"*) ;; *) exit 125;; esac
for word in "$@"; do case "$word" in *:/work) copy=$(echo "$word"|sed 's|:/work$||');; esac; done
mkdir -p "$copy/coverage"
printf "SF:studio-smoke.mjs\nDA:1,1\nend_of_record\n" > "$copy/coverage/lcov.info"
echo checked`)
 script('git','case "$1" in ls-remote) case "$3" in refs/heads/main) echo '+sha+';; esac;; push) echo "$*" >> "'+root+'/calls";; clone|write-tree|branch|remote|rev-parse|checkout-index|diff|add|status|ls-files|commit-tree) exec '+exe+' "$@";; *) exit 1;; esac')
 script('gh','case "$2" in list) echo "[]";; create) echo created >> "'+root+'/calls";echo "https://github.com/'+repo+'/pull/1";; *) exit 1;; esac')
 Object.assign(process.env,gh,{CONNECTION:'',HOME:root,PATH:root+':'+process.env.PATH,RUNNER_TEMP:root,GITHUB_SHA:sha,GIT_AUTHOR_NAME:'test',GIT_AUTHOR_EMAIL:'test@example.com',GIT_COMMITTER_NAME:'test',GIT_COMMITTER_EMAIL:'test@example.com'})
 process.chdir(source);process.argv=['node','runner.mjs','--cloud']
 const id=crypto.randomUUID(),access='e'.repeat(64),reports=[]
 const m={wait:'runner',round:1,cloud:{runId:'10'},head:sha,base:'main',repo,request:{op:'open'}}
 let revision=0
 const response=()=>Response.json({revision,run:{maint:m,status:revision===4?'complete':''}})
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  if(url instanceof URL)return Response.json({value:'identity'})
  if(url.endsWith('/claim'))return Response.json({ok:true,id,access})
  if(url.endsWith('/state'))return response()
  const {report}=JSON.parse(opts.body);reports.push(report)
  revision++
  if(revision===1)m.request={op:'invalid'}
  if(revision===2)m.request={op:'edit',edits:[{path:'new.mjs',before:'',after:'export const a=1\n'}]}
  if(revision===3){
   assert.ok(!fs.existsSync(root+'/calls'))
   m.tree=report.tree;m.pr={title:'test',body:'test body'}
   m.approval={tree:m.tree};m.request={op:'publish',head:sha,base:'main',repo,tree:m.tree,round:1,...m.pr}
  }
  return response()
 })
 await main()
 const dir=root+'/check-copy'
 assert.equal(runTests(source,dir,'unit','test',{unit:'unit',legacy:false}).total,1)
 fs.writeFileSync(dir+'/different.mjs','export const b=1')
 execFileSync(exe,['add','different.mjs'],{cwd:dir})
 assert.equal(runTests(source,dir,'unit','test',{unit:'unit'}).ok,false)
 assert.throws(()=>runTests(source,dir,'unit','test',{unit:'unit',legacy:true}),/完整执行器/)
 process.env.CONNECTION=id+'.'+'a'.repeat(32)
 await main()
 assert.match(reports[1].error,/未知操作/)
 assert.equal(reports[3].url,'https://github.com/'+repo+'/pull/1')
 assert.match(fs.readFileSync(root+'/calls','utf8'),/refs\/heads\/studio\/.*-r1\ncreated/)
 assert.equal(git('status','--porcelain'),'')
 const readline=await import('node:readline/promises')
 t.mock.method(readline.Interface.prototype,'question',async()=>repo)
 process.argv[2]=root+'/local.json'
 fs.writeFileSync(process.argv[2],JSON.stringify({id,access}))
 revision=0
 let count=0
 globalThis.fetch=async()=>{if(count++)revision=4;return response()}
 await main()
 assert.equal(count,2)
})
