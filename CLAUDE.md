# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

Resolution Recap is a mobile-first SvelteKit 5 app for tracking a friend group's yearly metrics (sports, cakes eaten, etc.) for an annual New Year's quiz. It uses SQLite for persistence, PIN-based role auth, and supports offline entry via a service worker + IndexedDB queue.

## Commands

```bash
npm run dev                  # Start Vite dev server
npm run build                # Production build
npm run check                # svelte-check + TypeScript (run this to catch type errors)
npm run check:watch          # Same, in watch mode

# Docker local dev (recommended — matches prod Node adapter)
npm run docker:local:up      # Build and start container at localhost:5173
npm run docker:local:down    # Stop
npm run docker:local:setup   # Up + wait for health + seed test data
npm run docker:local:reseed  # Full reset: down, wipe DB, up, seed

# Database
npm run db:local:reset       # Delete local SQLite files (data/local-test.db*)
npm run seed:local           # Seed test data directly (needs DB_PATH set)
```

`npm test` runs the tests in `tests/` with Node's own test runner (Node 22.18+). They cover `boardGames.ts` and `whatsapp.ts`, which therefore import with a `.ts` extension and not through `$lib`. There is no linter.

## Environment Variables

Copy `.env.example`. Required variables:

| Variable | Purpose |
|---|---|
| `DB_PATH` | Absolute path to SQLite file |
| `TRACKER_PIN` | PIN for tracker role (full app access) |
| `ADMIN_PIN` | PIN for admin role (manage data, no stats/notes) |
| `AUTH_SECRET` | Min 32-char secret for HMAC cookie signing |
| `BACKUP_TOKEN` | Bearer token for `/api/backup/*` endpoints |
| `ORIGIN` | Full origin URL (required behind reverse proxy) |
| `DOMAIN` | Cookie domain |

## Architecture

### Request Flow

1. `src/hooks.server.ts` — Runs on every request: initialises the DB (lazy, once), logs requests, extracts the signed `auth_role` cookie into `event.locals.role`.
2. `src/routes/+layout.server.ts` — Passes `role` to the frontend so pages can gate UI.
3. `src/routes/+layout.svelte` — Shows `PinOverlay` when unauthenticated; handles auth routing.
4. Individual `+page.server.ts` files call `requireRole()` then query the DB directly.

### Authentication

`src/lib/server/auth.ts` implements PIN-based role auth:
- Three roles: `tracker` (dashboard + add entries), `admin` (bulk edit/delete, no sensitive stats) and `participant` (one person, only `/log` with their own entries and goal).
- Participant PINs are created by the tracker in Settings and stored hashed in `settings` as `person_pin:<id>`. `hooks.server.ts` restricts participants to `PARTICIPANT_PATHS`; anything they can reach must only return their own data, except the feed.
- The invite link `/join/<token>` (made in Settings, stored as `invite_token`) lets anyone who has it claim an active person without a PIN; that logs them in and shows their generated PIN once. Participants can choose another 6-digit PIN on `/log` (`POST /api/pin`); PINs are unique because the PIN alone decides who logs in. It is the only page shown without a login.
- `POST /api/auth` validates a PIN against env vars, calls `signRole()` to produce an HMAC-SHA256 signed token, and sets an `auth_role` httpOnly cookie (1 year, renewed on every visit).
- Every protected route calls `requireRole(event, 'tracker')` or `requireRole(event, 'admin')`, which verifies the cookie signature via constant-time comparison.
- In-memory rate limiter: 5 failed attempts per IP per 15 minutes. Behind the proxy this needs `ADDRESS_HEADER`, otherwise all visitors share one address.

### Database Layer

All DB logic lives in `src/lib/server/db.ts` (~3100 lines). It exports typed query functions — no ORM, raw `better-sqlite3` prepared statements. Key patterns:
- `getDb()` returns the singleton connection; call this inside server functions, never at module load time (build-time safety).
- WAL mode + foreign keys enabled on first connection.
- `initializeDatabase()` runs schema migrations and auto-seeds if the DB is empty.
- Schema migrations are additive `ALTER TABLE … ADD COLUMN IF NOT EXISTS` statements, safe to re-run.

