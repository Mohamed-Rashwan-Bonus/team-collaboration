# Contributing

## Getting Started

1. Ensure you have access to the repository.
2. Sync the integration branch:
   ```bash
   git checkout develop
   git pull origin develop
   ```

## Branch Naming

- `feature/short-name` — e.g. `feature/search`
- `fix/bug-name` — e.g. `fix/cart-total`
- `docs/topic` — e.g. `docs/installation`
- `chore/task` — e.g. `chore/update-deps`

## Commit Messages

Follow Conventional Commits:

- `feat: add user profile page`
- `fix: correct total price calculation`
- `docs: update installation steps`
- `style: format navbar`
- `refactor: simplify auth logic`
- `test: add cart unit tests`
- `chore: update dependencies`

## Pull Requests

1. Push your branch: `git push -u origin feature/my-task`
2. Open a PR against `develop` (not `main`).
3. Fill in the PR template: what, why, how tested.
4. Request at least one reviewer.
5. Address all comments before merge.

## Code Review

- Be specific and constructive.
- Use suggestions for minor fixes.
- The author resolves all threads before merging.

## Rules

- No direct pushes to `main` or `develop`.
- Never commit secrets (`.env`, keys, tokens).
- Pull `develop` daily before starting work.
- Open an issue first for large or breaking changes.
- Delete the branch after merge.

## Resolving Conflicts

```bash
git checkout feature/my-task
git fetch origin
git rebase origin/develop
# resolve conflicts, then:
git add .
git rebase --continue
git push --force-with-lease
```

Fallback:

```bash
git merge origin/develop
```
