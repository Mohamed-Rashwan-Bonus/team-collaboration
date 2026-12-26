# OrbitHub

**Read the repo. Change nothing.**

[English](README.md) · [العربية](README.ar.md)

OrbitHub is a read-only repository X-Ray for student developers. Paste a public GitHub URL and the page reads documentation, activity, risk, and community signals, then renders a report, local fix drafts, and a profile snapshot in the browser. The page never writes to your repository.

OrbitHub is an independent project built at East Port Said University (EPNU). It is **not affiliated with, endorsed by, or sponsored by GitHub, Inc.** Octicons and Mona Sans are used under their respective open-source licenses.

---

## The site and the backend

| Layer | Where it lives | What it does |
| --- | --- | --- |
| Static site | This repository (`team-collaboration/`) | HTML, CSS, and JavaScript with no build step. Scans public GitHub data from the browser, renders the report, and previews fixes locally. |
| Backend modules | `backend/orbithub-*` in this repository | C++17 cores score and guard; TypeScript plans Branch cleanup, talks to GitHub, caches data, handles the GitHub App, and records audit rows where implemented. |
| Local gateway | `backend/gateway/` | Optional Node server that serves this site and mounts `/api/health`, `/api/xray`, `/api/branch/preview`, `/api/identity`, `/api/profile`, and `/api/secrets`. It is not required for static hosting. |

All six backend repos are mounted behind read-only routes. When the local gateway is running, each scan calls X-Ray, Branch preview, Identity, Profile, and Secret Scanner in parallel. Successful answers add **Branch plan**, **Identity**, **Profile**, and **Secrets** tabs to the report. Without `/api`, the page falls back silently to the browser-only scan.

---

## What this page does

| Capability | In this page | Backend repo |
| --- | --- | --- |
| **Repo X-Ray** | Browser scan over docs, activity, risk, and community signals. With the local gateway, backend score and findings replace or merge into the report. | `orbithub-xray` |
| **Branch cleanup** | Generates suggested files and a local `orbithub/preview` plan. With the local gateway, the **Branch plan** tab shows the team planner's read-only preview. Copy or download only; never pushes. | `orbithub-branch` |
| **Profile** | Shows a profile snapshot from the last scanned owner or the sample profile. With the local gateway, the **Profile** tab shows the team fetch pipeline and the Profile Core checklist. | `orbithub-profile`, `orbithub-profile-core` |
| **Identity** | Draws an identity map from the scanned repo's languages, topics, and owner. With the local gateway, the **Identity** tab shows the team's track scoring, confidence, checklist, roadmap, and generated README. | `orbithub-identity` |
| **Secret Scanner** | Lightweight browser scan of root text files. With the local gateway, the **Secrets** tab runs the team's C++ scanner over selected text files from the repo tree and masks every match. | `orbithub-secret-scanner` |

---

## Backend modules (for project review)

