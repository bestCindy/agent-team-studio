// The scheduler owns station ids. The planner can assign work only to
// development stations; reviews, checks and approvals run separately.
export const owners=['frontend','backend','ai']
const names=new Map([
 ['frontend','frontend'],['fe','frontend'],['前端','frontend'],
 ['backend','backend'],['be','backend'],['后端','backend'],
 ['ai','ai'],['人工智能','ai']
])
export function ownerId(value){
 if(typeof value!=='string')return undefined
 const name=value.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g,'')
 return names.get(name.replace(/(?:(?:开发)?工程师|开发|engineer|developer)$/,''))
}

export const dispatchPrompt='只给实际需要的开发岗位派工。tasks 是按岗位分组的对象，只允许 frontend（前端）、backend（后端）、ai（AI）三个键。无任务的岗位省略。同一岗位的多个子任务按顺序写入同一个 task，包含相应单测。dependencies 只填本次其他岗位的键，无依赖填 []。独立评审、单测验证、E2E、审批与交付由系统安排。示例 {"tasks":{"frontend":{"task":"修改界面并补充单测","dependencies":[]}}}。根据本次需求选择岗位，不照抄示例。'
function check(ok,message){
 if(!ok)throw Object.assign(Error('派工计划无效。'+message),{invalidPlan:true})
}
function entries(tasks){
 // Existing sessions and offline examples can still emit the original list.
 if(Array.isArray(tasks))return tasks
 check(tasks&&typeof tasks==='object','请用任务表分配开发工作。')
 return Object.entries(tasks).flatMap(([key,value])=>{
  if(value===null&&ownerId(key))return []
  if(typeof value==='string')return [{owner:key,task:value}]
  check(value&&typeof value==='object'&&!Array.isArray(value),'请为每个开发岗位填写任务内容。')
  check(value.owner===undefined||ownerId(value.owner)===ownerId(key),'岗位名称与任务负责人不一致。')
  return [{...value,owner:key}]
 })
}

export function assignments(tasks){
 const rows=entries(tasks)
 check(rows.length,'至少需要一项开发任务。')
 const groups=new Map(),ids=new Map()
 for(const [index,row] of rows.entries()){
  const owner=ownerId(row?.owner)
  check(owner,'第 '+(index+1)+' 项的岗位无法识别。开发岗位仅限 frontend、backend、ai。测试和评审由后续节点执行。')
  check(typeof row.task==='string'&&row.task.trim(),'第 '+(index+1)+' 项缺少具体任务。')
  if(row.id!==undefined){
   const id=row.id
   check(typeof id==='string'&&id.trim()&&!ids.has(id)&&(!ownerId(id)||ownerId(id)===owner),'任务编号重复或与岗位冲突。')
   ids.set(id,{owner,index})
  }
  if(!groups.has(owner))groups.set(owner,{owner,parts:new Set(),dependencies:new Set()})
  groups.get(owner).parts.add(row.task.trim())
 }
 for(const [index,row] of rows.entries()){
  const owner=ownerId(row.owner)
  const dependencies=row.dependencies===undefined?[]:row.dependencies
  check(Array.isArray(dependencies),'请将依赖填入数组，没有依赖时填 []。')
  for(const ref of dependencies){
   const prior=ids.get(ref)
   const target=prior?.owner||ownerId(ref)
   // A dependency on a preceding subtask is fulfilled by the merged order.
   // Do not erase a self-edge, a reverse edge or an ambiguous role reference.
   if(target===owner&&prior&&prior.index<index&&!ownerId(ref))continue
   check(groups.has(target),owner+' 依赖了未分配的岗位或任务。请检查依赖关系。')
   check(target!==owner,owner+' 不能依赖自己。请把同一岗位的步骤按顺序写在一起。')
   groups.get(owner).dependencies.add(target)
  }
 }
 return [...groups.values()].map(({owner,parts,dependencies})=>{
  const task=[...parts].join('\n')
  check(task.length<=1000,owner+' 的任务合计超过 1000 字，请精简并保留验收条件。')
  return {owner,task,dependencies:[...dependencies]}
 })
}
