import fs from 'node:fs'
import assert from 'node:assert/strict'
const ui=fs.readFileSync('studio.html','utf8').split('<script>')[1].split('</script>')[0]
import {transition,routeErrors,routeFor,managerFinalPhase} from '../worker/delivery.mjs'
const exportRoute=new Function('routeFor',ui.slice(ui.indexOf('function exportRoute('),ui.indexOf('function download('))+';return exportRoute')(routeFor)
const t={goal:'result',maxRework:5,steps:[{role:'协调',kind:'执行'},{role:'分析',kind:'执行',rules:{pass:3,reject:1,limit:1}},{role:'选配',kind:'执行'},{role:'审核',kind:'审核',back:1,rules:{blocked:1}},{role:'审批',kind:'人工',rules:{reject:1}},{role:'交付',kind:'执行'}]}
const start=()=>({t:structuredClone(t),i:0,history:[],valid:[],rework:0,feedback:''})
const run=(r,decision='pass')=>transition(r,{decision,output:'产物',evidence:'证据'})
assert.deepEqual(routeErrors(t),[])
let r=start();run(r);run(r,'reject');assert.equal(r.i,1);assert.equal(r.rework,1)
assert.equal(run(r,'reject'),'返工达上限')
r=start();run(r);run(r);assert.equal(r.i,3);assert.deepEqual(r.skipped,[2]);assert.equal(r.valid[2],undefined)
run(r,'blocked');assert.equal(r.i,1);assert.equal(r.history.at(-1).target,'分析')
run(r);run(r);assert.equal(r.i,4);run(r,'reject');assert.equal(r.i,1)
run(r);run(r);run(r);run(r);assert.equal(r.i,6);assert.equal(run(r),'已交付')
assert.deepEqual(r.valid.filter(Boolean).map(x=>x.i),[0,1,3,4,5,6])
assert.equal(routeFor(t,3,'reject'),'pause')
assert.equal(exportRoute(t,1,'pass'),'s4')
assert.equal(exportRoute(t,3,'blocked'),'s2')
assert.equal(exportRoute(t,5,'pass'),'final_check')
const invalid=structuredClone(t);invalid.steps[1].rules.pass='final';assert(routeErrors(invalid).some(e=>e.includes('审批')))
const plain=structuredClone(t);plain.steps[1].rules={};plain.steps[3].rules={};assert.equal(routeFor(plain,1,'pass'),2);assert.equal(routeFor(plain,3,'reject'),'pause')
r=start();r.t.steps[0].rules={blocked:'stop'};assert.equal(run(r,'blocked'),'已停止')
r=start();r.t.steps[0].rules={reject:0,limit:1};run(r,'reject');assert.equal(r.i,0);assert.equal(run(r,'reject'),'返工达上限')
console.log('Optional rules, forward skip, rejection, blocked, approval rollback, retry limits, export, default route and gate guard passed')

// The Team Manager may not close a task without the actual path's evidence.
r=start();r.i=t.steps.length
assert.equal(run(r),'待人工处理')
assert.equal(r.history.at(-1).decision,'blocked')
assert.match(r.history.at(-1).feedback,/缺少有效交付证据/)
r=start();run(r);run(r);run(r);run(r);run(r)
assert.equal(r.i,t.steps.length)
assert.equal(run(r),'已交付','Optional skipped worker must not be treated as missing evidence')
r=start();run(r);run(r);run(r);run(r);run(r)
r.sw=true
assert.equal(transition(r,{decision:'reject',output:'缺材料',evidence:'未达标',issue:'design'}),'待人工处理')
assert.equal(r.i,t.steps.length,'Final acceptance must pause instead of rerouting via software heuristic')
const manager=t.steps[0]
manager.managerFinalGate='最终报告须与审批版本一致'
manager.managerFinalPrompt='逐项核对版本号'
assert.match(managerFinalPhase(t).gate,/最终报告须与审批版本一致/)
assert.match(managerFinalPhase(t).prompt,/逐项核对版本号/)
assert.deepEqual(managerFinalPhase(t).toolRefs,[])
console.log('Team Manager final evidence, optional path, pause and configurable acceptance guard passed')
