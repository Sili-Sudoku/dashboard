# MVP walkthrough

Click through the whole MVP on your own machine: sign up, publish, browse, solve, rate, comment, follow, and
sync your history. The web app also works with no server at all. That is part of the test (last section).

## Start it

You need Go, Node 24, and podman or docker (for Postgres). Run this on your own machine, not in the claude-box.

```bash
SEED_PASSWORD='pick-a-password' ./dev.sh
```

`dev.sh` starts Postgres in a container, builds the puzzle checker, starts the API on `:8080`, adds the seed data,
and starts the web app on <http://localhost:5173>. Stop it with Ctrl-C. To use your own Postgres, set `DATABASE_URL`
first and the script skips the container.

Seeded users (password is the `SEED_PASSWORD` you gave):

| User    | Role                                 |
| ------- | ------------------------------------ |
| `maker` | Owns the six seeded community puzzles |
| `admin` | Admin (use `cmd/admin`, there is no admin screen) |

No Postgres? Run the API on memory only (data is lost on restart, and there is no seed data):

```bash
cd api && VALIDATE_CMD=$PWD/../web/dist-tools/validate-puzzle COOKIE_INSECURE=true go run ./cmd/api   # build it first: cd web && npm run build:validator
cd web && npm run dev
```

## Click path

1. **Sign up.** Open `/signup`. Pick a username (3 to 24 letters, digits or `_`) and a password. The header now shows
   your name. Reload: you stay signed in. Menu, then "Sign out", then `/login` again.
2. **Publish.** `/new`, load an example (or paste your own puzzle), press "Publish…", then "Publish". The state
   goes pending, then "Published". Copy the link. Signed out? The page shows a delete token once; keep it. Later,
   `/account` can attach that puzzle to your account.
3. **Browse and open.** `/puzzles`, the "From the community" section. Filter by tag, variant or difficulty, sort by
   "Top rated", press "Show more". Open a card. The same link works in a private window.
4. **Solve.** Click a cell, press digits. Solve it for the "Solved!" dialog.
5. **Rate and comment.** On a published puzzle, menu "⋯", then "Ratings and comments". Give stars and felt difficulty.
   Write a comment. Comments are plain text: `<b>x</b>` shows as typed. A comment menu offers Report (others) or
   Delete (yours). Three reports hide a comment until an admin looks at it.
6. **Solve history.** `/settings`, switch on "Sync my solve history when signed in" (it is off by default). Solve a
   puzzle. `/history` lists your times. Sign in on another browser: the same rows are there. "Delete my synced
   history" removes the server copy.
7. **Profile and follow.** From a published puzzle, menu "⋯", then "Creator: name". On the profile press "Follow". In
   `/puzzles` the "Following" tab lists the puzzles of the creators you follow. `/account` has your public bio.

## Moderation (no admin screen)

```bash
cd api
DATABASE_URL=... go run ./cmd/admin promote <username>
DATABASE_URL=... go run ./cmd/admin hide|unhide|delete <puzzleId>
DATABASE_URL=... go run ./cmd/admin hide-comment|unhide-comment|delete-comment <commentId>
```

## Without the server

Stop the API (or open the app with it blocked). These still work, and the tests check it:

- Solve a bundled puzzle, e.g. `/p/mini-sudoku`.
- Open a `/p/<blob>` link that holds a whole puzzle.
- Author, check and import puzzles on `/new`.
- `/puzzles` shows "Cannot reach the server" for the community list and keeps the bundled puzzles.

## Automatic checks

```bash
./check.sh                  # every check, both repos
cd web && npm run test:e2e:mvp   # real Chromium, real API on memory (needs Go and `npx playwright install chromium`)
```

`test:e2e:mvp` has one test for each phase and one with the API blocked. It does not need Postgres. The Postgres
stores have the same contract tests as the memory stores; they run when you set `TEST_DATABASE_URL` (see `api/CLAUDE.md`).
