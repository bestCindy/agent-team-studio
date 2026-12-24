# Agent Team Studio

**Build Teams, Deliver Outcomes.**

A platform for building AI agent teams for end-to-end delivery.

Agent Team Studio enables business users and engineers to define reusable teams with clear roles, skills, tool bindings, handoffs, delivery criteria, review loops and human approval gates.

## Product workflow

1. **Build** — Create a team from a task description or a starter template.
2. **Design** — Configure member responsibilities, Skills, MCP references, deliverables and acceptance criteria.
3. **Validate** — Try a team in the chat workspace, see progress, handoffs, review feedback, revisions and approval steps.
4. **Export** — Save the team configuration for integration with a compatible runtime.

## Run locally

Requires Node.js 22 or later. No third-party npm packages are required.

```bash
npm start
```

Open http://127.0.0.1:4173 in your browser.

The built-in demonstration teams can run with predefined offline responses. For live text generation, enter your own compatible API key in Model Settings. The current provider is DeepSeek; requests are made through the local backend to its API and may incur usage charges. Never include confidential data or credentials in task prompts.

```bash
npm test
```

## Project structure

| File | Purpose |
| --- | --- |
| `studio.html` | UI, team editor, chat workspace, orchestration and export |
| `worker.js` | Fetch-compatible generation API |
| `build.mjs` | Bundles the interface and API runtime |
| `server.mjs` | Local development HTTP adapter |
| `test.mjs` | API contract, validation and local storage tests |
| `team-test.mjs` | Multi-agent handoff, review, rework and delivery tests |

## Current scope

This is a functional prototype of team definition and text-based delivery validation, with three demonstration teams. Skill and MCP imports and bindings are team configuration assets; external tool execution and production deployment are not yet supported. The export is a prototype JSON schema. Integration with a target runtime requires an adapter.

Team definitions are saved in the current browser. Live conversations are session-local, and the optional model key is stored in the current browser using an encrypted record; it is not included in exported team files. The local server is intended for personal development and demonstrations, not production use.

API and workflow tests use stubbed model responses; they do not certify real model quality or production reliability.