| Repo | Role | Stack | Status |
| --- | --- | --- | --- |
| `orbithub-xray` | Five rules: missing README, missing license, files over 1 MiB, committed junk, committed `.env`. Score starts at 100 and subtracts each triggered rule once. | C++17 compiled to WebAssembly, TypeScript pipeline, GET handler, optional Upstash Redis cache and rate limit. | Runs through the local gateway at `/api/xray`. Anonymous GitHub limit is 60 requests/hour without a token. |
| `orbithub-branch` | Plans cleanup (images to `assets/`, docs to `docs/`, delete junk and `.env`, create missing README or `.gitignore`, rewrite relative links), then opens a PR on `orbithub/cleanup-*`. Never moves source code, never writes main. | TypeScript planner, C++17 guard, Node 22 handlers, GitHub App auth, Git Data API, PostgreSQL audit. | Preview runs through the gateway at `/api/branch/preview` with TS `PlanService` and the compiled C++17 guard. Execute, rollback, and Postgres audit stay in the repo API and need a GitHub App, PostgreSQL, and an auth layer. |
| `orbithub-identity` | Ranks Frontend, Data / AI, Mobile / Backend, and Systems from recency-weighted language bytes and dependency matches. Adds confidence, profile checklist, roadmap, and generated README. | C++17 engine, TypeScript GraphQL pipeline, Drizzle schema. | Runs through the gateway at `/api/identity`: team TS report plus the compiled C++ engine. Uses GraphQL with `GITHUB_TOKEN`, public REST otherwise. The repo's `output.schema.json` is still empty. |
| `orbithub-profile` | Fetches a profile, top 50 repos, language bytes, pinned repos, topics, and dependency files. GraphQL pipeline validates usernames with Zod and caches for 15 minutes with a 24-hour stale fallback. | Express prototype, Upstash Redis, TypeScript GraphQL and REST fetchers. | Runs through the gateway at `/api/profile`: team GraphQL pipeline with `GITHUB_TOKEN`, public REST otherwise. The `server.js` prototype and Upstash cache are bypassed because the server needs dependencies and Redis. |
| `orbithub-profile-core` | Header-only checklist for avatar, bio, pinned repos, and repo descriptions plus topics. Prints a pass score and priority-sorted suggestions. | C++17 headers and demo `main.cpp`. | Compiled into the gateway's `profile-core` adapter and called inside `/api/profile`. No standalone server. Overlaps the checklist in Identity with different thresholds. |
| `orbithub-secret-scanner` | Recursively scans a file or folder for API keys, generic secrets, passwords, tokens, AWS keys, GitHub tokens, and private key headers. Masks matches and flags credentials to revoke. | C++17 library and CLI, CMake, GoogleTest. Separate Shannon entropy analyzer. | Runs through the gateway at `/api/secrets` over up to 36 selected text files from the repo tree. The entropy analyzer is compiled in but not called by the team scanner. |

The page includes the same map under the **Backend modules** section (`index.html#backend`), with links to each repository.

Only the Branch backend can write to GitHub, and only through its GitHub App on `orbithub/cleanup-*` branches via a pull request. The static page itself only reads.

---

## Features

- **Live public scans** via the GitHub REST API: repository metadata, languages, root contents, recent commits, README, releases, and owner profile.
- **Demo mode** with a realistic sample report so the full experience works without a network request or API quota.
- **Four-signal scoring** in the browser across Documentation (30%), Activity (30%), Risk (25%), and Community (15%).
- **Findings with severity levels** and a fix preview for the highest-impact issue.
- **Safe fix drafts** generated locally. Nothing is committed, pushed, or opened as a pull request from this page.
- **Developer identity map** rendered from the last scanned owner or the sample profile.
- **Markdown export** of the full report, plus copy-to-clipboard for fix plans.
- **Optional session token** to raise the GitHub API rate limit. Stored only in `sessionStorage`, never persisted to disk.
- **Rate-limit aware** error states with reset timing, plus clear handling for missing repositories and network failures.
- **Backend map** covering all six team repositories, their stack, status, and limits.
- **Backend suite tabs** when the local gateway is running: Branch plan preview, Identity analysis, Profile with checklist, and Secret Scanner findings, all from the team's own code.
- **Team credits** with local copies of each contributor's public GitHub avatar, module links, and a thank-you to the seven developers behind OrbitHub.
- **Accessible, responsive UI** with keyboard support, focus management, reduced-motion support, and a graceful glass fallback.

---

## Quick start

### Static site only

No build step, no dependencies to install.

```bash
cd team-collaboration
python -m http.server 4173
```

Open <http://localhost:4173/>.

You can also use any static file server (`npx serve`, VS Code Live Server, etc.). A local server is recommended over opening `index.html` directly so fonts, the icon sprite, and module loading behave consistently.

### With the local backend gateway

The backend lives in `backend/` in this repository. Compiled Windows helpers are included, so no C++ toolchain is needed. From the repo root, run `start-orbithub.cmd`, or:

```powershell
cd backend\gateway
npm install
npm start
```

Open <http://127.0.0.1:4173/>. The gateway serves this static site and mounts:

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Reports which modules are ready |
| `GET /api/xray?repo=owner/repo` | Runs `orbithub-xray` (TypeScript + Wasm) |
| `GET /api/branch/preview?repo=owner/repo` | Runs `orbithub-branch` (`PlanService` + TypeScript planner, C++ guard), preview only |
| `GET /api/identity?username=name` | Runs `orbithub-identity` (TS report + C++ engine) |
| `GET /api/profile?username=name` | Runs `orbithub-profile` (GraphQL/REST) + `orbithub-profile-core` checklist |
| `GET /api/secrets?repo=owner/repo` | Runs `orbithub-secret-scanner` over selected repo text files |

