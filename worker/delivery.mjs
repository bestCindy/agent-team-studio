import {seed, preset, scenarios, phaseAt, linkedReview, taskResult, routeFor, routeOutcome, retryCap, managerFinalGate, managerEvidenceGaps, parallelPairAt, GH_MCP, PW_MCP, PW_VIS, PW_COMP, pwName, githubScope, redactMcp} from './runtime-core.generated.mjs'
import {maintenanceContext} from './maintenance.mjs'
export * from './runtime-core.generated.mjs'
const sampleRuns=[
[
'AMS → CDG · 单程经济舱 · 含税 €199 起。预订截止 2027-03-31，出行 2027-04-01 至 04-30，座位有限。不可承诺退款及行李权益。',
'Subject: Paris in April, from €199\n\nBody: Fly one-way from Amsterdam (AMS) to Paris (CDG) in economy from €199, taxes included. Book by March 31, 2027 for travel April 1–30, 2027. Seats are limited.\n\nCTA: Explore flights',
'✓ 方向 AMS → CDG\n✓ 单程经济舱，€199 起，含税\n✓ 预订截止日和出行区间与简报一致\n✓ 包含库存限制，无额外承诺',
'','运营交接：邮件与核对表已备齐。发送前需确认落地页和实时库存。本次仅交付草稿。','英文稿、事实核对表与本次审批记录齐全。'],
[
'只读演示：Agent Team Studio 任务调度；参考 worker/delivery.mjs 的 taskReady 与 scripts/task-scheduler-test.mjs。验证所有依赖都完成才允许下游任务执行。只交付补充测试建议，不改仓库。',
'建议在已有调度器回归测试中追加断言（未执行）：\nconst graph = [{id:"child",node:1,dependencies:["parent"]}];\nfor (const status of ["pending","running","error","blocked","skipped"]) {\n  assert.equal(taskReady(graph,{parent:{status}},1).length,0);\n}\nassert.equal(taskReady(graph,{parent:{status:"done"}},1).length,1);\nassert.equal(taskReady(graph,{parent:{status:"done"},child:{status:"done"}},1).length,0);\n先确认已有用例未覆盖这些状态，再决定是否添加；不修改调度器逻辑。',
'静态评审：正例要求 parent=done；反例逐项验证 pending、running、error、blocked、skipped；child 已完成时不得重新调度。草案不需要改变生产逻辑。',
'验证矩阵（静态推演，未执行）\nparent=done → child 可调度\nparent=pending/running/error/blocked/skipped → child 不可调度\nchild=done → 不重复调度\n待在本地执行 node scripts/task-scheduler-test.mjs，并复核已有覆盖。','',
'PR 说明草稿 · 补充 Task 依赖状态回归验证\n建议文件：scripts/task-scheduler-test.mjs。范围：调度器依赖屏障，优先补齐缺失的断言。风险：重复用例；实施前先核对现有覆盖。验证：本地运行回归测试。仅交付草案；未读取实时 GitHub 仓库、未运行测试、未创建 PR、未提交或 push。',
'最终核验：设计、补丁建议、静态验证与人工批准齐全。离线样例；没有发生 GitHub 写入。']]
sampleRuns.push([
 '同一站点，按周去重用户。上周访问 / 下单 / 支付为 10,000 / 1,200 / 360，本周为 12,000 / 1,200 / 300。按三段转化复核，再制定行动。暂缺渠道、设备和错误分布。',
 '访问人数 +2,000（+20%），下单持平，支付人数 −60（−16.67%）。\n访问 → 下单：1,200 / 10,000 = 12% → 1,200 / 12,000 = 10%，下降 2 个百分点。\n下单 → 支付：360 / 1,200 = 30% → 300 / 1,200 = 25%，下降 5 个百分点。\n访问 → 支付：360 / 10,000 = 3.6% → 300 / 12,000 = 2.5%，下降 1.1 个百分点。\n流量增加未带来更多下单用户，下单不变时支付转化下降对应少 60 人。业务原因仍待验证。',
 '已独立复算。下单率 12% → 10%，支付率 30% → 25%，总转化率 3.6% → 2.5%。三段分别下降 2、5、1.1 个百分点。1,200 × (30% − 25%) = 60 人，与原始差值一致。',
 'P0 · 支付运营下周一按设备与支付方式对比两周失败码和支付率，验证是否集中在某一渠道；关注重复扣款。\nP1 · 增长运营下周三按来源分层，对比同渠道两周下单率并按上周流量结构重算，验证流量结构变化；关注支付人数。\n若组间差异不能解释整体变化，则继续排查其他因素。',
 '',
 '机票运营周报｜访问增长 20%，支付人数却从 360 降至 300（−16.67%）。\n新增访问未带来更多下单，下单人数仍为 1,200。访问到下单 12% → 10%，下单到支付 30% → 25%，整体转化 3.6% → 2.5%，下降 1.1 个百分点。\n原因待验证。下周一支付运营优先对比设备、支付方式及失败码；周三增长运营复核各渠道流量占比与下单率。',
 '核对完成：三段漏斗与原始人数一致，区分了事实和假设。行动清单已经人工确认，周报仅为草稿。'
])

