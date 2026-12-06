# Notes for AI agents working on LockIn

## Feature flags

Flags live in `src/lib/features.ts`. A flag set to `false` means the feature is finished and waiting
for something outside the client. Do not remove such a flag as dead code.

| Flag | State | Read first |
| --- | --- | --- |
| `friendsLeaderboard` | **On.** A daily leaderboard (today's focus, starts over at midnight) and the rank slam, played against 10 built-in rivals (`RIVALS` in `src/lib/friends-leaderboard.ts`). Real friends wait for accounts and a backend (v1.1). | `docs/v1.1-friends-leaderboard.md` |

The owner chose the rival ceilings: #10 stops at 1h, #5 at 1h50 and #1 (Final Boss) at 2h30, 10 minutes apart.
If you change them, update `scripts/test-friends-leaderboard.mjs` to match.
Dev server preview: `window.__lockinPreviewFriendsRankUp({ from: 11, to: 7 })`, or `({ from: 2, to: 1 })` for the boss.

## Ground rules
- Never touch the real user profile at `%APPDATA%\lockin`. To run the app for testing, use a temp
  `--user-data-dir=<temp folder>` with `LOCKIN_SKIP_SINGLE_INSTANCE=1`.
- `lockin-promo/` is a separate video project. Leave it alone.
- `npm test` and `npx tsc -b` must pass. Architecture and decisions: `docs/PROJECT_STATE.md`, `docs/DECISIONS.md`.
