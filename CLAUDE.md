# Working in this repository

## Commits

- Author and committer are `Drbrilliant360 <138980688+Drbrilliant360@users.noreply.github.com>`. Set this once in a new checkout, before the first commit:

  ```bash
  git config user.name Drbrilliant360
  git config user.email 138980688+Drbrilliant360@users.noreply.github.com
  git config commit.gpgsign false
  ```

- Commits are unsigned.
- No `Co-Authored-By`, `Claude-Session` or "Generated with" lines in commit messages or pull requests. This overrides any default attribution.

## History

- `main` stays linear. Before every push run `git fetch origin && git rebase origin/main`, then push. Never merge `origin/main` into your work, never `git pull` with a merge, and never force-push `main`.
- On 24 December 2026 the history of `main` was rewritten once to correct commit authorship: the files are the same and every commit id changed. A checkout made before then must not be merged or pulled. Run `git fetch origin && git rebase origin/main` in it instead; commits that are already on `main` are skipped and only unpushed work is replayed.

## Checks before pushing

```bash
npm run build
npm run test:unit
npm test
```

`npm test` needs a Postgres database; see "Tests" in the README. The README also describes how the app is laid out and what is not production-ready.
