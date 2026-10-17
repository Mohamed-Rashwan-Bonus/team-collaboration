# team-collaboration

Team workspace for collaborative development.

**Repository:** https://github.com/Mohamed-Rashwan-Bonus/team-collaboration (Private)

## Overview

This repository is the single source of truth for our team project. All features, fixes, and documentation go through pull requests against `develop`.

## Quickstart

```bash
# Clone the repository
git clone https://github.com/Mohamed-Rashwan-Bonus/team-collaboration.git
cd team-collaboration

# Sync develop
git checkout develop
git pull origin develop

# Start a new feature
git checkout -b feature/my-feature
```

## Branches

| Branch | Purpose |
|--------|---------|
| `main` | Stable, releasable code. No direct pushes. |
| `develop` | Integration branch. All PRs target this. |
| `feature/*` | New features, e.g. `feature/search` |
| `fix/*` | Bug fixes, e.g. `fix/cart-total` |
| `docs/*` / `chore/*` | Docs and maintenance |

## Workflow

1. Sync before you start:
   ```bash
   git checkout develop
   git pull origin develop
   git checkout -b feature/my-task
   ```
2. Commit with Conventional Commits:
   ```bash
   git add .
   git commit -m "feat: add user profile page"
   ```
   Types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`
3. Push and open a PR:
   ```bash
   git push -u origin feature/my-task
   gh pr create --base develop --title "feat: ..." --body "Description"
   ```
4. Get at least one approval, then merge. Delete the branch after merge.

Do not push directly to `main` or `develop`.

## Project Structure

```
team-collaboration/
├── src/        # Application source code
├── tests/      # Tests
├── docs/       # Documentation
├── .github/    # PR and issue templates
├── README.md
├── CONTRIBUTING.md
├── LICENSE
└── .gitignore
```

## Team

| Name | GitHub | Role |
|------|--------|------|
| Mohamed Rashwan | @Mohamed-Rashwan-Bonus | Owner / Maintainer |
| Omar Gomaa | @omargomaa78 | Member |
| Mohamed Abdallah | @mohamedabdallahalsayed-code | Member |
| Ali Khaled | @alikhaled007 | Member |
| Rahma Kamal | @rahmamkamal14 | Member |
| Haneen Aiman | @haneenaiman9-alt | Member |
| Ritaj Mohamed | @retaajm1-svg | Member |
| Jana Eliela | @janaeliela18 | Member |

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for branch naming, commit conventions, code review, and conflict resolution.

## Useful Commands

```bash
git status
git pull origin develop
git log --oneline -10
gh pr list
gh issue list
```

## License

MIT — see [LICENSE](./LICENSE).