sampleRuns.push([
 '确认演示站点 example.com，比较两个连续 30 天窗口；产物为 GEO 基线、竞品缺口及优化优先级。',
 '示例基线：可见度由 18% 升至 24%，提高 6 个百分点；监测问答提及 29/120（24.17%）。两种指标不应混为一谈。',
 '虚构竞品：A 35%、B 29%。「欧洲廉价航班」缺少本站引用；「航班改签政策」存在竞品引用。建议验证目标页面覆盖情况。',
 '复核通过：24% − 18% = 6 个百分点，相对增长 33.33%；29/120 = 24.17%，指标定义不同。数据为虚构演示。',
 'P0 · 内容负责人补齐「欧洲廉价航班」高意图页面及证据来源；两周后按相同提示词、模型和地域检查引用率。\nP1 · 产品内容团队核对改签政策页面的有效日期及结构化信息，对照前期提及与引用变化。不得承诺提升。',
 '',
 'GEO 优化报告（虚构演示）\n基线：18% → 24%（+6 个百分点），竞品 A 35%、B 29%。\n优先补齐航班价格及改签政策相关高意图内容，保持监测口径不变并对照评估。\n限制：本次并未查询实际项目，也未修改网站。',
 '最终核验：数据口径、竞品缺口、行动清单和人工审批齐全；仅为离线示例，非真实监测报告。'
])


