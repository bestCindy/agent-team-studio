# Agent Team Studio

All team conversations use the same LangGraph.js StateGraph in `worker/runtime.ts`.
LangChain.js handles every live model request, including agent and team generation,
single-role text trials and tasks. Preset runs use fixed samples in the same graph
and require network access to the Studio backend. They do not invoke a model or MCP.

## Execution

1. The browser creates a run with the selected definition, bound skill text, selected
   tool schemas and optional prior-turn summary. The server validates routes and
   snapshots this configuration. Subsequent edits apply to new runs.
2. A manager proposes a plan. The scheduler in `worker/delivery.mjs` validates task
   dependencies and acceptance evidence. Multi-role teams wait for plan approval.
3. Execution, review, human approval, repair and final verification use conditional
   graph edges and the configured routing rules. A station can run up to two tasks.
   Adjacent independent execution roles can opt into parallel execution without MCP.
   Returned work invalidates downstream evidence and retains the previous artifact.
4. The browser requests each server step and renders status, tasks and evidence.
   Closing the page stops further dispatch. In-flight work may still finish.
   Local design-time route simulation and JSON export do not start a run.

## Recovery and boundaries

- D1 holds versioned application checkpoints, with a four-minute execution lease
  and compare-and-swap at each step. Access requires the random per-run token.
  A checkpoint expires 24 hours after its last step. Expired rows are purged on
  later run creation. Browser-only historical runs remain viewable but cannot resume.
- GitHub and Promptwatch calls use pinned read-only relays. Other Streamable HTTP
  endpoints require browser CORS support, user consent and an advertised read-only
  tool. A pending call suspends the station. Only the matching call ID and revision
  can advance the graph. Client-reported observations are labelled as such.
  A lost browser response may require repeating a read-only query.
- Only the current request receives the needed keys. Do not place secrets in
  prompts or tools. The public demo has no enterprise identity or tenant controls.
- GitHub Pages serves the frontend. Cloudflare Workers hosts the API with
  a D1 binding named DB. The release job resolves the account's workers.dev
  subdomain, injects the same URL into the built HTML and downloadable runner,
  and publishes api-origin.txt for the GitHub job. Unbound build artifacts
  use the reserved .invalid suffix to avoid sending data to another service.
- A release must pass a real graph checkpoint write and read against the new
  Worker before Pages can deploy. The application uses a single D1 database
  across deploys. The first cutover starts with an empty checkpoint store.
- Studio Cloud verifies the runner against its pinned SHA-256 in the selected
  main checkout before binding the published Worker origin. Only deployment
  steps need the Cloudflare token. No token is embedded in a client artifact.

## Verification

Use Node.js 24 and run `npm ci` followed by `npm test`. Tests build the Worker and
exercise the graph with an in-memory SQLite adapter, mock model and MCP responses.
Use `node scripts/build-pages.mjs` to build the static template. The deployment job binds its production URL.
## Studio 研发团队

Open /#studio-team to select this workflow. In a live run, the browser advances
LangGraph, while the separate runner has access only to its run state and the
pending workspace operation. It cannot approve dispatch or publication.

For optional local execution, start a task, download the runner and session file from the connection panel,
and run the following from the target branch of a trusted GitHub checkout on
Linux or macOS with Node 24, Docker, Git and authenticated GitHub CLI.

    node ~/Downloads/studio-runner.mjs ~/Downloads/studio-session.json

Confirm the displayed repository. Keep both processes open. Approvals apply
to the current run revision and staged Git tree. The session file grants
access to this run's data. Keep it private and remove it after the run.
Only connect a repository whose file names, requested snippets, code changes
and selected test logs may be sent to Studio and the model provider.

The runner clones committed HEAD into ~/.studio-runs/<run id>. It can edit
regular text source files and tests using unique replacements or new files.
It restricts reads, rejects symbolic links and limits a diff to 35,000 characters.
A fresh isolated test directory is populated from the staged index. The Node
24 Docker image runs offline without the host Git directory or GitHub credentials.
Provide Linux-compatible dependencies via STUDIO_MODULES or local node_modules.
The operator may set STUDIO_UNIT and STUDIO_E2E before connecting. Defaults
are npm run test:unit (must write coverage/lcov.info) and npm run test:e2e.
Both commands must fail when verification fails. Studio's own E2E suite
exercises the Worker API and workflow, without a live model or GitHub write.

Changed-line coverage uses added lines on the new side of git diff HEAD,
including replacements. Tests, documentation, styles, deletions and unchanged
lines are excluded. Provide complete LCOV instrumentation with paths relative to
the repository root, including unexecuted files. An empty intersection blocks
submission. This is a local test report, not a signed CI attestation.

At PR review, send a correction to an assigned engineer to invalidate old
results and repeat the gates. On explicit approval, the local runner checks
the exact staged tree and target branch, creates a separate studio/ branch
and opens a GitHub pull request. There is no auto-merge. A delivery requires
the returned PR URL. A newly changed base requires a fresh run.

