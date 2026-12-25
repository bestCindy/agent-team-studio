import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
const tests=fs.readdirSync('scripts').filter(p=>p.endsWith('test.mjs')&&!p.includes('runtime-test')&&!p.includes('e2e')).map(p=>'scripts/'+p)
fs.mkdirSync('coverage',{recursive:true})
const result=spawnSync(process.execPath,['--import','./scripts/studio-coverage.mjs','--test','--experimental-test-coverage','--test-reporter=lcov','--test-reporter-destination=coverage/units.tmp','--test-reporter=spec','--test-reporter-destination=stdout',...tests],{stdio:'inherit'})
if(result.status!==0)process.exit(result.status||1)
const report=fs.readFileSync('coverage/units.tmp','utf8')
const counts=new Map()
let mapped=report.replace(/^SF:coverage\/studio\.html\.units-([\d_-]+)\.mjs\r?\n([\s\S]*?)^end_of_record\r?\n?/gm,(_,mapping,body)=>{
 const entries=mapping.split('-').map(s=>s.split('_').map(Number))
 for(const [,num,hits] of body.matchAll(/^DA:(\d+),(\d+)/gm)){
  const index=Number(num)-2
  const match=entries.find(([i,,len])=>index>=i&&index<i+len)
  if(!match)continue
  const row=match[1]+index-match[0]
  counts.set(row,(counts.get(row)||0)+Number(hits))
 }
 return ''
})
if(counts.size)mapped+='\nSF:studio.html\n'+[...counts].sort(([a],[b])=>a-b).map(([n,c])=>'DA:'+n+','+c).join('\n')+'\nend_of_record\n'
fs.writeFileSync('coverage/lcov.info',mapped)