The routes work without credentials on public data. Copy `backend/gateway/.env.example` to `.env` to add a `GITHUB_TOKEN` (raises the GitHub limit from 60 to 5,000 requests/hour and switches Identity and Profile to the team GraphQL queries). The compiled C++ binaries and adapter sources are documented in `backend/gateway/README.md`.

The hero embeds the 21st.dev *Contribution Skyline* demo from `vendor/contribution-skyline/` inside a same-origin iframe, with the demo host's Cloudflare analytics beacon removed; a small script keeps the frame sized to its content. The sticky header is a floating glass capsule built by the vendored Nordify liquid-glass engine: a pearl-white body under the glass, a refractive rim, and a raised white pill on the active nav item. The surrounding copy and grid come from this repository's own CSS.

### Deploying

The site is fully static and lives at the repository root, so it can be published with **Settings → Pages → Source: Deploy from a branch → `main` / `/ (root)`**. No build step is required. On static hosting `/api` is absent, so the page uses the browser-only scan.

---

## GitHub API usage

The page calls `https://api.github.com` directly from your browser with `Accept: application/vnd.github+json`.

| Mode | Rate limit |
| --- | --- |
| No token | **60 requests per hour** per IP address |
| Personal access token | **5,000 requests per hour** per token |

A browser-only scan uses roughly **6–8 requests**. With the local gateway, one scan also runs the five backend routes and stays around **25–30 requests**; the gateway caches responses in memory for 5–10 minutes. Without a token, a couple of scans can exhaust the hourly quota, especially on shared networks.

### Adding a token

Use the **API token** control in the scan panel:

1. Create a fine-grained or classic personal access token with **public read-only** access. No scopes are required for public repository data.
2. Paste it into the dialog. It is kept in `sessionStorage` under `orbithub.token` and sent only to `api.github.com`.
3. Remove it at any time with the **Remove** button. Closing the tab clears the session.

Tokens are never logged, exported, or included in report output. Still, treat any token as a secret and prefer the narrowest permissions possible. Server-side tokens for the gateway or backend modules live in their own `.env` files and are never sent to the browser.

### Rate-limit errors

When GitHub returns `403` or `429` with an exhausted quota, the page shows the reset window and suggests adding a token or waiting. The demo report remains available.

---

## How scoring works

### Browser scan

Each signal is scored from 0–100 using weighted checks:

- **Documentation**: README presence, depth, setup instructions, usage examples, license.
- **Activity**: last push within 30/7 days, commits in the last 4 and 12 weeks.
- **Risk**: license, `.gitignore`, security policy, obvious secret patterns in root text and filenames, archived status.
- **Community**: description, topics, homepage, contributing/code-of-conduct guidance, license, releases.

The overall score is:

```
Documentation × 0.30 + Activity × 0.30 + Risk × 0.25 + Community × 0.15
```

Scores are a reading aid, not a judgment of code quality. The checks are transparent and implemented in `github.js`.

### Local X-Ray engine

When the local gateway is running, `orbithub-xray` returns its own score and findings, and together they become the report score and part of the findings list. Its five rules deduct from 100 once per triggered rule: `no-readme` (15), `no-license` (10), `big-file` (10), `junk-files` (5), `env-commit` (30).

> Secret detection in the browser is a lightweight pattern scan over the README and root filenames. With the local gateway, the team's `orbithub-secret-scanner` C++ scanner also runs over up to 36 selected text files from the repo tree, masks every match, and does not call its entropy analyzer. Neither is a substitute for a security audit. Rotate any credential that may have been exposed.

---

## Project structure

