# OrbitHub local gateway

Runs the OrbitHub website and the team's backend modules on one local origin.
The website stays fully static and lives at the repository root. The gateway serves it and mounts read-only API routes under `/api`, running the team's own code from the six modules in `backend/`.

## Start

From the repository root, double-click `start-orbithub.cmd` (or run it from a terminal). It installs missing Node dependencies in the gateway and the three modules that ship TypeScript, then starts the server.

Manual start:

```powershell
cd backend\gateway
npm install
npm start
```

Open <http://127.0.0.1:4173/>.

Port and host can be changed with `PORT` and `HOST`. Copy `.env.example` to `.env` inside `backend/gateway/` to add a `GITHUB_TOKEN` (raises the GitHub limit from 60 to 5,000 requests per hour for every route, and switches Identity and Profile to the team GraphQL queries).

### Compiled binaries

`/api/branch/preview`, `/api/identity`, and `/api/profile` run the team's C++ cores and the Branch TypeScript planner. The compiled binaries live at:

- `backend/orbithub-branch/cpp/bin/branch.exe` (compiled from `orbithub-branch/cpp`)
- `backend/orbithub-identity/cpp/bin/identity.exe` (compiled from `orbithub-identity/cpp`)
- `backend/gateway/bin/profile-core.exe` (adapter over `orbithub-profile-core/OrbitHub` headers)
- `backend/gateway/bin/secret-scanner.exe` (adapter over `orbithub-secret-scanner` sources)

The adapters' sources are in `backend/gateway/native/`. They were compiled with Zig's bundled clang (`zig c++ -std=c++17 -O2`). Without a compiler, those routes report `503` and the page simply shows fewer report tabs.

## Routes

| Route | Module | Notes |
| --- | --- | --- |
| `GET /` | repository root | Static site with no-cache headers |
| `GET /api/health` | gateway | Reports which modules are ready |
| `GET /api/xray?repo=owner/repo` | `orbithub-xray` | Team TypeScript + Wasm X-Ray engine |
| `GET /api/branch/preview?repo=owner/repo[&base=branch]` | `orbithub-branch` | Team `PlanService` + TypeScript planner, C++17 guard, preview only |
| `GET /api/identity?username=name` (or `repo=owner/repo`) | `orbithub-identity` | Team TS payload/report + C++ engine |
| `GET /api/profile?username=name` (or `repo=owner/repo`) | `orbithub-profile`, `orbithub-profile-core` | Team GraphQL pipeline (REST fallback) + C++ checklist adapter |
| `GET /api/secrets?repo=owner/repo` | `orbithub-secret-scanner` | Team C++ scanner over selected repo text files |

Errors: `400` bad input, `404` repo or user missing, `429` GitHub or local rate limit, `502`/`503`/`504` module failure or timeout. Each route returns the module's own data, normalized only where noted.

### What each route does with the team's code

- **X-Ray**: `src/xray.ts` with `wasm/xray.wasm` as-is. Optional Redis cache and 10 requests/min limit come from the module when configured.
- **Branch preview**: `PlanService.createPlan` with `TypeScriptCoreClient` planning in TypeScript (`PlannerCore`) and `NativeGuardClient` spawning the team's `branch.exe --guard` to check the branch and operations. The preview timeout is 20 seconds. Nothing is written to GitHub. Execute and rollback stay in the repo's own API because their handlers require GitHub App installation tokens, PostgreSQL, and their own auth layer.
- **Identity**: the team's `fetchGitHubIdentityData` (GraphQL) when `GITHUB_TOKEN` is set, otherwise a public REST collector shaped to the same input. Then `buildAnalysisPayload` and `prepareIdentityReport`. The C++ engine reads `schemas/input.schema.json` from its working directory, so the gateway runs it in a temp folder; the repo's `schemas/output.schema.json` is still empty and is not used.
- **Profile**: the team's `fetchProfileData` when `GITHUB_TOKEN` is set, otherwise a REST collector shaped to the same profile type. Their `server.js` is a prototype that needs `express` and Upstash Redis, so the gateway calls the pipeline module directly. The checklist runs the team's C++ headers through the `profile-core` adapter.
- **Secrets**: the team's `SecretScanner` compiled from its sources. The gateway lists the repo tree, picks up to 36 text/config files (600 KiB cap) and runs the scanner over a temp folder. `EntropyAnalyzer` is compiled in but the team's `SecretScanner` does not call it yet. Findings are returned masked.

## How the site uses it

On startup the site checks `/api/health` and marks the six backend rows as running. Each scan then calls `/api/xray`, `/api/branch/preview`, `/api/identity`, `/api/profile`, and `/api/secrets` in parallel with the in-browser GitHub scan:

- the scan bar shows `Local backend`
- the X-Ray score and findings replace the browser's health score
- successful module responses add report tabs: **Branch plan**, **Identity**, **Profile**, and **Secrets**
- the report footer says `OrbitHub backend suite`

Every new route returns `null` in the page when unavailable. On static hosting `/api` is absent, so the site silently falls back to the browser-only scan and the `#backend` section keeps its static copy.

## Module status

| Repo | Route | Notes |
| --- | --- | --- |
| `orbithub-xray` | `/api/xray` | Ready; `npm install` is enough |
| `orbithub-branch` | `/api/branch/preview` | Preview ready; execute and rollback need a GitHub App, PostgreSQL, and auth |
| `orbithub-identity` | `/api/identity` | Ready; GraphQL with `GITHUB_TOKEN`, public REST otherwise |
| `orbithub-profile` | `/api/profile` | Ready; GraphQL with `GITHUB_TOKEN`, public REST otherwise; `server.js` prototype bypassed |
| `orbithub-profile-core` | inside `/api/profile` | Ready via the compiled adapter |
| `orbithub-secret-scanner` | `/api/secrets` | Ready via the compiled adapter; entropy analyzer not wired in the team code |

Anonymous GitHub quota is 60 requests/hour per IP. A full tokenless scan stays around 25–30 API calls; responses are cached in memory for 5–10 minutes per gateway process.
