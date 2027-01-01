# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

Resolution Recap is a mobile-first SvelteKit 5 app for tracking a friend group's yearly metrics (sports, cakes eaten, etc.) for an annual New Year's quiz. It uses SQLite for persistence, PIN-based role auth, and supports offline entry via a service worker + IndexedDB queue.

## Commands

```bash
npm run dev                  # Start Vite dev server
npm run build                # Production build
npm run check                # svelte-check + TypeScript (run this to catch type errors)
npm test                     # Vitest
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

`npm test` runs the Vitest tests (`src/**/*.test.ts`), also in CI. They cover the rules that go wrong unnoticed: what counts, the standings, the forecast and when reminders are sent, and recognising board games and sports. There is no linter.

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
| `PHOTO_BACKUP_URL`, `_KEY_ID`, `_SECRET` | Optional: private S3 bucket for a copy of the photos (see README) |

## Architecture

### Request Flow

1. `src/hooks.server.ts` — Runs on every request: initialises the DB (lazy, once), logs requests, extracts the signed `auth_role` cookie into `event.locals.role`.
2. `src/routes/+layout.server.ts` — Passes `role` to the frontend so pages can gate UI.
3. `src/routes/+layout.svelte` — Shows `PinOverlay` when unauthenticated; handles auth routing.
4. Individual `+page.server.ts` files call `requireRole()` then query the DB directly.

### Authentication

`src/lib/server/auth.ts` implements PIN-based role auth:
- Three roles: `tracker` (dashboard + add entries), `admin` (bulk edit/delete, no sensitive stats) and `participant` (one person: `/log` with their own entries and goal, plus the shared `/feed`, `/stand` and `/album`).
- Participant PINs are created by the tracker in Settings and stored hashed in `settings` as `person_pin:<id>`. `hooks.server.ts` restricts participants to `PARTICIPANT_PATHS`; anything they can reach must only return their own data, except the feed, the standings and the album.
- The invite link `/join/<token>` (made in Settings, stored as `invite_token`) lets anyone who has it claim an active person without a PIN; that logs them in and shows their generated PIN once. Participants can choose another 6-digit PIN on `/log` (`POST /api/pin`); PINs are unique because the PIN alone decides who logs in. It is the only page shown without a login.
- `POST /api/auth` validates a PIN against the hashes in `settings` (the env vars only fill an empty database), produces an HMAC-SHA256 signed token that also holds a fingerprint of the PIN, so a new PIN logs out every device, and sets an `auth_role` httpOnly cookie (1 year, renewed on every visit).
- One device can hold several logins, at most one per role, so who manages the group can also take part: the cookie holds them all (`locals.sessions`) and the first is in use. Only that one gives rights; never check the others for access. The page decides which one is used (`sessionForPage()`): everybody's pages open as yourself, managing pages as tracker or admin, and `?tracker` asks for the tracker's version of a page both have. Requests for data follow the page they come from (the Referer). `AddLogin` adds one with its PIN, `MainMenu` has the managing pages, as an extra next to the app that everybody has; links to pages of another login need `data-sveltekit-reload`; `menuLinks.ts` has the pages per role, logging out ends them all.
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
- `src/lib/seasonRules.ts` holds the rules from 2027 on: a photo for every entry, and sporting goals that are final after 7 January. Goals are whole numbers from 1 to 999: use `parseGoal()` for typed input.
- Finished seasons show up in the history automatically via `getHistoricalSeasons()`.

### Photos

`src/lib/server/photos.ts` stores photos as files in `photos/` next to the database; `entries.photo` holds the file name of the first photo, `entry_photos` the others (at most `MAX_PHOTOS` together; use `getEntryPhotos()`). `/api/entries/<id>/photo` adds (POST), shows and removes one photo; `?v=` is the start of its file name. The daily backup does **not** include these files. `src/lib/server/photoBackup.ts` copies them every hour to a private bucket (when `PHOTO_BACKUP_*` is set) and brings back what is missing here. It only deletes there what `removePhoto()` deleted here: never delete a photo file in another way. Everybody can also download them as a zip on `/album`. The browser compresses to below 300 KB, and `BODY_SIZE_LIMIT` in the Dockerfile leaves room for five of them in one request.

`/album` shows all photos of the year to the whole group, with reactions and replies. Only the tracker also sees those with `entries.shared = 0`, from before people knew that the group would see them.

Photos of a moment that is not an entry, such as New Year's Eve, are a set: a title, a date, a text and up to `MAX_SET_PHOTOS` photos (`photo_sets`, `set_photos`, `src/lib/server/photoSets.ts`). Anybody can start one on `/album` and add photos to somebody else's. They never count for anything. The phone sends the photos one by one, each with a `clientId`, so a failed one can be tried again. The date is only for show: a set belongs to the season in which it was made.

Profile photos (`people.photo`, `/api/avatar/<id>`) are stored the same way. Show a person with `<Avatar name emoji />`: it finds the photo through `avatars` in the layout data and falls back to the emoji.

`&small` gives a 360 px square for lists (`readThumb()`, made on first use in `photos/thumbs/`). With `?v=` the browser keeps a photo for a month, as a file never changes: always put it in the URL.

### Standings

`/stand` is the open competition for participants; `src/lib/standings.ts` ranks, `src/lib/server/standings.ts` collects. The board on top is progress on your own goal, and "this week" starts at zero every Monday, so that not only the fittest can win. The text about yourself says what you can do next, never only how far behind you are. Keep that tone.

### Forecast

`src/lib/forecast.ts` is the only forecast: use it for every expected total. It is a small statistical model (gamma-Poisson) that starts from somebody's pace of last season (`getUsualPace()`, the group's average for new people) and learns from every day of this year. Tested on 2026, starting from the totals of 2025, it was 7.9 workouts off on average, against 9.7 for simply extending the pace. Recent form, day of the week and time of year made it worse, so test again on a whole season before adding them. Learning from how the whole group does compared with last year made it worse too. It works from 1 January, as it starts from last year; only comparisons of the pace wait until `PACE_FROM`. `getYearForecast()` makes the chart on `/stand` (`YearForecast.svelte`): you only see your own, and the tracker sees everybody's on the person pages. About yourself, below 20% no chance is mentioned but only what it takes, and a change is only told when it went up. The goal form on `/log` uses it to help choose a goal.

### Year Film

`/film` is the data visualisation for New Year's Eve, on the big screen: `Film.svelte` shows the scenes, `src/lib/yearStory.ts` does the sums. The tracker can play it all year; the others get it from 1 January after the season (`filmSeason()`), and never for seasons before 2027. Scenes without data are left out. `src/lib/profiles.ts` gives everybody a title for what sets them apart from the rest (never the same one twice), which the group guesses before the names appear, and finds the two who are most alike. `/reveal` is the older quiz with prizes, for seasons in which the results were secret.

### What Counts

We trust each other: nobody checks the photos. But if the group disagrees with an entry, people vote against it under the photo (`entry_votes`). With `VOTES_NEEDED` votes `entries.proof_status` becomes `rejected` and the entry no longer counts, though it stays in the feed and the album. The tracker can overrule that (`ok`). Changing the sport clears the votes.

Every total, streak or ranking must read from the view `counted_entries`, not from `entries`: it leaves out deleted and voted-out entries.

### New Sports

`SPORTS` in `src/lib/sports.ts` is the fixed list. A sport somebody types in goes to `custom_sports` and works right away: its `value` is the entry's tag. The admin sorts it out on `/admin/sports`: approve it (then everybody can choose it) or merge it into another sport (its entries are changed). `findSport()` knows both kinds, `groupedSports()` only lists approved ones. Custom sports have no translation, so always write `t.sports[s.translationKey] ?? s.englishLabel`.

### Sport Icons

Show a sport or metric with `<ActivityIcon sport={tag} metric={metric} />`, never with its emoji. Every sport has its own 3D picture in `src/lib/sport-icons/<value>.webp` (384 px, transparent, as they are photo stickers too); a new one in `SPORTS` needs one too, and a test checks it. The emoji are still there for plain text: notifications, shared messages and the text labels on photos. Lists in a `<select>` show only the name. For added sports and metrics the chosen emoji decides the picture (`BY_EMOJI` in `src/lib/sportIcons.ts`), and an emoji without one is shown itself.

The pictures and the app icon are modelled in code, so they stay one family: `scripts/icons/models.py` has the objects, `people.py` the figures (`person()` takes the joints), `kit.py` the shapes, light and camera. `python scripts/icons/render.py padel` renders one again (Python 3.13, `pip install bpy pillow`). Draw the sport being done when the gear alone does not say which sport it is, and look at it at 44 px, on white and on dark. The app icon (`app`) shows the tally mark on a die, with a pawn, as board games are the theme of 2027; what matters must stay inside the circle that Android cuts out of `icon-maskable.png`.

### Log Screen

`/log` (`LogForm.svelte`) is what participants use most, on a phone: one tap on a sport tile, a photo, and "log". The bar at the bottom always holds the next step and stays in view. After picking a photo it is shown large; the entry can be logged from there, and more photos can be added. Keep it that short. Tiles come from `getSportTiles()` (also used for the tracker's pickers): only what this person did this and last year, recent logs weighing more (sports of the group only for who has hardly logged); test on real logs before changing `favouriteSports()`, the day follows the photo's EXIF date unless it was chosen by hand, and a draft survives the phone closing the page while the camera is open. Text on the photo that names one sport (`sportInText()`, a word list) chooses it, and so does the first sport sticker (`Item.sticker`, the same pictures as the icons, also for cake), unless one was tapped. Use `PhotoButtons` for picking photos: it has separate camera and gallery buttons, because newer Android versions may offer no camera for `accept="image/*"`.

### Board Games

`/boardgames` is for the person who makes the next quiz (Rik): a participant whose id is in the setting `board_game_keeper`, set once at startup. `isBoardGameKeeper(locals)` guards the page and `/api/boardgames`; nobody else may see it, the tracker and admin included, because it is a surprise. It is separate from metrics and entries.

A game must not end up in the list twice. `gameKey()` in `src/lib/boardGames.ts` makes one key for all spellings of a name, `board_game_names` holds every name of a game by that key (also names of merged games), and the catalogue there knows common games with their Dutch and English names. Always look a game up with `resolveBoardGame()`. Changing `gameKey()` means recalculating the stored keys. Lookalikes are shown for judgement (`similarGames()`, answers in `board_game_distinct`), never merged automatically.

`PlayForm.svelte` has two screens, like `/log`: which game (tiles from `favouriteGames()`, or type), then who and when. Nothing else is in view then (`filling`), and the bar at the bottom holds the next step. A usual round takes one tap for the game, one per person and one to save; keep it that short. Say "ronde", not "potje". The phone's back button goes back one screen (`boardGameStep` in `page.state`). Rounds saved offline wait in `waiting.svelte.ts`.

`src/lib/whatsapp.ts` reads pasted messages or an exported chat in the browser and fills in the form, message by message; nothing is saved without a check. Only a hash of a message goes to the server (`board_game_messages`), so the same chat can be read again later; the same table makes adding safe to retry. Deleting is soft (`deleted_at`) because it can be undone.

### Feed and Notifications

- Every entry logged with a photo is posted to `/feed`, where the whole group sees it for `FEED_DAYS` days and can react; after that it is in the album. From 2027 on it is an open competition, so the standings are no secret. `getFeedEntry()` decides what the group may see (also for `/api/entries/<id>/photo`).
- Under a photo people can reply (`feed_replies`); who looked at it (`feed_views`) is only shown to who posted it. `/log?camera` opens the camera right away; the sport is then chosen under the photo.
- `Camera.svelte` is our own full-screen camera; `PhotoButtons` opens it and falls back to the phone's camera app. `PhotoEditor.svelte` puts filters, text, stickers and drawings on it; `photoEdit.ts` draws them into the JPEG when it is posted (pixel by pixel, because Safari has no `ctx.filter`). Keep the sizes there shared between screen and canvas. `entries.caption` is the same text again, for the notification and alt text; `entries.notes` is private to the tracker.
- `src/lib/server/push.ts` sends Web Push to everybody else, 30 seconds after posting so an undone entry stays quiet, to the poster when somebody reacts, and to everybody in the conversation on a reply. The VAPID keys are made once and kept in `settings`. Every notification has a `url` and is silent between 22:00 and 8:00.
- `src/lib/server/reminders.ts` checks every five minutes whether somebody needs a reminder: no goal yet, the standings on Sunday evening, or a week without an entry (once per silence). At most one a day per person, kept in `reminders_sent`. People choose per phone (`push_subscriptions.photos` and `.reminders`).
- iPhones only allow notifications for an app on the home screen. The service worker is not registered on localhost, so test notifications on https.

### Offline Queue

`src/lib/stores/offlineQueue.ts` — IndexedDB-backed queue for entries created while offline. The service worker (`src/service-worker.ts`) intercepts fetch; on reconnect the queue syncs with up to 5 retries per entry. Each entry has a `clientId` from the phone; the server stores it once, also when it arrives twice.

### New Versions

A new version never reloads the page by itself, because somebody may be taking a photo. `UpdateBar` shows a button when the server has a newer one (checked on opening the app and every five minutes); `src/lib/update.ts` lets the new service worker take over and reloads. Opening the app always gets the newest page from the network.

### Sports & Metrics

`src/lib/sports.ts` defines the canonical sport type list, grouping (cardio/strength/flexibility/team/other), and aliases used for deduplication. The `Sporting` metric uses an entry's `tags` column to store the sport type. `src/lib/ranking.ts` and `src/lib/leveling.ts` handle leaderboard scoring and achievement definitions.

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

Daily backups run via `.github/workflows/backup.yml` (midnight UTC): hits `/api/export` (JSON) and `/api/backup/db` (gzipped SQLite), commits to `backups/`. The database copy is cleaned first: no PINs, invite link, VAPID keys or push addresses, so after restoring one people need new PINs. `scripts/verify-backup.py` and `check-backup.py` validate integrity.

## Svelte 5 Notes

This project uses Svelte 5 runes (`$state`, `$derived`, `$effect`) throughout. The one suppressed warning (`state_referenced_locally`) in `svelte.config.js` is intentional for specific component patterns — don't remove it.
