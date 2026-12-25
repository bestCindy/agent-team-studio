import assert from 'node:assert/strict'
import {test} from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {pathToFileURL} from 'node:url'
import {provision, bindOrigin, stage, smoke} from './cloudflare.mjs'
import {preset} from '../worker/runtime-core.generated.mjs'
import worker from '../worker/index.js'
import './validate-artifact.mjs'

const env = {CLOUDFLARE_ACCOUNT_ID:'1'.repeat(32),CLOUDFLARE_API_TOKEN:'fixture-only',GITHUB_SHA:'a'.repeat(40)}
const origin = 'https://agent-team-studio-api.test-acct.workers.dev'
const db = {name:'agent-team-studio-runs',uuid:'12345678-1234-1234-1234-123456789012'}
const fake = (rows = [db], subdomain = 'test-acct') => async (url, req) => {
  assert.equal(req.headers.Authorization, 'Bearer fixture-only')
  assert.equal(req.redirect, 'error')
  const base = 'https://api.cloudflare.com/client/v4/accounts/' + env.CLOUDFLARE_ACCOUNT_ID
  if (url === base + '/workers/subdomain') return Response.json({success:true,result:{subdomain}})
  if (url === base + '/d1/database?name=' + db.name) return Response.json({success:true,result:rows})
  assert.equal(url,base+'/d1/database')
  assert.equal(req.method,'POST')
  assert.deepEqual(JSON.parse(req.body), {name:db.name})
  return Response.json({success:true,result:db})
}

test('Create D1 once, validate credentials and limit binding to the correct workers.dev host', async () => {
  const previous = await provision(env, fake())
  const fresh = await provision(env, fake([{...db,name:db.name+'-old'}]))
  assert.deepEqual(fresh,previous)
  assert.equal(fresh.origin,origin)
  assert.equal(fresh.config.d1_databases[0].database_id,db.uuid)
  assert.equal(fresh.config.d1_databases[0].binding,'DB')
  assert.equal(fresh.config.vars.STUDIO_REVISION,env.GITHUB_SHA)
  assert.ok(fresh.config.compatibility_flags.includes('fetch_redirect_error'))
  assert.ok(!JSON.stringify(fresh).includes(env.CLOUDFLARE_API_TOKEN))
  await assert.rejects(provision({},fake()),/CLOUDFLARE_API_TOKEN/)
  await assert.rejects(provision(env,()=>Response.json({success:false},{status:403})),/HTTP 403/)
  await assert.rejects(provision(env,fake([],null)),/Register/)
  await assert.rejects(provision(env,fake([db,db])),/Ambiguous/)
  await assert.rejects(provision(env,fake([{...db,uuid:'bogus'}])),/Invalid D1/)
  for(const sub of ['acct.evil','acct:999','user@localhost','x/path','x?y','-test','a\nx']) {
    await assert.rejects(provision(env,fake([],sub)),/Invalid Studio/)
  }
  assert.throws(()=>bindOrigin('missing',origin),/marker/)
})

test('Worker confirms its deployed revision and accepts only own and Pages origins', async()=>{
  const req = from => worker.fetch(new Request(origin+'/api/health',{headers:{origin:from}}),{STUDIO_REVISION:env.GITHUB_SHA,DB:{}})
  assert.equal((await (await req(origin)).json()).revision,env.GITHUB_SHA)
  assert.equal((await req('https://bestcindy.github.io')).status,200)
  assert.equal((await req('https://untrusted.example')).status,403)
})

test('Bind a production build, then check CORS, runner and actual graph writes in SQLite without a model', async t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-cf-'))
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true}))
  const out = name => path.join(dir,'dist',name)
  fs.mkdirSync(out('pages'),{recursive:true})
  fs.mkdirSync(out('server'))
  fs.writeFileSync(path.join(dir,'package.json'),'{"type":"module"}')
  fs.copyFileSync('studio.html',out('pages/index.html'))
  fs.copyFileSync('dist/server/index.js',out('server/index.js'))
  stage(await provision(env,fake()), dir)
  const read=file=>fs.readFileSync(out(file),'utf8')
  assert.equal(read('pages/index.html'),bindOrigin(fs.readFileSync('studio.html','utf8'),origin))
  assert.equal(read('pages/api-origin.txt').trim(),origin)
  assert.equal(read('pages/revision.txt').trim(),env.GITHUB_SHA)
  assert.ok(!read('server/index.js').includes('studio-api.invalid'))
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'wrangler.generated.json'))).name,'agent-team-studio-api')
  const app=(await import(pathToFileURL(out('server/index.js')))).default
  const sqlite=new DatabaseSync(':memory:')
  t.after(()=>sqlite.close())
  sqlite.exec(fs.readFileSync('drizzle/0000_team_runs.sql','utf8'))
  const DB={prepare:sql=>({bind:(...args)=>({first:()=>sqlite.prepare(sql).get(...args),run:()=>({meta:sqlite.prepare(sql).run(...args)})})})}
  const send=async (url, init)=>{
    assert.equal(new URL(url).origin,origin)
    assert.equal(init.redirect,'error')
    assert.equal(new Headers(init.headers).has('Authorization'),false)
    return app.fetch(new Request(url,init),{DB, STUDIO_REVISION:env.GITHUB_SHA})
  }
  let retries=0
  await smoke(origin,env.GITHUB_SHA,preset(1),async (...args)=>retries ? send(...args) : new Response('',{status:503}),async ms=>{assert.equal(ms,5000);retries++})
  assert.equal(retries,1)
  assert.equal(sqlite.prepare('SELECT revision FROM team_runs').get().revision,2)
  await assert.rejects(smoke(origin,'stale',preset(1),send,async()=>{}),/mismatch/)
  await assert.rejects(smoke(origin,env.GITHUB_SHA,preset(1),(url,init)=>url.endsWith('/studio-runner.mjs') ? new Response('wrong endpoint') : send(url,init),async()=>{}),/Runner URL/)
})

test('No deployment credentials in Studio jobs or PR verification',()=>{
  const workflow=fs.readFileSync('.github/workflows/pages.yml','utf8')
  const runner=fs.readFileSync('.github/workflows/studio-cloud.yml','utf8')
  const [verify,release]=workflow.split('\n  worker:')
  assert.doesNotMatch(verify+runner,/CLOUDFLARE_API_TOKEN/)
  assert.match(release,/github\.ref == 'refs\/heads\/main' && github\.event_name != 'pull_request'/)
  assert.match(release,/migrations apply DB --remote[\s\S]*deploy --no-bundle[\s\S]*await smoke[\s\S]*upload-pages-artifact[\s\S]*needs: worker/)
  assert.match(runner,/sha256sum -c -[\s\S]*api-origin\.txt[\s\S]*bindOrigin/)
})
