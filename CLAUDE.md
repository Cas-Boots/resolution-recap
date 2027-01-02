# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

Resolution Recap is a mobile-first SvelteKit 3 and Svelte 5 app for tracking a friend group's yearly metrics (sports, cakes eaten, etc.) for an annual New Year's quiz. It uses SQLite for persistence, PIN-based role auth, and supports offline entry via a service worker + IndexedDB queue.

## Commands

```bash
npm run dev                  # Start Vite dev server
npm run build                # Production build
npm run check                # svelte-check + TypeScript (run this to catch type errors)
npm test                     # Vitest
npm run lint                 # ESLint
npm run smoke                # Opens every page of the build in Chrome, with an empty database
npm run verify               # All of the above, in the order of CI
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

`npm test` runs the Vitest tests (`src/**/*.test.ts`), also in CI. They cover the rules that go wrong unnoticed: what counts, the standings, the forecast, when reminders are sent, recognising board games and sports, who may call which endpoint, migrations and backups. A new endpoint must be added to the list in `access.test.ts`. CI also lints, builds and opens every page (`scripts/smoke.mjs`).

## Environment Variables

Copy `.env.example`. Required variables:

| Variable | Purpose |
|---|---|
| `DB_PATH` | Absolute path to SQLite file |
| `ADMIN_PIN` | Reserve PIN, only used to fill an empty database (`TRACKER_PIN` is the older name of a second one) |
| `AUTH_SECRET` | Min 32-char secret for HMAC cookie signing |
| `BACKUP_TOKEN` | Bearer token for `/api/backup/*` endpoints |
| `ORIGIN` | Full origin URL (required behind reverse proxy) |
| `DOMAIN` | Cookie domain |
| `PHOTO_BACKUP_URL`, `_KEY_ID`, `_SECRET` | Optional: private S3 bucket for a copy of the photos (see README) |

## Architecture

### Request Flow

1. `src/hooks.server.ts` — Runs on every request: initialises the DB (lazy, once), logs requests, finds out from the signed cookie who this is (`sessions.ts`) and puts that in `event.locals`.
2. `src/routes/+layout.server.ts` — Passes `me` to the frontend so pages can gate UI.
3. `src/routes/+layout.svelte` — Shows `PinOverlay` when unauthenticated; handles auth routing.
4. Individual `+page.server.ts` files call `requireLogin()` or `requireManager()`, then query the DB directly.

### Authentication

There is one kind of login: you are yourself. Managing the group is something a person may do as well (`people.is_manager`), not another login. The reserve PIN is nobody in the group and may manage everything; it is for an empty database and for when no manager can log in.

- `locals.personId` is who it is (undefined with the reserve PIN), `locals.isManager` whether they may manage the group. Pages check with `requireLogin(locals)` or `requireManager(locals)` from `auth.ts`, endpoints with `allow` (see API Routes).
- `mayOpen()` in `sessions.ts` is a second lock in `hooks.server.ts`: who is not a manager only gets to `PERSON_PATHS`. Anything they can reach must only return their own data, except the feed, the standings, the achievements, the album, and finished seasons (`/history`, `/film`).
- PINs are made by a manager on `/admin/people` and stored hashed in `settings` as `person_pin:<id>` (`db/pins.ts`). They are unique, because the PIN alone decides who logs in. Removing the PIN or deactivating somebody also takes managing away.
- The invite link `/join/<token>` (`invite_token`) lets anyone who has it claim an active person without a PIN, never a manager; that logs them in and shows their PIN once. It is the only page shown without a login. People can choose another 6-digit PIN on `/log` (`POST /api/pin`).
- `POST /api/auth` checks a PIN and sets an httpOnly cookie, signed with HMAC-SHA256 (1 year, renewed on every visit). It also holds a fingerprint of the PIN, so a new PIN logs out every device. The name of the cookie and its `tracker`/`admin` texts are from when those were separate logins; they stay, so nobody is logged out.
- A device can hold several logins from that time. They count together: the person from one, managing from another.
- In-memory rate limiter: 5 failed attempts per IP per 15 minutes. Behind the proxy this needs `ADDRESS_HEADER`, otherwise all visitors share one address.

### Menu

`src/lib/menuLinks.ts` holds all links. `Navigation.svelte` shows one bar for everybody, and below it a second row with the pages for managing the group when one of those is open. A new page for managing goes under `/admin` and in `manageLinks()`.

### Database Layer

All queries live in `src/lib/server/db/`, one module per subject (`entries.ts`, `feed.ts`, `pins.ts`, …). Import from `#lib/server/db/index.ts`, which passes everything on (`index.ts`); within the folder import from the module itself. No ORM, raw `better-sqlite3` prepared statements, and typed functions. Put a new query in the module of its subject.
- `db` opens the database on first use, so never query at module load time (build-time safety).
- To change the database, add a migration at the end of `MIGRATIONS` in `migrations.ts`; never change one that was released. Each runs once and completely or not at all (`PRAGMA user_version`), and a copy of the database from before is kept next to it. Only add, so the previous version still works after a rollback.
- A new table goes in `BACKUP_TABLES` or `NOT_IN_BACKUP` (`backup.ts`), or a test fails. New columns are in the backup by themselves.
- `seed.ts` fills an empty database.

### API Routes

Every `+server.ts` under `src/routes/api/` is made with `endpoint({ allow, body, query, season }, handler)` from `src/lib/server/endpoint.ts`. `allow` says who may call it: `person`, `manager`, `keeper` (board games), `backup` (Bearer token) or `'everyone'`. `body` and `query` are valibot schemas (shared ones in `schemas.ts`); the handler gets the checked values and returns an object, or `problem(status, text)`. A handler that lets in a `person` must check that it is about their own data.

In the browser use `callApi()` from `src/lib/api.ts`. It never throws: look at `ok` and `status` (0 is no connection).

### Seasons

- `getActiveSeason()` is the season new participant entries go to; `getViewedSeason(locals)` is what the other pages show (chosen with the season switcher, kept in a `view_season` cookie). Everybody can look back at finished seasons; only managers see one that is still being prepared (`maySeeSeason()`). New pages should use the latter, but `/log` and `/feed` are always about now.
- 2025 and 2024 are from before the app: only their final results are known (`HISTORICAL_SEASONS`), so they are on `/history` and not in the switcher. `/stand` links to it. The forecast there is only for managers.
- An entry's date decides its season, not the active season.
- `src/lib/seasonRules.ts` holds the rules from 2027 on: a photo for every entry, and sporting goals that are final after 7 January. Goals are whole numbers from 1 to 999: use `parseGoal()` for typed input.
- Finished seasons show up in the history automatically via `getHistoricalSeasons()`.

### Photos

`src/lib/server/photos.ts` stores photos as files in `photos/` next to the database; `entries.photo` holds the file name of the first photo, `entry_photos` the others (at most `MAX_PHOTOS` together; use `getEntryPhotos()`). `/api/entries/<id>/photo` adds (POST), shows and removes one photo; `?v=` is the start of its file name. The daily backup does **not** include these files. `src/lib/server/photoBackup.ts` copies them every hour to a private bucket (when `PHOTO_BACKUP_*` is set) and brings back what is missing here. It only deletes there what `removePhoto()` deleted here: never delete a photo file in another way. Everybody can also download them as a zip on `/album`. The browser compresses to below 300 KB, and `BODY_SIZE_LIMIT` in the Dockerfile leaves room for five of them in one request.

`EntrySheet.svelte` is the one place to change something you logged: add, replace and delete photos, or delete the entry. It opens from `/log`, your own posts in the feed, and the album. Every entry keeps at least one photo, so the only one can be replaced but not deleted. Deleting an entry asks nothing but can be undone right there; people can bring back what they deleted themselves, not what a manager took away (`deletedByPerson()`). In `PhotoEditor` a sticker that was just added or tapped has a button to take it off.

`/album` shows all photos of the year to the whole group, with reactions and replies. Only managers also see those with `entries.shared = 0`, from before people knew that the group would see them.

Photos of a moment that is not an entry, such as New Year's Eve, are a set: a title, a date, a text and up to `MAX_SET_PHOTOS` photos (`photo_sets`, `set_photos`, `src/lib/server/photoSets.ts`). Anybody can start one on `/album` and add photos to somebody else's. They never count for anything. The phone sends the photos one by one, each with a `clientId`, so a failed one can be tried again. The date is only for show: a set belongs to the season that was open in the album when it was made. People react and reply to each photo of a set (`set_reactions`, `set_replies`, by the id in `set_photos`), which goes away with the photo.

Profile photos (`people.photo`, `/api/avatar/<id>`) are stored the same way. Show a person with `<Avatar name emoji />`: it finds the photo through `avatars` in the layout data and falls back to the emoji.

`&small` gives a 360 px square for lists and `&medium` an 800 px wide one for the feed (`readThumb()`, made on first use in `photos/thumbs/`). Give a photo in the feed its size from `photoShape()`, so nothing jumps when it arrives. With `?v=` the browser keeps a photo for a month, as a file never changes: always put it in the URL.

### Standings

`/stand` is the open competition for participants; `src/lib/standings.ts` ranks, `src/lib/server/standings.ts` collects. The board on top is progress on your own goal, and "this week" starts at zero every Monday, so that not only the fittest can win. The text about yourself says what you can do next, never only how far behind you are. Keep that tone.

### Achievements

`/achievements` (linked from `/stand` and `/log`) shows what you earned this season, how far you are and who has what. The list and all rules are in `src/lib/achievements.ts`, the texts too; `src/lib/server/achievements.ts` collects the logs. Nothing is stored: everything is worked out from `counted_entries`, so undoing an entry or voting it out takes its achievements back, and changing a rule also changes earlier seasons. The table `achievements` is from before that and no longer used. An achievement belongs to the entry that did it: it shows after logging and above that photo in the feed. Try a new rule on the logs of a whole year first, so that it is neither given away nor out of reach, and do not reward working out every day for weeks.

### Forecast

`src/lib/forecast.ts` is the only forecast: use it for every expected total. It is a small statistical model (gamma-Poisson) that starts from somebody's pace of last season (`getUsualPace()`, the group's average for new people) and learns from every day of this year. Tested on 2026, starting from the totals of 2025, it was 7.9 workouts off on average, against 9.7 for simply extending the pace. Recent form, day of the week and time of year made it worse, so test again on a whole season before adding them. Learning from how the whole group does compared with last year made it worse too. It works from 1 January, as it starts from last year; only comparisons of the pace wait until `PACE_FROM`. `getYearForecast()` makes the chart on `/stand` (`YearForecast.svelte`): you only see your own, and managers see everybody's on the person pages. About yourself, below 20% no chance is mentioned but only what it takes, and a change is only told when it went up. The goal form on `/log` uses it to help choose a goal.

### Year Film

`/film` is the data visualisation for New Year's Eve, on the big screen: `Film.svelte` shows the scenes, `src/lib/yearStory.ts` does the sums. Managers can play it all year; the others get it from 1 January after the season (`filmSeason()`). Scenes without data are left out. `src/lib/profiles.ts` gives everybody a title for what sets them apart from the rest (never the same one twice), which the group guesses before the names appear, and finds the two who are most alike. `/reveal` is the older quiz with prizes, for seasons in which the results were secret.

### What Counts

We trust each other: nobody checks the photos. But if the group disagrees with an entry, people vote against it under the photo (`entry_votes`). With `VOTES_NEEDED` votes `entries.proof_status` becomes `rejected` and the entry no longer counts, though it stays in the feed and the album. A manager can overrule that (`ok`). Changing the sport clears the votes.

Every total, streak or ranking must read from the view `counted_entries`, not from `entries`: it leaves out deleted and voted-out entries.

### New Sports

`SPORTS` in `src/lib/sports.ts` is the fixed list. A sport somebody types in goes to `custom_sports` and works right away: its `value` is the entry's tag. A manager sorts it out on `/admin/sports`: approve it (then everybody can choose it) or merge it into another sport (its entries are changed). `findSport()` knows both kinds, `groupedSports()` only lists approved ones. Custom sports have no translation, so always write `t.sports[s.translationKey] ?? s.englishLabel`.

### Sport Icons

Show a sport or metric with `<ActivityIcon sport={tag} metric={metric} />`, never with its emoji. Every sport has its own 3D picture in `src/lib/sport-icons/<value>.webp` (384 px, transparent, as they are photo stickers too); a new one in `SPORTS` needs one too, and a test checks it. The emoji are still there for plain text: notifications, shared messages and the text labels on photos. Lists in a `<select>` show only the name. For added sports and metrics the chosen emoji decides the picture (`BY_EMOJI` in `src/lib/sportIcons.ts`), and an emoji without one is shown itself.

The pictures and the app icon are modelled in code, so they stay one family: `scripts/icons/models.py` has the objects, `people.py` the figures (`person()` takes the joints), `kit.py` the shapes, light and camera. `python scripts/icons/render.py padel` renders one again (Python 3.13, `pip install bpy pillow`). Draw the sport being done when the gear alone does not say which sport it is, and look at it at 44 px, on white and on dark. The app icon (`app`) shows the tally mark on a die, with a pawn, as board games are the theme of 2027; what matters must stay inside the circle that Android cuts out of `icon-maskable.png`.

### Log Screen

`/log` (`LogForm.svelte`) is what participants use most, on a phone: a photo, one tap on the sport, and "log". The photo comes first, at the top; who taps a sport tile first can still do that. The bar at the bottom always holds the next step and stays in view. After picking a photo it is shown large; the entry can be logged from there, and more photos can be added. Keep it that short. Tiles come from `getSportTiles()` (also used for the tracker's pickers): only what this person did this and last year, recent logs weighing more (sports of the group only for who has hardly logged); test on real logs before changing `favouriteSports()`, the day follows the photo's EXIF date unless it was chosen by hand, and a draft survives the phone closing the page while the camera is open. Text on the photo that names one sport (`sportInText()`, a word list) chooses it, and so does the first sport sticker (`Item.sticker`, the same pictures as the icons, also for cake), unless one was tapped. Use `PhotoButtons` for picking photos: it has separate camera and gallery buttons, because newer Android versions may offer no camera for `accept="image/*"`.

### Board Games

`/boardgames` is for the person who makes the next quiz (Rik): a participant whose id is in the setting `board_game_keeper`, set once at startup. `isBoardGameKeeper(locals)` guards the page and `/api/boardgames`; nobody else may see it, managers included, because it is a surprise. It is separate from metrics and entries.

A game must not end up in the list twice. `gameKey()` in `src/lib/boardGames.ts` makes one key for all spellings of a name, `board_game_names` holds every name of a game by that key (also names of merged games), and the catalogue there knows common games with their Dutch and English names. Always look a game up with `resolveBoardGame()`. Changing `gameKey()` means recalculating the stored keys. Lookalikes are shown for judgement (`similarGames()`, answers in `board_game_distinct`), never merged automatically.

`PlayForm.svelte` has two screens, like `/log`: which game (tiles from `favouriteGames()`, or type), then who and when. Nothing else is in view then (`filling`), and the bar at the bottom holds the next step. A usual round takes one tap for the game, one per person and one to save; keep it that short. Say "ronde", not "potje". The phone's back button goes back one screen (`boardGameStep` in `page.state`). Rounds saved offline wait in `waiting.svelte.ts`.

`src/lib/whatsapp.ts` reads pasted messages or an exported chat in the browser and fills in the form, message by message; nothing is saved without a check. Only a hash of a message goes to the server (`board_game_messages`), so the same chat can be read again later; the same table makes adding safe to retry. Deleting is soft (`deleted_at`) because it can be undone.

### Feed and Notifications

- Every entry logged with a photo is posted to `/feed`, where the whole group sees it for `FEED_DAYS` days and can react; after that it is in the album. From 2027 on it is an open competition, so the standings are no secret. `getFeedEntry()` decides what the group may see (also for `/api/entries/<id>/photo`).
- `PhotoTalk.svelte` shows reactions and replies, also for the photos of a set; the emoji to choose from are in `src/lib/feed.ts`, a few at hand and the rest behind a button. People can react to their own photos too. `PostTalk.svelte` adds the votes and who saw it. A notification about a photo that left the feed opens it in the album (`/album?season=&entry=` or `&set=&photo=`).
- Under a photo people can reply (`feed_replies`); who looked at it (`feed_views`) is only shown to who posted it. `/log?camera` opens the camera right away; the sport is then chosen under the photo.
- `Camera.svelte` is our own full-screen camera; `PhotoButtons` opens it and falls back to the phone's camera app. `PhotoEditor.svelte` puts filters, text, stickers and drawings on it; `photoEdit.ts` draws them into the JPEG when it is posted (pixel by pixel, because Safari has no `ctx.filter`). Keep the sizes there shared between screen and canvas. `entries.caption` is the same text again, for the notification and alt text; `entries.notes` is only for managers.
- `src/lib/server/push.ts` sends Web Push to everybody else, 30 seconds after posting so an undone entry stays quiet, to the poster when somebody reacts, and to everybody in the conversation on a reply. The VAPID keys are made once and kept in `settings`. Every notification has a `url` and is silent between 22:00 and 8:00.
- Notifications only reach who switched them on, on their own phone: no browser lets us do that for them. `NotifyCard` asks on `/log` (also before there is a goal) and `/feed`, and `/admin/people` shows managers who does not get them.
- `src/lib/server/reminders.ts` checks every five minutes whether somebody needs a reminder: no goal yet, the standings on Sunday evening, or a week without an entry (once per silence). At most one a day per person, kept in `reminders_sent`. People choose per phone (`push_subscriptions.photos` and `.reminders`).
- iPhones only allow notifications for an app on the home screen. The service worker is not registered on localhost, so test notifications on https.

### Home Screen

`src/lib/install.svelte.ts` knows how Recap gets on the home screen of this phone: one tap when Chrome offers it (`app.html` catches `beforeinstallprompt`, which can come before the page has started), otherwise the steps for an iPhone, another Android browser or the browser inside another app. `InstallSteps` shows that. `InstallCard inviting` is the invitation on `/log` and after joining; after "Niet nu" it is folded up at the bottom of `/log`. Nothing shows on a computer or when the app is already there. An iPhone may ask for the PIN again in the app, so `PinOverlay` explains that.

### Offline Queue

`src/lib/stores/offlineQueue.ts` — IndexedDB-backed queue for entries created while offline. The service worker (`src/service-worker/index.ts`) intercepts fetch; on reconnect the queue syncs with up to 5 retries per entry. Each entry has a `clientId` from the phone; the server stores it once, also when it arrives twice.

### Speed

It has to feel quick on an average phone: a Lighthouse score (mobile) of 95 or more on every page with a year of photos in it.

- `compress.ts` compresses pages and JSON in `hooks.server.ts`; neither the adapter nor the proxy does that.
- Format dates with `formatDay()` from `src/lib/dates.ts`, never `toLocaleDateString()` in a list: that makes a new formatter on every call.
- Something that only shows up after loading (such as `NotifyCard`) goes below what people are looking at.
- The service worker keeps files with a hash in their name without checking them again. Large files that few pages need are in `ON_DEMAND`, so they are not downloaded with every new version.

### New Versions

A new version never reloads the page by itself, because somebody may be taking a photo. `UpdateBar` shows a button when the server has a newer one (checked on opening the app and every five minutes); `src/lib/update.ts` lets the new service worker take over and reloads. Opening the app always gets the newest page from the network.

### Sports & Metrics

`src/lib/sports.ts` defines the canonical sport type list, grouping (cardio/strength/flexibility/team/other), and aliases used for deduplication. The `Sporting` metric uses an entry's `tags` column to store the sport type. `src/lib/ranking.ts` and `src/lib/leveling.ts` handle leaderboard scoring and the levels on the person pages.

### i18n

Two locales: `nl` (default) and `en`, kept in a cookie so the server renders the right language. Use `L('nl', 'en')` from `src/lib/stores/locale.svelte.ts` for text in a component and `getT()` for shared keys in `src/lib/i18n.ts`.

### Design

- `src/app.css` holds the colours and the shared classes (`.btn`, `.card`, `.chip`, `.field`, `.score`). Colour scales flip in dark mode by themselves, so do not write `dark:` variants.
- Green is sport and actions, berry is cake, gold is only for winners, records and the past-season marker, danger is for deleting and falling behind.
- Every page starts with `PageHeader` (title, actions, season menu). Scores are drawn as tally marks with `Tally`. Icons come from `@lucide/svelte`.
- Weeks start on Monday and "today" is Dutch time (`TZ` in the Dockerfile). Use `localDateString()` and `getWeekKey()`, never `toISOString()` for a date.
- The country map draws its own outlines from `src/routes/countries/world.json` (world-countries, ODbL: keep the credit).

## Deployment

Production runs via Docker + Dokploy. The `docker-compose.yml` connects to the external `dokploy-network` and mounts a named volume `resolution-recap-data` at `/app/data`. The `Dockerfile` is a multi-stage build; the final image is Node 22 Alpine.

Daily backups run via `.github/workflows/backup.yml` (midnight UTC): hits `/api/export` (JSON) and `/api/backup/db` (gzipped SQLite), commits to `backups/`. The database copy is cleaned first: no PINs, invite link, VAPID keys or push addresses, so after restoring one people need new PINs. `scripts/verify-backup.py` and `check-backup.py` validate integrity.

## SvelteKit 3 Notes

- All settings are in `vite.config.ts`. Import our own code with its extension: `#lib/api.ts` (not `$lib`).
- Make every link and address with `resolve('admin/people')` from `$app/paths`, without a slash in front; the type check then finds links to pages that do not exist.
- Call `refreshAll()` after a change, not `invalidateAll()`. Environment variables for secrets are declared in `src/env.ts`.
- `fewerFiles` in `vite.config.ts` puts small files together. Never let it touch code that uses SvelteKit: pages then look fine but nothing works. Only the smoke test sees that.

## Svelte 5 Notes

This project uses Svelte 5 runes (`$state`, `$derived`, `$effect`) throughout. The one suppressed warning (`state_referenced_locally`) in `vite.config.ts` is intentional for specific component patterns — don't remove it.