function dispatchPlan(r,first){
 const base=r.base||r.t
 r.base=base
 const legacy={...base,steps:base.steps.map(({rules,...a})=>a)}
 const routingUnchanged=base.steps.every((a,i)=>['pass','reject','blocked'].every(e=>routeFor(base,i,e)===routeFor(legacy,i,e))&&retryCap(base,i)===retryCap(legacy,i))
 const sw=base.demo===1&&!base.steps.some(a=>a.parallelWithNext)&&routingUnchanged&&base.steps.length===6&&base.steps.every((a,i)=>a.role===seed[1][4][i][0]&&a.kind===['执行','执行','审核','审核','人工','执行'][i])&&base.steps[2].back===1&&base.steps[3].back===1
 const high=sw&&(r.offline||!['low','medium'].includes(first.risk)||first.size==='large'||/支付|权限|鉴权|迁移|高风险|生产环境|隐私/.test(r.text))
 const sequence=structuredClone(base.steps),sourceIds=base.steps.map((_,i)=>'s'+(i+1))
 if(sw){
  if(high){
   sourceIds.splice(1,0,'s-arch');sequence.splice(1,0,{role:'架构评审员',kind:'审核',job:'核对方案边界、数据约束及验收覆盖',prompt:'独立评审方案。仅有实质性设计缺陷时退回方案设计师，写明具体问题。',out:'架构评审意见',proof:'原需求与方案逐项对应',gate:'接口与边界一致，可实施',back:0,skillNames:[],toolRefs:[],arch:true})
   for(const a of sequence.slice(2))if(a.back>0)a.back++
  }else {sequence.splice(2,1);sourceIds.splice(2,1)}
 }
 const nextT={...base,steps:sequence}
 const plan=sequence.map((a,i)=>({id:i,after:sequence.map((_,j)=>j).filter(j=>j<i&&routeFor(nextT,j,'pass')===i),pass:routeFor(nextT,i,'pass'),reject:Number.isInteger(routeFor(nextT,i,'reject'))?routeFor(nextT,i,'reject'):null,onReject:routeFor(nextT,i,'reject'),onBlocked:routeFor(nextT,i,'blocked'),task:(Array.isArray(first.assignments)&&first.assignments.find(v=>v?.role===a.role&&typeof v.task==="string"&&v.task.trim())?.task.slice(0,250))||a.job,done:a.gate}))
 if(r.taskScheduler){
  const graph=buildTaskGraph(nextT,base,sourceIds,first,r.offline,plan)
  r.planVersion=(r.planVersion||0)+1
  r.taskGraph=graph
  r.taskState=Object.fromEntries(graph.map(q=>[q.id,{status:'pending',attempts:0}]))
  r.artifacts??=[]
 }
 r.t=nextT;r.plan=plan
 r.policy=sw?(high?(r.offline?'演示强制完整评审':'高风险、大范围或未定级 · 双评审'):'常规改动 · 保留设计与验证，跳过独立评审'):'按团队交接规则'
 r.sw=sw
 r.awaitPlan=sequence.length>1
}
// The approved Team defines station barriers; a run owns its own task DAG.
const TASK_LIMIT=32, TASK_CONCURRENCY=2
function buildTaskGraph(t,base,sourceIds,first,offline,plan){
 const n=t.steps.length,graph=[],seen=new Set(),byNode=new Map()
 const string=(v,limit)=>typeof v==='string'&&v.trim()&&v.trim().length<=limit?v.trim():''
 const fixed=(i,id,title,task,deliverable,gate)=>({id,node:i,agent:'s'+(i+1),title,task,input:i===0?t.input:'已通过的上游产物',deliverable,criteria:[gate],dependencies:[],system:true})
 const originalIds=base.steps.map((_,i)=>'s'+(i+1))
 let proposed=first.tasks??(base.steps.slice(1).every(a=>a.kind==='人工')?[]:undefined)
 if(offline){
  proposed=base.steps.flatMap((a,i)=>{
   if(i===0||a.kind==='人工')return []
   if(base.demo===2&&i===1)return [
    {id:'counts',nodeId:'s2',title:'计算人数变化',task:'计算访问、下单及支付人数的绝对变化和相对变化。',input:'两周原始人数',deliverable:'人数变化表',acceptanceCriteria:['绝对变化和相对变化计算正确'],dependencies:[]},
    {id:'rates',nodeId:'s2',title:'复算转化率',task:'计算三段转化率并区分百分比与百分点。',input:'两周原始人数',deliverable:'转化率对比表',acceptanceCriteria:['三段转化率可复算'],dependencies:[]}]
   return [{id:'work-'+i,nodeId:originalIds[i],title:a.out,task:a.job,input:'上游已通过的交付',deliverable:a.out,acceptanceCriteria:[a.gate],dependencies:[]}]
  })
 }
 if(!Array.isArray(proposed)||proposed.length>TASK_LIMIT)throw Error('任务计划缺少有效 Task 清单，请重试 Team Manager。')
 for(const q of proposed){
  const id=string(q?.id,24),nodeId=q?.nodeId,original=originalIds.indexOf(nodeId)
  if(!/^[a-zA-Z0-9_-]+$/.test(id)||Object.hasOwn(Object.prototype,id)||id.startsWith('sys-')||seen.has(id)||original<1||base.steps[original].kind==='人工')throw Error('任务 ID 重复或负责人无效，请重新规划。')
  seen.add(id)
  // The reviewed software risk policy may remove one specialist station.
  const i=sourceIds.indexOf(nodeId)
  const title=string(q.title,80),task=string(q.task,400),input=string(q.input,200),deliverable=string(q.deliverable,120)
  const criteria=Array.isArray(q.acceptanceCriteria)&&q.acceptanceCriteria.length<=4?q.acceptanceCriteria.map(x=>string(x,200)):[]
  const deps=q.dependencies
  if(!title||!task||!input||!deliverable||!criteria.length||criteria.some(x=>!x)||!Array.isArray(deps)||deps.some(x=>typeof x!=='string'||x===id)||new Set(deps).size!==deps.length)throw Error('任务缺少职责、输入、交付物、验收或依赖，请重新规划。')
  const item={id,node:i,agent:nodeId,title,task,input,deliverable,criteria,dependencies:deps,removed:i<0}
  if(!byNode.has(i))byNode.set(i,[])
  byNode.get(i).push(item)
 }
 const all=Array.from(byNode.values()).flat(),map=new Map(all.map(q=>[q.id,q]))
 for(const task of all)for(const dep of task.dependencies){
  const other=map.get(dep)
  if(!other||other.agent!==task.agent)throw Error('Task 依赖必须指向同一站点的有效任务；跨站依赖由 Team 交接规则负责。')
 }
 // Validate every local DAG, including removed tasks, before approving anything.
 const ordered=new Set()
 while(ordered.size<all.length){
  const next=all.filter(q=>!ordered.has(q.id)&&q.dependencies.every(id=>ordered.has(id)))
  if(!next.length)throw Error('任务依赖存在循环，请重新规划。')
  next.forEach(q=>ordered.add(q.id))
 }
 graph.push(fixed(0,'sys-manager','澄清需求与制定计划',plan[0].task,t.steps[0].out,t.steps[0].gate))
 for(let i=1;i<n;i++){
  const a=t.steps[i],items=byNode.get(i)||[]
  if(a.kind==='人工'||a.arch){graph.push(fixed(i,'sys-node-'+i,a.kind==='人工'?'人工批准':a.out,a.job,a.out,a.gate));continue}
  if(!items.length||items.length>(a.kind==='审核'?1:2))throw Error(a.role+' 的任务数量不符合要求（执行 1–2 个，审核 1 个）。')
  graph.push(...items.map(({removed,...q})=>q))
 }
 graph.push(fixed(n,'sys-final','最终交付验收','核对已通过的任务、产物与审批证据','最终验收结论',managerFinalGate(t)))
 return graph
}
function taskReady(graph,state,node){
 return graph.filter(q=>q.node===node&&['pending','error','retry'].includes(state[q.id]?.status||'pending')&&q.dependencies.every(id=>state[id]?.status==='done'))
}
function taskArtifact(r,q,x,tools=[],attempt=1){
 const status=x.decision==='pass'?'done':x.decision==='reject'?'retry':'blocked'
 const record={artifactId:(r.planVersion||1)+':'+q.id+':'+attempt,taskId:q.id,node:q.node,title:q.title,deliverable:q.deliverable,output:x.output.trim(),evidence:x.evidence.trim(),decision:x.decision,feedback:typeof x.feedback==='string'?x.feedback:'',issue:x.issue,tools,attempt,planVersion:r.planVersion||1,createdAt:new Date().toISOString()}
 r.artifacts??=[]
 r.artifacts.push(record)
 r.taskState[q.id]={status,attempts:attempt,artifact:record.artifactId}
 return record
}
function invalidateTaskGraph(r,to){
 if(!r.taskGraph)return
 for(const q of r.taskGraph)if(q.node>=to){
  const old=r.taskState[q.id]
  r.taskState[q.id]={status:old?.attempts?'retry':'pending',attempts:old?.attempts||0}
 }
}
function validateTaskResult(x){
 if(!['pass','reject','blocked'].includes(x?.decision)||typeof x.output!=='string'||!x.output.trim()||typeof x.evidence!=='string'||!x.evidence.trim())throw Error('Task 返回缺少有效产物、证据或结论，请重试。')
 return x
}
function taskStageResult(r,node){
 const tasks=r.taskGraph.filter(q=>q.node===node),results=tasks.map(q=>taskResult(r,q.id)).filter(Boolean)
 const bad=results.find(x=>x.decision!=='pass')
 if(!bad&&(results.length!==tasks.length||!tasks.every(q=>r.taskState[q.id]?.status==='done')))return null
 const joined=(key)=>results.length===1?results[0][key]:results.map(x=>'### '+x.title+'\n'+x[key]).join('\n\n')
 return {decision:bad?.decision||'pass',output:joined('output'),evidence:joined('evidence'),feedback:bad?.feedback||'',issue:bad?.issue,taskArtifacts:results.map(x=>x.artifactId),tools:results.flatMap(x=>x.tools||[])}
}
async function runTaskNode(r,invoke,changed=()=>{},node=r.i,concurrency=TASK_CONCURRENCY){
 const a=r.t.steps[node],tasks=r.taskGraph.filter(q=>q.node===node)
 if(!tasks.length)throw Error('当前节点没有已批准的 Task。')
 for(;;){
  if(r.control?.signal.aborted)throw Error('运行已停止')
  const result=taskStageResult(r,node)
  if(result)return result
  const ready=taskReady(r.taskGraph,r.taskState,node).slice(0,a.toolRefs?.length||a.mcpRequired?1:concurrency)
  if(!ready.length)throw Error('没有可执行 Task，请检查依赖和状态。')
  const batch=ready.map(async q=>{
   const attempt=(r.taskState[q.id]?.attempts||0)+1
   r.taskState[q.id]={status:'running',attempts:attempt}
   const child={...r,i:node,activeTask:q,activeToolEvents:[],requests:0,mcpCount:r.mcpCount||0}
   const priorMcp=child.mcpCount
   try{
    const pending=invoke(child)
    if(a.toolRefs?.length)r.activeToolEvents=child.activeToolEvents
    changed()
    const x=validateTaskResult(await pending)
    if(r.control?.signal.aborted)return
    taskArtifact(r,q,x,child.activeToolEvents||[],attempt)
   }catch(e){
    if(!r.control?.signal.aborted)r.taskState[q.id]={status:'error',attempts:attempt,error:String(e.message||e).slice(0,200)}
    throw e
   }finally{
    r.requests=(r.requests||0)+(child.requests||0)
    r.mcpCount=(r.mcpCount||0)+Math.max(0,(child.mcpCount||0)-priorMcp)
    if(!child.key&&!r.offline)r.key=''
    if(!r.control?.signal.aborted)changed()
   }
  })
  const settled=await Promise.allSettled(batch)
  const final=taskStageResult(r,node)
  if(final)return final
  const rejected=settled.find(v=>v.status==='rejected')
  if(rejected)throw rejected.reason
 }
}
async function runParallelPair(r,invoke,changed=()=>{}){
 const node=r.i
 if(!parallelPairAt(r.t,node))throw Error('并行组配置无效')
 r.parallelNodes=[node,node+1]
 try{
  const settled=await Promise.allSettled([runTaskNode(r,invoke,changed,node,1),runTaskNode(r,invoke,changed,node+1,1)])
  const bad=settled.find(x=>x.status==='rejected')
  if(bad)throw bad.reason
  return settled.map(x=>x.value)
 }finally{r.parallelNodes=[]}
}

