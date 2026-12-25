import fs from 'node:fs'
const source=fs.readFileSync('studio.html','utf8').replace(
 '<link rel="stylesheet" href="studio-mobile.css">',
 ()=>'<style>'+fs.readFileSync('studio-mobile.css','utf8')+'</style>'
)
const shared=source.slice(source.indexOf('/* MCP_SHARED_BEGIN */'),source.indexOf('/* MCP_SHARED_END */'))
const unit=fs.readFileSync('scripts/collect-unit.mjs','utf8')
 .replace(/^const tests=.*$/m,"const tests=fs.readdirSync('.').filter(p=>p==='test.mjs'||p.endsWith('-test.mjs')&&p!=='team-test.mjs')")
 .replace('./scripts/studio-coverage.mjs','./.studio-map.mjs')
 .replace('fs.writeFileSync(\'coverage/lcov.info\',mapped)',"fs.writeFileSync('coverage/lcov.info',mapped.replaceAll('SF:dist/server/index.js','SF:worker.js'))")
const helpers={'.studio-unit.mjs':unit,'.studio-map.mjs':fs.readFileSync('scripts/studio-coverage.mjs','utf8')}
const runner=fs.readFileSync('scripts/studio-runner.mjs','utf8').replace('/*__TEST_HELPERS__*/null',()=>JSON.stringify(helpers))
fs.writeFileSync('worker/entry.generated.mjs','const runnerSource='+JSON.stringify(runner)+';const html='+JSON.stringify(source)+';\n'+shared+'\n'+fs.readFileSync('worker/index.js','utf8'))
