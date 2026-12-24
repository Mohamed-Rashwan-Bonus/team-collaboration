# OrbitHub Backend

Local read-only backend suite for the OrbitHub static site, bundled inside this repository. It combines the six team modules behind one small gateway and never writes to GitHub.

## Layout

| Folder | Role |
| --- | --- |
| `gateway/` | Local HTTP server (`127.0.0.1:4173`), suite adapters, native adapters, compiled helpers |
| `orbithub-xray/` | Repository X-Ray module |
| `orbithub-branch/` | Branch planner (`PlanService` preview only, TypeScript planner + C++17 guard) |
| `orbithub-identity/` | Identity pipeline plus compiled C++ engine |
| `orbithub-profile/` | Profile data pipeline |
| `orbithub-profile-core/` | Profile core source (built into `gateway/bin/profile-core.exe`) |
| `orbithub-secret-scanner/` | Secret scanner source (built into `gateway/bin/secret-scanner.exe`) |

Compiled Windows executables are included in `gateway/bin/`, `orbithub-branch/cpp/bin/`, and `orbithub-identity/cpp/bin/`, so a normal run needs no C++ toolchain.

## Quick start

From the repository root, run `start-orbithub.cmd`. It installs missing Node dependencies once and starts the gateway, then open http://127.0.0.1:4173.

The gateway serves the site from the repository root automatically. Set `SITE_DIR` to override the site path. It reads `gateway/.env` when present; copy `gateway/.env.example` and add `GITHUB_TOKEN` to raise GitHub API limits and enable GraphQL paths.

The page calls `/api/health`, `/api/xray`, `/api/branch/preview`, `/api/identity`, `/api/profile`, and `/api/secrets`.

## Guarantees

- Read-only: no route writes to GitHub.
- Branch `execute` and `rollback` stay in `orbithub-branch`'s own local API because they require GitHub App credentials and Postgres. The gateway exposes branch preview only.
- Without the gateway running, the static site falls back silently and keeps its in-browser scan.

See `gateway/README.md` for routes, module status, and build notes.