function revisionContext(r){
 const pair=linkedReview(r.t,r.i)
 if(!pair)return undefined
 const history=r.history||[],rejected=history.filter(x=>x.i===pair.review&&x.decision==='reject'&&x.action==='return'&&x.target===r.t.steps[pair.dev].role).at(-1)
 if(!rejected)return undefined
 const round=history.filter(x=>x.i===pair.review).length+1
 const latest=r.valid?.[pair.dev]
 return {round,reviewer:r.t.steps[pair.review].role,author:r.t.steps[pair.dev].role,previousFeedback:(rejected.feedback||rejected.output).slice(0,900),previousEvidence:rejected.evidence.slice(0,500),...(latest?.taskArtifacts?.length?{resubmittedArtifactIds:latest.taskArtifacts}:{}),instruction:r.i===pair.review?'对上游最新修订版逐项复核上一轮意见；不得沿用上次结论。未解决继续 reject。':'根据上一轮评审意见修订完整产物，重新交回同一评审节点。'}
}
function contextFor(r){
 const a=phaseAt(r)
 const boundSkills=(r.library?.skills||[]).filter(x=>a.skillNames.includes(x.name))
 if(a.skillNames.some(name=>!boundSkills.some(s=>s.name===name)))throw Error('当前节点缺少绑定的 Skill，请补全后重新发起任务。')
 const skills=boundSkills.map(x=>x.body).join('\n')
 const role={role:a.role,kind:a.kind,teamRole:!r.i||r.i===r.t.steps.length?'manager':'worker',phase:!r.i?'plan':r.i===r.t.steps.length?'final':'work',job:a.job,out:a.out,gate:a.gate,proof:a.proof,prompt:a.prompt,skills}
 if(r.maint)return maintenanceContext(r,role,skills)
 if(r.interactive&&!r.i){role.roster=(r.base||r.t).steps.map((m,i)=>({nodeId:'s'+(i+1),role:m.role,kind:m.kind,responsibility:m.job,deliverable:m.out,gate:m.gate,parallelWithNext:!!m.parallelWithNext}));if(r.taskScheduler)role.taskPlanning=true}
 if(r.activeTask){
  const q=r.activeTask
  role.job=q.task;role.out=q.deliverable;role.gate=q.criteria.join('\n')
  role.nodeGate=a.gate
  role.prompt=(a.prompt||'')+'\n当前仅执行已批准 Task：'+q.title+'。保留角色边界与整个站点的标准；只交付此 Task 的产物，不自行更改计划。'
 }
 const upstream=r.valid.filter(Boolean).map(({name,output,evidence,tools})=>({name,output,evidence,...(tools?.length?{queries:tools.map(t=>({tool:t.ref,result:t.preview?.slice(0,520)}))}:{})}))
 const q=r.activeTask
 const task=q?{id:q.id,title:q.title,input:q.input,deliverable:q.deliverable,acceptanceCriteria:q.criteria,dependencies:q.dependencies}:r.plan?.[r.i]
 const dependencyArtifacts=q?q.dependencies.map(id=>taskResult(r,id)).filter(Boolean).map(x=>({id:x.taskId,output:x.output,evidence:x.evidence})):undefined
 const finalRequirements=r.taskGraph&&r.i===r.t.steps.length?r.t.steps.filter((_,i)=>r.valid[i]).map(a=>({role:a.role,gate:a.gate})):undefined
 const text=JSON.stringify({goal:r.t.goal,brief:r.text,previous:r.context,upstream,revision:r.feedback,reviewRevision:revisionContext(r),task,dependencyArtifacts,finalRequirements})
 if(JSON.stringify({role,text}).length>17800)throw Error('交接材料过长，请缩短输入或技能说明后重新运行。')
 return {mode:'step',role,text}
}
function sampleStep(r){
 if(r.t.steps[r.i]?.arch)return {output:'依赖状态契约明确，只增加缺失的测试覆盖，不改动任务调度核心。仅静态审查。',decision:'pass',evidence:'离线示例：需求范围与状态验收矩阵。'}
 let i=r.sw&&r.i>1?r.i-1:r.i,output=sampleRuns[r.t.demo][i],bad=!r.rework
 if(r.t.demo===3){
  if(bad&&i===1)output=output.replace('提高 6 个百分点','提高 6%')
  if(bad&&i===3)return {decision:'reject',feedback:'请区分百分点与相对增长，并复核竞品范围。',output:'可见度差值单位错误。',evidence:'24% − 18% = 6 个百分点，并非增长 6%。'}
  return {decision:'pass',output,evidence:'虚构离线演示｜'+(phaseAt(r).proof||'已核对示例材料')}
 }
 if(r.t.demo===2){
  if(bad&&i===1)output=output.replace('下降 1.1 个百分点','下降 1.1%')
  if(bad&&i===2)return {decision:'reject',feedback:'请改为下降 1.1 个百分点，并明确相对降幅。',output:'总转化率差值单位错误。',evidence:'3.6% − 2.5% = 1.1 个百分点，相对下降约 30.56%。'}
  if(!bad&&i===1)output+='\n总转化率相对下降约 30.56%。'
  return {decision:'pass',output,evidence:['两期均为同一站点、按用户去重','按访问、下单、支付人数重新计算','360 / 10000 = 3.6%，300 / 12000 = 2.5%','下单持平，优先复核支付环节','人工确认','采用已复核的数字与已批准的优先级','周报、漏斗表和行动清单齐全'][i]}
 }
 if(bad&&i===1)output=r.t.demo?output.replace(',"skipped"',''):output.replace(' Seats are limited.','')
 if(r.t.demo===1&&i===1&&!bad)output='修订版：补齐 skipped 依赖状态的反例，重新提交代码评审。\n'+output
 const currentDraft=r.t.demo===1&&i===2?r.valid?.[r.i-1]?.output:undefined
 const lacksSkipped=currentDraft===undefined?bad:!currentDraft.includes('"skipped"')
 if(i===2&&(r.t.demo===1?lacksSkipped:bad)){
  const feedback=r.t.demo?'回归断言遗漏 skipped 状态，请补充该依赖不能通过的反例。':'文案遗漏库存限制，请添加 Seats are limited.'
  return {decision:'reject',output:feedback,evidence:r.t.demo?'静态检查：状态数组缺少 "skipped"；skipped 不等于 done，必须有断言证明 child 不可调度。':'简报明确要求座位有限',feedback,...(r.t.demo===1?{issue:'implementation'}:{})}
 }
 if(r.t.demo===1&&i===2)return {decision:'pass',output:'复审通过：上一轮问题已修复。最新草案已包含 "skipped" 反例。\n'+output,evidence:'静态复验（离线）：skipped 与其他未完成状态均预期得到 0 个可调度 Task；仅 done 的依赖允许调度。未实际执行测试。'}
 return {decision:'pass',output,evidence:(r.t.demo===1?'离线示例（未查询 GitHub）｜':'')+(phaseAt(r).proof||'核验记录见上文')}
}