### API Routes

REST endpoints under `src/routes/api/`. All mutating operations are POST (not REST-idiomatic PUT/PATCH — this is intentional). Backup endpoints (`/api/backup/db`, `/api/export`) use Bearer token auth via `src/lib/server/backup-auth.ts`, separate from the PIN cookie system.

### Seasons

- `getActiveSeason()` is the season new participant entries go to; `getViewedSeason(locals)` is what tracker/admin pages show (the season switcher sets a `view_season` cookie). New tracker/admin pages should use the latter.
- An entry's date decides its season, not the active season.
- `src/lib/seasonRules.ts` holds the rules from 2027 on: photo proof for every entry, and sporting goals that are final after 7 January. Goals are whole numbers from 1 to 999: use `parseGoal()` for typed input.
- Finished seasons show up in the history automatically via `getHistoricalSeasons()`.

### Photos

`src/lib/server/photos.ts` stores photo proof as files in `photos/` next to the database; `entries.photo` holds the file name. `entries.proof_status` is the tracker's verdict (NULL = not reviewed, `ok`, `rejected` with `proof_note`). A rejected or missing photo can be replaced through `POST /api/entries/<id>/photo`; the entry keeps counting. `/proof` shows all photos to the tracker only; participants see each other's for a few days in the feed. The daily backup does **not** include these files; the tracker can download them as a zip on `/proof`. The browser compresses to below 300 KB because adapter-node rejects request bodies over 512 KB.

Profile photos (`people.photo`, `/api/avatar/<id>`) are stored the same way. Show a person with `<Avatar name emoji />`: it finds the photo through `avatars` in the layout data and falls back to the emoji.

### New Sports

`SPORTS` in `src/lib/sports.ts` is the fixed list. A sport somebody types in goes to `custom_sports` and works right away: its `value` is the entry's tag. The admin sorts it out on `/admin/sports`: approve it (then everybody can choose it) or merge it into another sport (its entries are changed). `findSport()` knows both kinds, `groupedSports()` only lists approved ones. Custom sports have no translation, so always write `t.sports[s.translationKey] ?? s.englishLabel`. A participant must not see other people's new sports: `getCustomSports(personId)` leaves those out.

### Log Screen

`/log` (`LogForm.svelte`) is what participants use most, on a phone: one tap on a sport tile, a photo, and "log". The bar at the bottom always holds the next step and stays in view. After picking a photo it is shown large, because it is the proof; the entry can be logged from there. Keep it that short. Tiles come from `favouriteSports()` (this and last season), the day follows the photo's EXIF date unless it was chosen by hand, and a draft survives the phone closing the page while the camera is open. Use `PhotoButtons` for picking proof photos: it has separate camera and gallery buttons, because newer Android versions may offer no camera for `accept="image/*"`.

### Board Games

`/boardgames` is for the person who makes the next quiz (Rik): a participant whose id is in the setting `board_game_keeper`, set once at startup. `isBoardGameKeeper(locals)` guards the page and `/api/boardgames`; nobody else may see it, the tracker and admin included, because it is a surprise. It is separate from metrics and entries.

A game must not end up in the list twice. `gameKey()` in `src/lib/boardGames.ts` makes one key for all spellings of a name, `board_game_names` holds every name of a game by that key (also names of merged games), and the catalogue there knows common games with their Dutch and English names. Always look a game up with `resolveBoardGame()`. Changing `gameKey()` means recalculating the stored keys. Lookalikes are shown for judgement (`similarGames()`, answers in `board_game_distinct`), never merged automatically.

`PlayForm.svelte` has two screens, like `/log`: which game (tiles from `favouriteGames()`, or type), then who and when. Nothing else is in view then (`filling`), and the bar at the bottom holds the next step. A usual round takes one tap for the game, one per person and one to save; keep it that short. Say "ronde", not "potje". The phone's back button goes back one screen (`boardGameStep` in `page.state`). Rounds saved offline wait in `waiting.svelte.ts`.

