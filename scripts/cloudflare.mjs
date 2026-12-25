import fs from 'node:fs'
import path from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'

const service = 'agent-team-studio-api'
const database = 'agent-team-studio-runs'
const pages = 'https://bestcindy.github.io'
const marker = 'https://studio-api.invalid'

function requireValue(ok, message) {
  if (!ok) throw new Error(message)
}

export function bindOrigin(text, origin) {
  requireValue(/^https:\/\/agent-team-studio-api\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.workers\.dev$/.test(origin), 'Invalid Studio Worker origin')
  requireValue(text.includes(marker), 'API address marker missing from build')
  return text.replaceAll(marker, origin)
}

// Only this provisioning step and Wrangler receive the account token.
export async function provision(env, send = fetch) {
  const {CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, GITHUB_SHA: revision} = env
  requireValue(/^[0-9a-f]{32}$/.test(account) && token && /^[0-9a-f]{40}$/.test(revision), 'Check CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN and GITHUB_SHA')
  const call = async (resource, body) => {
    const response = await send('https://api.cloudflare.com/client/v4/accounts/' + account + resource, {
      method: body ? 'POST' : 'GET', headers: {Authorization:'Bearer ' + token, 'Content-Type':'application/json'},
      body: JSON.stringify(body), redirect:'error', signal:AbortSignal.timeout(20000)
    })
    const data = await response.json()
    requireValue(response.ok && data.success && data.result, 'Cloudflare request failed for ' + resource + ' (HTTP ' + response.status + '). Check permissions and workers.dev registration.')
    return data.result
  }
  const {subdomain} = await call('/workers/subdomain')
  requireValue(typeof subdomain === 'string', 'Register a workers.dev subdomain before deploying')
  const origin = bindOrigin(marker, 'https://' + service + '.' + subdomain + '.workers.dev')
  const matches = (await call('/d1/database?name=' + database)).filter(row => row.name === database)
  requireValue(matches.length <= 1, 'Ambiguous D1 database')
  const db = matches[0] || await call('/d1/database', {name:database})
  requireValue(db.name === database && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(db.uuid), 'Invalid D1 binding')
  return {origin, config:{
    name:service, main:'dist/server/index.js', compatibility_date:'2025-11-01',
    // OIDC, model and MCP requests must reject redirects on this compatibility date.
    compatibility_flags:['nodejs_compat','fetch_redirect_error'], workers_dev:true, preview_urls:false,
    vars:{STUDIO_REVISION:revision},
    d1_databases:[{binding:'DB', database_name:database, database_id:db.uuid, migrations_dir:'drizzle'}]
  }}
}

export function stage({origin, config}, root = '.') {
  const file = name => path.join(root, name)
  for (const name of ['dist/pages/index.html', 'dist/server/index.js']) {
    const bound = bindOrigin(fs.readFileSync(file(name),'utf8'), origin)
    fs.writeFileSync(file(name), bound)
  }
  fs.writeFileSync(file('dist/pages/api-origin.txt'), origin + '\n')
  fs.writeFileSync(file('dist/pages/revision.txt'), config.vars.STUDIO_REVISION + '\n')
  fs.writeFileSync(file('wrangler.generated.json'), JSON.stringify(config, null, 2))
}

// Publish Pages only after the same revision handles a credential-free graph step.
export async function smoke(origin, revision, team, send = fetch, wait = sleep) {
  bindOrigin(marker, origin)
  const request = async (url, options = {}) => {
    const response = await send(origin + url, {...options, redirect:'error', signal:AbortSignal.timeout(15000),
      headers:{Origin:pages, ...options.headers}})
    requireValue(response.ok && response.headers.get('access-control-allow-origin') === pages, 'Failed API or CORS check: ' + url)
    return response
  }
  for (let i = 0; i < 12; i++) {
    try {
      const health = await (await request('/api/health')).json()
      requireValue(health.status === 'ok' && health.runtime === 'langgraph-d1' && health.revision === revision, 'Worker version or DB binding mismatch')
      break
    } catch (error) {
      if (i === 11) throw error
      await wait(5000)
    }
  }
  await request('/api/runs/create', {method:'OPTIONS',headers:{'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'Content-Type, X-DS-Key'}})
  const post = async (route, data) => (await request('/api/runs/' + route, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
  })).json()
  const {id, access, engine} = await post('create', {team, offline:true})
  requireValue(engine === 'langgraph' && id && access, 'Failed to create test run')
  const step = await post('step', {id, access, revision:0, action:'next'})
  const saved = await post('state', {id, access})
  requireValue(step.revision === 1 && saved.id === id && saved.revision === 1 && saved.run?.requests === 0 && !saved.run.error, 'D1 checkpoint verification failed')
  await post('step', {id, access, revision:1, action:'stop'})
  const runner = await send(origin + '/studio-runner.mjs', {redirect:'error', signal:AbortSignal.timeout(15000)})
  requireValue(runner.ok && (await runner.text()).includes("const studio='" + origin + "'"), 'Runner URL mismatch')
}