// Only the scheduler may attach tool evidence, artifact IDs, approval or routing state.
function modelResult(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('模型返回格式有误，请重试当前步骤。')
 const {decision,output,evidence,feedback,issue,risk,size,tasks,assignments,call}=value
 return {decision,output,evidence,feedback,issue,risk,size,tasks,assignments,call,...Object.fromEntries(['type','owner','title','read','edits','questions'].filter(k=>k in value).map(k=>[k,value[k]]))}
}
async function requestStep(r,io){
 if(r.offline){
  r.activeToolEvents=[];
  if(r.activeTask?.id==='counts')return {decision:'pass',output:'访问 10,000 → 12,000（+20%）；下单 1,200 → 1,200（持平）；支付 360 → 300（−60，−16.67%）。',evidence:'两周演示原始人数，按同一口径计算。'}
  if(r.activeTask?.id==='rates')return {decision:'pass',output:'访问 → 下单：12% → 10%，下降 2 个百分点。\n下单 → 支付：30% → 25%，下降 5 个百分点。\n访问 → 支付：3.6% → 2.5%，'+(r.rework?'下降 1.1 个百分点，相对下降约 30.56%。':'下降 1.1%。'),evidence:'两周虚构数据；按下单/访问、支付/下单、支付/访问复算。'}
  return sampleStep(r)
 }
 const a=phaseAt(r),base=contextFor(r),refs=a.toolRefs||[]
 r.activeToolEvents=[]
 if(!refs.length){
  if(a.mcpRequired)throw Error('此角色需要真实 MCP 数据。请在该节点配置中绑定查询工具后重新运行。')
  return modelResult(await io.model(r,base))
 }
 const available=[],secrets=new Map()
 for(const id of refs){
  const m=(r.library?.servers||[]).find(x=>id.startsWith(x.name+'/'))
  const name=m?id.slice(m.name.length+1):'',entry=m?.catalog?.find(x=>x.name===name)
  if(!entry||!m.consent||m.transport!=='Streamable HTTP')throw Error('工具 '+id+' 未完成可执行连接，请在该节点配置中连接服务并发现工具。')
  if(!secrets.has(m.endpoint)){
   const secret=await io.secret(m)
   if(secret===null)throw Error('请为 '+m.name+' 重新连接凭证。')
   secrets.set(m.endpoint,secret)
  }
  available.push({id,m,name,description:entry.description,inputSchema:entry.inputSchema})
 }
 if(available.length>12)throw Error('单角色最多绑定 12 个查询工具，请缩小选择范围。')
 const tools=available.map(({id,m,description,inputSchema})=>({id,description,inputSchema,...(m.endpoint===GH_MCP?{repository:m.repoScope}:{})}))
 if(a.mcpRequired==='github'){const g=available.find(t=>t.m.endpoint===GH_MCP&&t.name==='get_file_contents'&&githubScope(t.m.repoScope));if(!g)throw Error('请绑定已连接的 GitHub 文件读取工具。');base.role.prompt+='\n仅可读取已授权仓库 '+g.m.repoScope+'；每次查询的 owner、repo 参数必须分别匹配该仓库。不得推送或写入。文件读取结果若被截断，只可引用确实可见的部分；信息不足必须 blocked，不能声称读完整个文件。'}
 const observations=[],successful=[]
 for(let round=0;round<=8;round++){
  const body={...base,mode:'mcp-step',text:JSON.stringify({...JSON.parse(base.text),tools,observations})}
  if(JSON.stringify(body).length>115000)throw Error('查询数据或工具定义过长，请缩小范围。')
  const x=modelResult(await io.model(r,body))
  if(!x?.call){
   if(String(x?.decision||'').trim().toLowerCase()==='pass'){
    if(typeof x.evidence!=='string'||!x.evidence.trim())throw Error('缺少本次查询的验收依据。')
    const needed=a.mcpRole==='visibility'?PW_VIS:a.mcpRole==='competitor'?PW_COMP:null
    if(!successful.length||needed&&!successful.some(t=>t.m.endpoint===PW_MCP&&needed.has(pwName(t.name)))||a.mcpRequired==='github'&&!successful.some(t=>t.m.endpoint===GH_MCP&&t.name==='get_file_contents'&&t.fileRead))throw Error('缺少该角色所需的实际查询证据，不能标记通过。')
    x.evidence+='\n'+(observations.some(o=>o.source==='browser-reported')?'MCP 查询（含浏览器中转的客户端报告）':'实际 MCP 查询')+'：'+successful.map(t=>t.id).join('、')+'。原始响应摘要见本节点记录。'
   }
   return x
  }
  const t=available.find(t=>t.id===x.call.id),args=x.call.arguments
  if(round===8||((r.mcpCount||0)>=24&&!io.replaying?.()))throw Error('MCP 查询达到安全上限，请缩小分析范围。')
  if(!t||!args||typeof args!=='object'||Array.isArray(args)||JSON.stringify(args).length>12000)throw Error('模型请求了未绑定的工具或无效参数。')
  if([...secrets.values(),r.key].some(v=>v&&JSON.stringify(args).includes(v)))throw Error('已拦截含凭证的工具参数。')
  const ev={ref:t.id,status:'running'}
  r.activeToolEvents.push(ev)
  if(!io.replaying?.())r.mcpCount=(r.mcpCount||0)+1
  try{
   const d=await io.mcp(t.m,'call',secrets.get(t.m.endpoint),t.name,args,r.control.signal)
   let result=d.text
   for(const secret of [...secrets.values(),r.key])result=redactMcp(result,secret)
   const short=result.length>5200?result.slice(0,5200)+'\n[摘要截断]':result
   ev.status='done';ev.preview=short;if(d.source==='browser'){ev.source='browser';ev.preview='[浏览器中转 · 客户端报告] '+short}
   observations.push({id:t.id,arguments:args,result:short,source:d.source==='browser'?'browser-reported':'server',truncated:d.truncated||result.length>5200})
   if(result.trim()&&!/^\s*(\[\]|\{\}|null|""|\[\{"type":"text","text":""\}\])\s*$/.test(result))successful.push({...t,fileRead:typeof args.path==='string'&&args.path.trim()!==''&&args.path!=='/'&&!args.path.endsWith('/')})
  }catch(e){ev.status='error';ev.preview=redactMcp(e.message,secrets.get(t.m.endpoint));throw Error(ev.preview)}
 }
}

