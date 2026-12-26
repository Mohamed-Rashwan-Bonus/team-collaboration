# OrbitHub

**Read the repo. Change nothing.**

[![Live demo](https://img.shields.io/badge/Live%20demo-OrbitHub-181717?style=for-the-badge&logo=github&logoColor=white)](https://mohamed-rashwan-bonus.github.io/team-collaboration/)

OrbitHub is a free, read-only GitHub analyzer for student developers. Paste a public GitHub repository link and get a clear report on its **documentation, activity, risk, and community signals** — plus suggested fixes you can copy, a profile snapshot, and a developer identity map.

It never writes to your repository. No sign-in, no token needed to start.

![OrbitHub home page](docs/screenshot-home.png)

## What You Get

| Feature | What it does |
| --- | --- |
| **Repo X-Ray** | Scores the repo on Documentation (30%), Activity (30%), Risk (25%), and Community (15%), with a clear list of findings. |
| **Fix drafts** | Turns the top findings into safe file drafts you can preview, copy, or download. Nothing is pushed. |
| **Secret check** | Scans root text files for leaked keys and tokens and masks every match. |
| **Profile snapshot** | Reviews a GitHub profile for a bio, pinned repos, topics, and repo descriptions. |
| **Identity map** | Reads languages, topics, and dependencies to suggest a developer track: Frontend, Data / AI, Mobile / Backend, or Systems. |
| **Branch plan** | Optional backend module that plans a clean branch with docs and assets in the right folders. |

Scores are a reading aid, not a judgment of code quality.

## How It Works

- **Static site (default):** HTML, CSS, and JavaScript at the repo root. It calls the public GitHub REST API directly from your browser and renders the report in the page.
- **Local gateway (optional):** a small Node server in `backend/gateway/` that adds deeper checks from the team's C++ and TypeScript modules through `/api/*` routes. Without it, the site falls back to the browser-only scan.

## Quick Start

### Try the hosted site

Open the live demo: <https://mohamed-rashwan-bonus.github.io/team-collaboration/> and paste a public repo URL.

### Run the static site locally

```bash
cd team-collaboration
python -m http.server 4173
# open http://localhost:4173
```

### Run with the local gateway (optional)

```powershell
cd backend\gateway
npm install
npm start
# open http://127.0.0.1:4173
```

Or run `start-orbithub.cmd` from the repo root.

## GitHub API Limits

| Mode | Requests per hour |
| --- | --- |
| No token | 60 per IP address |
| Read-only personal token | 5,000 |

A browser-only scan uses about 6–8 requests. If you need more, paste a read-only token in the scan panel — it is kept in `sessionStorage` and cleared when the tab closes.

## Project Structure

```text
index.html, styles.css, app.js     static site and UI
github.js                          GitHub API client, scoring, fix drafts, demo data
backend/gateway/                   optional local Node gateway
backend/orbithub-*                 C++ and TypeScript analysis modules
assets/                            icons, fonts, team avatars
vendor/                            vendored open-source UI pieces
docs/                              screenshot and full reference
```

## Backend Modules

| Module | Role | Stack |
| --- | --- | --- |
| `orbithub-xray` | Repo score and findings | C++17 (WASM), TypeScript |
| `orbithub-branch` | Cleanup planner and safe fix previews | TypeScript, C++17 |
| `orbithub-identity` | Developer track scoring and roadmap | C++17, TypeScript |
| `orbithub-profile` | Profile data pipeline | TypeScript, Express |
| `orbithub-profile-core` | Profile checklist rules | C++17 |
| `orbithub-secret-scanner` | Regex and entropy secret scan | C++17 |

Details: [backend/README.md](backend/README.md) · full reference: [docs/REFERENCE.md](docs/REFERENCE.md) · العربية: [README.ar.md](README.ar.md)

## Team

Built at East Port Said University (EPNU) by seven student developers:

[Mohamed Rashwan](https://github.com/Mohamed-Rashwan-Bonus) ·
[alikhaled007](https://github.com/alikhaled007) ·
[basantezzat2007-lgtm](https://github.com/basantezzat2007-lgtm) ·
[janaeliela18](https://github.com/janaeliela18) ·
[mohamedabdallahalsayed-code](https://github.com/mohamedabdallahalsayed-code) ·
[rahmamkamal14](https://github.com/rahmamkamal14) ·
[retaajm1-svg](https://github.com/retaajm1-svg)

## License

MIT — see [LICENSE](LICENSE). OrbitHub is an independent project and is not affiliated with or endorsed by GitHub, Inc. Third-party assets (Octicons, Mona Sans, Instrument Serif, the liquid glass engine, and the contribution skyline component) are credited in [docs/REFERENCE.md](docs/REFERENCE.md).
