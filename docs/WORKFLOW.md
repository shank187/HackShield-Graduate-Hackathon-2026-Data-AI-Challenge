# Working together online

## First time

Needs: Git, `uv` 0.13, Node 20.9 or newer, Docker (for the web app).

```bash
git clone https://github.com/shank187/HackShield-Graduate-Hackathon-2026-Data-AI-Challenge.git
cd HackShield-Graduate-Hackathon-2026-Data-AI-Challenge
git switch BRANCH_Leetdata
git config user.name "<github-username>"
git config user.email "<id>+<github-username>@users.noreply.github.com"   # GitHub > Settings > Emails
make setup
make check
```

## Each task

```bash
git switch BRANCH_Leetdata && git pull --rebase
git switch -c feat/<area>-<topic>
# work, then
make check
git add <files you changed>
git commit -m "feat(<scope>): <what>"
git push -u origin HEAD
gh pr create -R shank187/HackShield-Graduate-Hackathon-2026-Data-AI-Challenge --base BRANCH_Leetdata --fill
```

The other person reviews, then squash-merges and deletes the branch. Keep pull requests small: merge every 1-2 hours.

## Before merging a change to readers, rules or reasoning

```bash
make check
cd src/backend && uv run python -m evaluation.harness   # rewrites results/metrics.json
```

All official and perturbed cases must still match. A model is added only under the rules in `ROADMAP.md`.

## No conflicts

- One owner per file (`CONTRACT.md` section 1). Write code the way `PATTERNS.md` shows.
- Before pushing: `git fetch && git rebase origin/BRANCH_Leetdata`.
- New dependency: tell the other first, then `uv add <name>` and push that change alone.
- Conflict in `uv.lock`: never edit it by hand. Take the team branch's file, then run `uv lock`.
- Say in chat what you are starting and what you just merged.

## Never

- Force-push or commit to `main`; push to the organizer repository; merge or close PR #6.
- `git add .`; commit `.env`, keys, datasets, model weights or `runs/`.

## Versions

- Python 3.12 (`.python-version`), Node 22 in Docker (`.nvmrc`).
- Exact package versions are in `uv.lock` and `package-lock.json`; install with `make setup`, which does not change them.
- Commits: `feat|fix|test|docs|refactor|chore(scope): summary`.
- Tag working states: `git tag v0.1.0 && git push origin v0.1.0` (first time the four cases pass), then `v0.2.0`, ...

## CI

`.github/workflows/ci.yml` runs the checks on push and pull request. On a fork, enable it once in the repository's Actions tab.
