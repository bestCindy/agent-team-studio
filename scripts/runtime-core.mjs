import fs from 'node:fs'
// Single source of truth for the existing package format and rule semantics.
// Generate an ESM module from the legacy single-file UI until its next modularization.
const html=fs.readFileSync('studio.html','utf8')
const between=(a,b)=>{const start=html.indexOf(a),end=html.indexOf(b,start);if(start<0||end<0)throw Error('Missing runtime boundary: '+a);return html.slice(start,end)}
const seed=between('let seed=','function softwareTemplateFingerprint(')
  .replace(/let teams=seed\.map\(mk\)[^\n]*\ntry\{[^\n]*\n/,'')
const rules=between('function configuredRules(','const team=()=>')
const shared=between('/* MCP_SHARED_BEGIN */','/* MCP_SHARED_END */')
const phase=between('function phaseAt(','function approveRun(')
const taskRef=between('function taskResult(','function textRows(')
const demo=between('function unchangedDemo(','function runForm(')
fs.writeFileSync('worker/runtime-core.generated.mjs',[
 shared,seed,rules,phase,taskRef,demo,
 'export {seed,preset,scenarios,routeErrors,routeFor,routeOutcome,retryCap,phaseAt,managerFinalGate,managerFinalPhase,managerEvidenceGaps,parallelPairAt,linkedReview,taskResult,scopeSheet,unchangedDemo,githubScope,githubKey,GH_MCP,PW_MCP,PW_VIS,PW_COMP,pwName,mcpAllowed,redactMcp,publicMcpUrl}'
].join('\n'))
