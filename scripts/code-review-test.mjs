import {fixture} from './runtime-fixture.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const ui=fs.readFileSync('studio.html','utf8').split('<script>')[1].split('</script>')[0]
const {teams,transition,sampleStep,contextFor,runTaskNode,linkedReview,taskResult}=fixture()
const {reviewEvent,reviewTrailHTML}=new Function('E','linkedReview',ui.slice(ui.indexOf('function reviewEvent('),ui.indexOf('function unit13('))+';return {reviewEvent,reviewTrailHTML}')(String,linkedReview)
const pass={decision:'pass',output:'批准草案',evidence:'人工审批'}
const run=()=>({interactive:true,taskScheduler:true,t:structuredClone(teams.find(t=>t.demo===1)),text:'代码审查',offline:true,i:0,history:[],valid:[],feedback:'',rework:0,requests:0,control:new AbortController()})
const step=async r=>transition(r,await runTaskNode(r,async c=>sampleStep(c)))
let r=run()
transition(r,sampleStep(r));r.awaitPlan=false;r.approved=true
await step(r) // architecture
const dev=r.i,review=dev+1,test=review+1
assert.deepEqual(linkedReview(r.t,dev),{dev,review})
await step(r) // draft v1
assert.equal(r.i,review)
assert.doesNotMatch(r.valid[dev].output,/"skipped"/)
assert.match(reviewTrailHTML(r),/初稿 v1/)
assert.equal(await step(r),'') // reject v1
assert.equal(r.i,dev)
assert.equal(r.valid[dev],undefined,'v1 is no longer valid')
assert.equal(r.valid[review],undefined)
assert(r.taskGraph.filter(q=>q.node>=test).every(q=>r.taskState[q.id].status==='pending'),'test cannot run after reject')
const reject=r.history.at(-1)
assert.equal(reject.decision,'reject')
assert.equal(reject.target,'开发工程师')
assert.match(reject.feedback,/skipped/)
assert.match(reviewEvent(r,review,r.history.length-1,reject).label,/Reject/)
assert.match(reviewEvent(r,dev,r.history.length).label,/修复中 · v2/)
assert.match(JSON.parse(contextFor(r).text).reviewRevision.previousFeedback,/skipped/)
await step(r) // revised version v2
assert.equal(r.i,review)
const revised=r.valid[dev]
assert.match(revised.output,/"skipped"/)
assert.equal(r.taskState[r.taskGraph.find(q=>q.node===dev).id].attempts,2)
const ctx=JSON.parse(contextFor(r).text)
assert.match(ctx.reviewRevision.previousFeedback,/skipped/)
assert.match(ctx.reviewRevision.instruction,/逐项复核/)
assert(ctx.upstream.some(x=>x.name==='开发工程师'&&x.output===revised.output))
assert.match(reviewEvent(r,dev,r.history.length-1,revised).label,/重新提交 · v2/)
assert.match(reviewEvent(r,review,r.history.length).label,/复审中 · 第 2 轮/)
await step(r)
assert.equal(r.i,test)
assert.equal(r.valid[review].decision,'pass')
assert.match(reviewEvent(r,review,r.history.length-1,r.valid[review]).label,/Approved · 第 2 轮/)
assert.match(reviewTrailHTML(r),/初稿 v1.*Reject.*修订 v2.*Approved/)
const devTask=r.taskGraph.find(q=>q.node===dev)
assert.equal(r.artifacts.filter(a=>a.taskId===devTask.id).length,2)
assert.match(taskResult(r,devTask.id).output,/"skipped"/)
while(r.i<r.t.steps.length){if(r.t.steps[r.i].kind==='人工')transition(r,pass);else await step(r)}
assert.equal(transition(r,sampleStep(r)),'已交付')
assert.equal(r.rework,1)
assert(r.taskGraph.every(q=>r.taskState[q.id].status==='done'))
// If a repair is incomplete, reviewers may reject again; retry limit blocks forever loops.
r=run();transition(r,sampleStep(r));r.awaitPlan=false;r.approved=true;await step(r)
for(let attempt=1;attempt<=3;attempt++){
 await runTaskNode(r,async()=>({decision:'pass',output:'仍然遗漏该状态',evidence:'补丁草案'})).then(x=>transition(r,x))
 const reviewerAnswer=sampleStep(r)
 assert.equal(reviewerAnswer.decision,'reject')
 const status=transition(r,await runTaskNode(r,async()=>reviewerAnswer))
 assert.equal(status,attempt===3?'返工达上限':'')
}
console.log('Code review: Reject → rollback → explicit feedback → revised v2 → independent re-review → Approved → test → delivery, and retry limit passed')
