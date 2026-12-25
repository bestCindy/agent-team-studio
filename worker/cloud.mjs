// Only an explicitly started run of this repository and workflow can redeem a ticket.
// The locator in GitHub's event payload is not a runner or owner credential.
const repo='bestcindy/agent-team-studio'
const issuer='https://token.actions.githubusercontent.com'
const bytes=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
const decode=s=>JSON.parse(new TextDecoder().decode(bytes(s)))
export async function verifyJob(proof,code,now,send=fetch){
 const [h,p,s,...extra]=proof.split('.')
 const header=decode(h)
 if(!s||extra.length||header.alg!=='RS256'||!header.kid)throw Error('invalid signature header')
 const job=decode(p)
 if(job.iss!==issuer||job.aud!=='studio:'+code||job.repository.toLowerCase()!==repo||
    !['private','public'].includes(job.repository_visibility)||job.ref!=='refs/heads/main'||job.event_name!=='workflow_dispatch'||
    job.workflow_ref.toLowerCase()!==repo+'/.github/workflows/studio-cloud.yml@refs/heads/main'||
    !/^[1-9]\d{0,19}$/.test(job.run_id)||!/^[0-9a-f]{40}$/.test(job.sha)||
    !(job.nbf*1000<=now+30000&&job.exp*1000>now&&job.iat*1000>now-300000))throw Error('invalid workflow')
 const response=await send(issuer+'/.well-known/jwks',{redirect:'error',signal:AbortSignal.timeout(9000)})
 if(!response.ok)throw Error('keys unavailable')
 const jwk=(await response.json()).keys.find(k=>k.kid===header.kid&&k.kty==='RSA')
 const alg={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'}
 const key=await crypto.subtle.importKey('jwk',jwk,alg,false,['verify'])
 if(!await crypto.subtle.verify(alg,key,bytes(s),new TextEncoder().encode(h+'.'+p)))throw Error('bad signature')
 return {runId:String(job.run_id),sha:job.sha,repo,until:now+29*60000}
}
export async function cloudSession({claim,d,now,db,sha,token,same,json,verify=verifyJob}){
 let id=d?.id,nonce,job
 if(claim){
  if(typeof d?.code!=='string'||!/^([a-f0-9-]{36}\.[a-f0-9]{32}|check)$/.test(d.code)||typeof d.proof!=='string'||d.proof.length>16000)return json({error:'无效连接请求'},400)
  try{job=await verify(d.proof,d.code,now)}catch{return json({error:'无法验证 GitHub 工作流身份'},403)}
  if(d.code==='check')return json({ok:true})
  ;[id,nonce]=d.code.split('.')
 }else if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||typeof d.access!=='string')return json({error:'无效任务'},400)
 const row=await db.prepare('SELECT * FROM team_runs WHERE id = ?').bind(id).first()
 if(!row||row.expires_at<=now||(!claim&&!same(row.token_hash,await sha(d.access))))return json({error:'任务不可用'},404)
 const r=JSON.parse(row.snapshot),m=r.maint
 if(r.offline||r.status||r.t?.workflow!=='studio-pr-v1'||m?.wait!=='runner'||m.request?.op!=='open'||m.cloud||row.lease_until>now)return json({error:'任务已连接或不在等待仓库状态'},409)
 let reply
 if(claim){
  if(!r.cloudTicket||r.cloudTicket.expires<=now||!same(nonce,r.cloudTicket.nonce))return json({error:'连接码已失效'},410)
  const access=token()
  r.runnerHash=await sha(access)
  delete r.cloudTicket
  m.cloud=job
  reply={id,access}
 }else{
  const ticket=r.cloudTicket?.expires>now? r.cloudTicket:{nonce:token().slice(0,32),expires:now+600000}
  reply={code:id+'.'+ticket.nonce,expires:ticket.expires}
  // Reserve before browser dispatch. Only one automatic launch per task, even
  // across refreshes, lost responses and parallel tabs. Manual pairing still works.
  if(d.dispatch==='auto'||d.dispatch==='start'){
   if(d.dispatch==='auto'&&r.cloudLaunchAt)return json({reserved:true})
   r.cloudLaunchAt=now
  }else if(ticket===r.cloudTicket)return json(reply)
  r.cloudTicket=ticket
 }
 const saved=await db.prepare('UPDATE team_runs SET snapshot=?,revision=revision+1 WHERE id=? AND revision=? AND lease_until<=?').bind(JSON.stringify(r),id,row.revision,now).run()
 return saved.meta.changes===1?json(reply):json({error:'进度有变，请重新连接'},409)
}
