# Notes for AI agents working on LockIn

## Hidden features (built, switched off on purpose)

Flags live in `src/lib/features.ts`. A flag set to `false` means the feature is finished and waiting
for something outside the client. Do not remove it as dead code.

| Flag | Waiting for | Read first |
| --- | --- | --- |
| `friendsLeaderboard` | Accounts + a backend that returns friends' weekly focus (v1.1, "fullstack") | `docs/v1.1-friends-leaderboard.md` |

Dev-only preview: `localStorage.setItem('lockin:ff:<flag>', '1')` then reload (ignored in packaged builds).
The friends rank slam also has `window.__lockinPreviewFriendsRankUp({ from: 8, to: 7 })` on the dev server.

## Ground rules
- Never touch the real user profile at `%APPDATA%\lockin`. To run the app for testing, use a temp
  `--user-data-dir=<temp folder>` with `LOCKIN_SKIP_SINGLE_INSTANCE=1`.
- `lockin-promo/` is a separate video project. Leave it alone.
- `npm test` and `npx tsc -b` must pass. Architecture and decisions: `docs/PROJECT_STATE.md`, `docs/DECISIONS.md`.
