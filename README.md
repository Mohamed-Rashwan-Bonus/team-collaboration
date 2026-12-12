# OrbitHub

**Turn your GitHub into a clear signal.**

[English](README.md) · [العربية](README.ar.md)

OrbitHub is a read-only repository X-Ray for student developers. Paste a public GitHub repository URL and it reads the signals that are already there — documentation, activity, risk, and community — then shows what needs attention and previews a safe next step. Nothing is written to your repository.

> OrbitHub is an independent project. It is **not affiliated with, endorsed by, or sponsored by GitHub, Inc.** Octicons and Mona Sans are used under their respective open-source licenses.

---

## What it does

| Module | What it reads | What you get |
| --- | --- | --- |
| **Repo X-Ray** | README, license, `.gitignore`, security policy, languages, commits, releases, topics, description | A 0–100 health score, four signal scores, findings, and a prioritized next step |
| **Branch Preview** | Findings from the scan | Ready-to-review file drafts (README, LICENSE, `.gitignore`, `SECURITY.md`, `CONTRIBUTING.md`) with copy and download actions |
| **Profile** | Public owner and repository metadata | Languages, momentum, stars, forks, contributors, and a shareable summary |
| **Identity** | Languages, topics, and owner metadata | A visual profile snapshot of direction and strengths |

Everything runs in the browser. There is no backend, no account, and no database.

---

## Features

- **Live public scans** via the GitHub REST API — repository metadata, languages, root contents, the last 12 weeks of commits, README, releases, and owner profile.
- **Demo mode** with a realistic sample report so the full experience works without a network request or API quota.
- **Four-signal scoring** weighted across Documentation (30%), Activity (30%), Risk (25%), and Community (15%).
- **Findings with severity levels** and a fix preview for the highest-impact issue.
- **Safe fix drafts** generated locally — nothing is committed, opened as a pull request, or sent back to GitHub.
- **Developer identity map** rendered from the last scanned owner or the sample profile.
- **Markdown export** of the full report, plus copy-to-clipboard for fix plans.
- **Optional session token** to raise the GitHub API rate limit. Stored only in `sessionStorage`, never persisted to disk.
- **Rate-limit aware** error states with reset timing, plus clear handling for missing repositories and network failures.
- **Accessible, responsive UI** with keyboard support, focus management, reduced-motion support, and a WebGL fallback.

---

## Quick start

No build step, no dependencies to install.

```bash
git clone https://github.com/Mohamed-Rashwan-Bonus/team-collaboration.git
cd team-collaboration
python -m http.server 4173
```

Open <http://localhost:4173/>.

You can also use any static file server (`npx serve`, VS Code Live Server, etc.). A local server is recommended over opening `index.html` directly so fonts, the icon sprite, and module loading behave consistently.

The Three.js hero scene loads from jsDelivr with an unpkg fallback. If WebGL is unavailable or the CDN cannot be reached, the hero falls back to a CSS contribution grid automatically.

### Deploying

The site is fully static and lives at the repository root, so it can be published with **Settings → Pages → Source: Deploy from a branch → `main` / `/ (root)`**. No build step is required.

---

## GitHub API usage

OrbitHub calls `https://api.github.com` directly from your browser with `Accept: application/vnd.github+json`.

| Mode | Rate limit |
| --- | --- |
| No token | **60 requests per hour** per IP address |
| Personal access token | **5,000 requests per hour** per token |

A scan uses roughly **6–8 requests**. Without a token, a handful of scans can exhaust the hourly quota, especially on shared networks.

### Adding a token

Use the **API token** control in the scan panel:

1. Create a fine-grained or classic personal access token with **public read-only** access. No scopes are required for public repository data.
2. Paste it into the dialog. It is kept in `sessionStorage` under `orbithub.token` and sent only to `api.github.com`.
3. Remove it at any time with the **Remove** button. Closing the tab clears the session.

Tokens are never logged, exported, or included in report output. Still, treat any token as a secret and prefer the narrowest permissions possible.

### Rate-limit errors

When GitHub returns `403` or `429` with an exhausted quota, OrbitHub shows the reset window and suggests adding a token or waiting. The demo report remains available.

