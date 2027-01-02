# CLAUDE.md

Resolution Recap is a mobile-first SvelteKit 3 and Svelte 5 app in which a friend group tracks what they do in a year (sports, cakes eaten) for their New Year's quiz. SQLite, a PIN per person, in production with real people and a year of their photos. They use it on their phones, in Dutch.

## Commands

A fresh container has no `node_modules`: run `npm ci` first.

```bash
npm run check                          # Types, also finds links to pages that do not exist
npx vitest run src/lib/dates.test.ts   # One test file
npm run lint
npm run verify > /tmp/verify.log 2>&1; echo $?; tail -40 /tmp/verify.log
```

`npm run verify` is everything CI does, in the same order: lint, check, tests, build, and `npm run smoke`, which opens every page of the build in Chrome. It takes about a minute and prints hundreds of lines, so keep them out of the conversation. It stops at the first failure, which is then at the end of the log. Run it before you push. For something you can see, also look at it with the `screenshot` skill.

`npm run dev` needs a `.env` (see `.env.example`); `npm run docker:local:setup` starts the app with test data. README.md has the rest.

## What goes wrong unnoticed

No type check and only some of the tests catch these:

- **Totals**: every total, streak or ranking reads from the view `counted_entries`, never from `entries`, which also has deleted and voted-out entries.
- **Access**: a page calls `requireLogin()` or `requireManager()`, an endpoint says `allow`. Whoever is not a manager only gets their own data, except in the feed, the standings, the achievements, the album and finished seasons.
- **The surprise**: `/boardgames` is for the person who makes the next quiz. Nobody else may find out about it, managers included, so it is not mentioned in the app, in notifications or in the release text either.
- **Seasons**: an entry's date decides its season, not the active season. Pages show `getViewedSeason(locals)`, but `/log` and `/feed` are always about now.
- **Database**: a change is a new migration at the end of `MIGRATIONS` that only adds. A released one never changes, because it has already run on the real database.
- **Photos**: delete a photo file only with `removePhoto()`, or the backup brings it back.
- **Dates**: "today" is Dutch time and weeks start on Monday. Use `localDateString()` and `getWeekKey()`, never `toISOString()`, for a date.

## Conventions

- Import our own code with its extension, `#lib/api.ts`, not `$lib`. Server code outside `db/` imports queries from `#lib/server/db/index.ts`.
- Write links with `resolve('admin/people')` from `$app/paths`, without a slash in front. After a change call `refreshAll()`.
- Text on screen is always in Dutch and English: `L('nl', 'en')`, or `getT()` for shared keys. Use plain words, as for a friend.
- Code, comments and commit messages are in English. A commit message says in one sentence what is different for the people who use the app, without a prefix such as `feat:`.

## Where the rest is

Each part of the app has its own file in `.claude/rules/`, with its decisions and the reasons for them. It loads by itself when you open a file of that part. Read it yourself when you plan or answer a question before opening any code.

| File | About |
|---|---|
| `login.md` | Who is logged in, managers, PINs, the invite link |
| `database.md`, `endpoints.md` | Queries and migrations; API routes |
| `pages.md` | Design, languages, menu, speed, SvelteKit and Svelte |
| `logging.md` | The log screen, which has to stay this short |
| `sports.md` | The list of sports, sports people add, pictures |
| `photos.md` | Storage, editing, the album, photo sets, profile photos |
| `feed.md` | Feed, votes, replies, notifications, reminders |
| `standings.md` | Standings, achievements, forecast, year film |
| `seasons.md` | Past and coming seasons, goals |
| `board-games.md` | Board games for the quiz maker |
| `phone.md` | Home screen, offline queue, new versions |
| `deployment.md` | Docker, Dokploy, backups, environment variables |

## Smaller models

Searching and reviewing do not need the largest model.

- **`Explore`** runs on Haiku. A question about the whole app ("where does it matter that...", "what uses...") goes there first, before you search yourself: it costs a few cents, where reading all those files yourself costs over a dollar. Then read only the lines your answer or change depends on.
- **`reviewer`** runs on Sonnet and has not seen how the code came about. Use it before opening a pull request that touches one of the points under "What goes wrong unnoticed".
- **A general-purpose agent with `model: sonnet`** is for a large mechanical change that you can describe completely, such as the same edit in twenty files.

Do the design, and anything of a few steps, yourself.

## Keep these instructions true

Sessions run in containers that are thrown away, so the next one only knows what is in this repository. When the user corrects you, when an instruction turns out to be wrong, or when something cost you time that it would cost the next session too, use the `learn` skill before you finish. `src/instructions.test.ts` fails when these files name something that no longer exists.