`src/lib/whatsapp.ts` reads pasted messages or an exported chat in the browser and fills in the form, message by message; nothing is saved without a check. Only a hash of a message goes to the server (`board_game_messages`), so the same chat can be read again later; the same table makes adding safe to retry. Deleting is soft (`deleted_at`) because it can be undone.

### Feed and Notifications

- Every entry logged with a photo is posted to `/feed`, where the whole group sees it for `FEED_DAYS` days and can react. The standings must stay a surprise, so never show totals, a streak per person or older entries there; the streak is for the whole group. `getFeedEntry()` decides what is visible (also for `/api/entries/<id>/photo`): not when deleted, rejected or older, and not for entries from before the feed existed (`entries.shared = 0`).
- Under a photo people can reply (`feed_replies`); who looked at it (`feed_views`) is only shown to who posted it. `/log?camera` opens the camera right away; the sport is then chosen under the photo.
- `Camera.svelte` is our own full-screen camera; `PhotoButtons` opens it and falls back to the phone's camera app. `PhotoEditor.svelte` puts filters, text, stickers and drawings on it; `photoEdit.ts` draws them into the JPEG when it is posted (pixel by pixel, because Safari has no `ctx.filter`). Keep the sizes there shared between screen and canvas. `entries.caption` is the same text again, for the notification and alt text; `entries.notes` is private to the tracker.
- `src/lib/server/push.ts` sends Web Push to everybody else, 30 seconds after posting so an undone entry stays quiet, to the poster when somebody reacts, and to everybody in the conversation on a reply. The VAPID keys are made once and kept in `settings`. iPhones only allow notifications for an app on the home screen. The service worker is not registered on localhost, so test notifications on https.

### Offline Queue

`src/lib/stores/offlineQueue.ts` — IndexedDB-backed queue for entries created while offline. The service worker (`src/service-worker.ts`) intercepts fetch; on reconnect the queue syncs with up to 5 retries per entry.

### Sports & Metrics

`src/lib/sports.ts` defines the canonical sport type list, emoji map, grouping (cardio/strength/flexibility/team/other), and aliases used for deduplication. The `Sporting` metric uses an entry's `tags` column to store the sport type. `src/lib/ranking.ts` and `src/lib/leveling.ts` handle leaderboard scoring and achievement definitions.

### i18n

Two locales: `nl` (default) and `en`, kept in a cookie so the server renders the right language. Use `L('nl', 'en')` from `src/lib/stores/locale.svelte.ts` for text in a component and `getT()` for shared keys in `src/lib/i18n.ts`. Dutch achievement texts are in `src/lib/components/person/achievements.ts`.

### Design

- `src/app.css` holds the colours and the shared classes (`.btn`, `.card`, `.chip`, `.field`, `.score`). Colour scales flip in dark mode by themselves, so do not write `dark:` variants.
- Green is sport and actions, berry is cake, gold is only for winners, records and the past-season marker, danger is for deleting and falling behind.
- Every page starts with `PageHeader` (title, actions, season menu). Scores are drawn as tally marks with `Tally`. Icons come from `@lucide/svelte`.
- Weeks start on Monday and "today" is Dutch time (`TZ` in the Dockerfile). Use `localDateString()` and `getWeekKey()` in `db.ts`, never `toISOString()` for a date.
- The country map draws its own outlines from `src/routes/countries/world.json` (world-countries, ODbL: keep the credit).

## Deployment

Production runs via Docker + Dokploy. The `docker-compose.yml` connects to the external `dokploy-network` and mounts a named volume `resolution-recap-data` at `/app/data`. The `Dockerfile` is a multi-stage build; the final image is Node 22 Alpine.

Daily backups run via `.github/workflows/backup.yml` (midnight UTC): hits `/api/export` (JSON) and `/api/backup/db` (gzipped SQLite), commits to `backups/`. `scripts/verify-backup.py` and `check-backup.py` validate integrity.

## Svelte 5 Notes

This project uses Svelte 5 runes (`$state`, `$derived`, `$effect`) throughout. The one suppressed warning (`state_referenced_locally`) in `svelte.config.js` is intentional for specific component patterns — don't remove it.