---

## How scoring works

Each signal is scored from 0–100 using weighted checks:

- **Documentation** — README presence, depth, setup instructions, usage examples, license.
- **Activity** — last push within 30/7 days, commits in the last 4 and 12 weeks.
- **Risk** — license, `.gitignore`, security policy, obvious secret patterns in root text and filenames, archived status.
- **Community** — description, topics, homepage, contributing/code-of-conduct guidance, license, releases.

The overall score is:

```
Documentation × 0.30 + Activity × 0.30 + Risk × 0.25 + Community × 0.15
```

Scores are a reading aid, not a judgment of code quality. The checks are intentionally transparent and implemented in `github.js` — you can inspect or adjust every weight.

> Secret detection is a lightweight pattern scan over the README and root filenames. It is **not** a security audit and can produce false positives or miss real issues. Rotate any credential that may have been exposed.

---

## Project structure

```
.
├── index.html          Page structure, sections, dialogs, inline Octicon sprite
├── styles.css          Full design system, responsive rules, motion preferences
├── app.js              UI controller: navigation, scan flow, report rendering, dialogs
├── github.js           GitHub API client, scoring, findings, fixes, demo data, export
├── scene.js            Three.js contribution monolith with CDN fallback
├── assets/
│   ├── icons.svg       103-symbol Octicon sprite source
│   ├── favicon.svg     Site icon
│   └── fonts/          Self-hosted Mona Sans and Mona Sans Mono
├── docs/               Documentation and design material
├── src/                Reserved for future tooling
├── tests/              Manual QA checklists
└── README.ar.md        Arabic README
```

The site has no runtime build step. `assets/icons.svg` is the source sprite; the page uses an inline symbol set so icons work without an extra request.

---

## Design notes

OrbitHub follows GitHub's brand direction — strict grids, contribution squares, Octicons, Mona Sans, and restrained motion. The base palette pairs GitHub green with a deep aubergine `#1f1633` in place of pure black, and a lavender `#c8b6ec` accent layer inspired by [Sentry's welcome page](https://sentry.io/welcome/).

Lavender is used sparingly so the page stays calm:

- section eyebrows and footer column labels,
- module icons, workflow step numbers, and hover states,
- sparse contribution cells in the closing CTA grid,
- identity-map rings and a few topic nodes,
- accent cubes in the hero monolith.

Green stays reserved for primary actions and data signals. The closing CTA keeps the flat contribution-grid layout; lavender replaces a handful of dark cells instead of adding another visual layer.

Core tokens live at the top of `styles.css`:

```css
--green: #0fbf3e;
--green-3: #5fed83;
--lilac: #c8b6ec;
--black: #1f1633;
--gray-1: #f7f4fb;
```

Motion respects `prefers-reduced-motion`. The hero monolith and identity map pause or simplify when reduced motion is requested.

---

## Privacy and safety

- **Read-only:** OrbitHub never writes to GitHub, creates branches, opens issues, or submits pull requests.
- **No backend:** scans happen in your browser; there is no server to store repository data.
- **No analytics:** the site does not include tracking scripts or third-party analytics.
- **Session-only token:** stored in `sessionStorage`, cleared when the tab closes, removable at any time.
- **Local fixes:** generated file contents stay in the page until you copy or download them.
- **Public data only:** private repositories require a token with access and are not the target use case.

---

## Browser support

Current versions of Chrome, Edge, Firefox, and Safari. The site degrades gracefully:

- no WebGL → CSS contribution-grid hero,
- no clipboard API → `execCommand` fallback,
- reduced motion → animations disabled or simplified,
- narrow screens → single-column layouts with a mobile menu.

---

## License and attribution

OrbitHub's own source is provided as-is for learning and portfolio use. Third-party assets:

- **Octicons** — MIT, © GitHub, Inc. <https://github.com/primer/octicons>
- **Mona Sans / Mona Sans Mono** — SIL Open Font License, © GitHub, Inc.
- **Three.js** — MIT, loaded from a CDN at runtime.

GitHub® and the GitHub logo are trademarks of GitHub, Inc. OrbitHub is not affiliated with GitHub.
