# AGENTS.md

Future Beats: a static Vite and React app that plays old Soulection Radio shows as a 24/7 station.

## Commands

```bash
mise install && pnpm install
pnpm dev          # local server, needs the certificates described in README.md
pnpm test         # unit, then browser tests; see README.md for the one-off browser install
pnpm test:unit    # Vitest only
pnpm test:e2e     # Playwright only, against the built site
pnpm typecheck
pnpm lint
pnpm build        # static site in dist/
```

## Making changes

- Before calling work done, run `pnpm test`, `pnpm typecheck`, `pnpm lint` and `pnpm build`. Check visual and playback changes in a browser.
- Commit each logical change on its own, with a Conventional Commits message (`feat:`, `fix:`, `chore:`).
- Work in a git worktree by default, so the main checkout and other sessions are left alone:
  `git fetch && git worktree add .claude/worktrees/<name> -b <branch> origin/main`.
  In a new worktree, run `mise trust && mise install && pnpm install`, and copy `.env.local`
  and `.ssl/` from the main checkout if you need them. If you are already in a worktree, stay in it.
- Open a PR against `main`.

## Writing

- Write commits, PRs, comments and docs clearly and directly. Say what changed and why.
- No emojis.

## Shipping to production

Merging to `main` here does not ship anything by itself. For a change to reach
production, `~/dev/natee.biz` must be updated: it serves this app at
`natee.biz/futurebeats`.

- The plan is for `natee.biz` to clone this repo's `main` and build it, using
  `scripts/build-futurebeats.mjs`. That is not merged yet, so check how
  `natee.biz` currently gets the app before you rely on it.
- If you change how this repo installs or builds, `natee.biz` has to change to match.