function transition(r,x){
 const a=phaseAt(r),i=r.i
 let decision=String(x?.decision||'').trim().toLowerCase()
 if(!['pass','reject','blocked'].includes(decision)||typeof x.output!=='string'||!x.output.trim()||typeof x.evidence!=='string'||!x.evidence.trim())throw Error('回复缺少结论、产物或证据。可重试此步骤。')
 if(i===r.t.steps.length&&decision==='pass'){
  const gaps=managerEvidenceGaps(r)
  if(gaps.length){decision='blocked';x={...x,feedback:'平台检查发现缺少有效交付证据：'+gaps.join('、'),output:'最终验收未通过。\n'+x.output}}
 }
 if(decision==='pass'&&!i&&r.interactive)dispatchPlan(r,x)
 if(r.taskGraph){
  const fixed=r.taskGraph.find(q=>q.node===i&&(i===0||i===r.t.steps.length||a.kind==='人工'))
  if(fixed)taskArtifact(r,fixed,{...x,decision},r.activeToolEvents||[],(r.taskState[fixed.id]?.attempts||0)+1)
 }
 const record={i,name:a.role,job:a.job,deliverable:a.out,gate:a.gate,kind:a.kind,output:x.output.trim(),evidence:x.evidence.trim(),decision,feedback:typeof x.feedback==='string'?x.feedback:'',tools:x.tools||r.activeToolEvents||[],taskArtifacts:x.taskArtifacts||r.taskGraph?.filter(q=>q.node===i).map(q=>r.taskState[q.id]?.artifact).filter(Boolean)||[]}
 r.activeToolEvents=[]
 r.history.push(record)
 const override=decision==='reject'&&i<r.t.steps.length&&r.sw&&['design','requirements','unclear'].includes(x.issue)?0:undefined
 const resolution=routeOutcome(r,i,decision,override)
 record.action=resolution.action
 if(resolution.action==='pass'){
  r.valid[i]=record
  r.skipped??=[]
  for(let j=i+1;j<resolution.to&&j<r.t.steps.length;j++){
   if(!r.skipped.includes(j))r.skipped.push(j)
   for(const q of r.taskGraph||[])if(q.node===j)r.taskState[q.id]={status:'skipped',attempts:r.taskState[q.id]?.attempts||0}
  }
  r.i=resolution.to;r.feedback=''
  record.target=r.t.steps[r.i]?.role||(r.i===r.t.steps.length?'最终核验':'交付完成')
 }else if(resolution.action==='return'){
  const to=resolution.to
  record.target=r.t.steps[to].role
  if(!to)r.approved=false
  r.feedback='请重做。审核意见：'+record.output+' '+record.feedback+'。上版产物：'+(r.valid[to]?.output||'尚无产物')
  invalidateTaskGraph(r,to);r.valid.length=Math.min(r.valid.length,to);r.skipped=(r.skipped||[]).filter(j=>j<to);r.i=to
 }
 return resolution.status
}



export {dispatchPlan,buildTaskGraph,taskReady,runTaskNode,runParallelPair,contextFor,sampleStep,transition,requestStep}