```
team-collaboration/        This repository (static site + backend suite)
├── index.html             Page structure, sections, dialogs, inline Octicon sprite
├── styles.css             Full design system, responsive rules, motion preferences
├── app.js                 UI controller: navigation, scan flow, report rendering, dialogs
├── github.js              GitHub API client, scoring, findings, fixes, demo data, export
├── start-orbithub.cmd     Installs missing Node deps and starts the local gateway
├── assets/
│   ├── icons.svg          Octicon sprite source
│   ├── favicon.svg        Site icon
│   ├── fonts/             Self-hosted Instrument Serif, Mona Sans, Mona Sans Mono
│   └── team/              Local copies of the team's public GitHub avatars
├── vendor/
│   ├── contribution-skyline/  Vendored 21st.dev skyline demo (MIT)
│   └── liquid-glass/          Vendored liquid-glass engine (MIT)
├── docs/                  Documentation and design material
├── backend/
│   ├── gateway/           Local static + API gateway (Node)
│   ├── orbithub-xray/     Team backend modules
│   ├── orbithub-branch/
│   ├── orbithub-identity/
│   ├── orbithub-profile/
│   ├── orbithub-profile-core/
│   ├── orbithub-secret-scanner/
│   └── README.md          Backend layout, native helpers, and guarantees
├── README.ar.md           Arabic README
└── README.md
```

The site has no runtime build step. `assets/icons.svg` is the source sprite; the page uses an inline symbol set so icons work without an extra request.

---

## Design notes

OrbitHub follows GitHub's brand direction: strict grids, contribution squares, Octicons, Mona Sans, and restrained motion. The base palette pairs GitHub green with a deep aubergine `#1f1633` in place of pure black, and a lavender `#c8b6ec` accent layer inspired by [Sentry's welcome page](https://sentry.io/welcome/).

Design system files:

- Display serif: Instrument Serif for h1/h2 and the footer statement.
- UI sans: Mona Sans.
- Labels, metadata, and data: Mona Sans Mono.
- Liquid glass is limited to the header capsule and functional overlays (toast).
- No glass effect on cards, buttons, inputs, dialogs, or footer.

Core tokens live at the top of `styles.css`:

```css
--green: #0fbf3e;
--green-3: #5fed83;
--lilac: #c8b6ec;
--black: #1f1633;
--gray-1: #f7f4fb;
```

Motion respects `prefers-reduced-motion`. The hero skyline and header glass surfaces simplify when reduced motion or reduced transparency is requested.

---

## Privacy and safety

- **This page is read-only:** it only makes `GET` requests and never writes to GitHub, creates branches, opens issues, or submits pull requests.
- **No hosted backend:** scans happen in your browser. If you run the local gateway, scan requests also go to that local server, which runs the team modules, fetches public GitHub data, and caches responses in memory. No hosted OrbitHub service stores repository data.
- **Backend write path is separate:** only the Branch backend can open cleanup PRs, through a GitHub App and only on `orbithub/cleanup-*` branches. The gateway mounts Branch's preview planner only; execute and rollback stay in the repo's own API and are not connected to the static page.
- **No analytics:** the site does not include tracking scripts or third-party analytics.
- **Session-only token:** stored in `sessionStorage`, cleared when the tab closes, removable at any time.
- **Local fixes:** generated file contents stay in the page until you copy or download them.
- **Public data only:** private repositories require a token with access and are not the target use case.

---

## Browser support

Current versions of Chrome, Edge, Firefox, and Safari. The site degrades gracefully:

- no `backdrop-filter` support → glass surfaces fall back to translucent panels,
- no clipboard API → `execCommand` fallback,
- reduced motion → animations disabled or simplified,
- narrow screens → single-column layouts with a mobile menu.

---

## License and attribution

OrbitHub is built at East Port Said University (EPNU). Contact: <epnu.itm@gmail.com>. OrbitHub's own source is provided as-is for learning and portfolio use. Third-party assets:

- **Octicons**: MIT, © GitHub, Inc. <https://github.com/primer/octicons>
- **Mona Sans / Mona Sans Mono**: SIL Open Font License, © GitHub, Inc.
- **Instrument Serif**: SIL Open Font License, © The Instrument Serif Project Authors
- **Liquid glass engine**: MIT, © Nordify. <https://github.com/nordify/css-liquid-glass>
- **Contribution Skyline component**: MIT, © kedhareswer, published on 21st.dev. <https://21st.dev/@kedhareswer/components/contribution-skyline>

GitHub® and the GitHub logo are trademarks of GitHub, Inc. OrbitHub is not affiliated with GitHub.
