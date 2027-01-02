---
paths:
  - "src/lib/seasonRules.ts"
  - "src/lib/server/{viewSeason,seasons.test}.ts"
  - "src/lib/server/db/{seasons,history,goals}.ts"
  - "src/routes/{history,admin/seasons}/**"
  - "src/routes/api/{seasons,view-season,goals}/**"
  - "src/lib/components/SeasonSwitcher.svelte"
---

# Seasons

- `getActiveSeason()` is the season new participant entries go to; `getViewedSeason(locals)` is what the other pages show (chosen with the season switcher, kept in a `view_season` cookie). Everybody can look back at finished seasons; only managers see one that is still being prepared (`maySeeSeason()`). New pages should use `getViewedSeason(locals)`, but `/log` and `/feed` are always about now.
- 2025 and 2024 are from before the app: only their final results are known (`HISTORICAL_SEASONS`), so they are on `/history` and not in the switcher. `/stand` links to it. The forecast there is only for managers.
- An entry's date decides its season, not the active season.
- `src/lib/seasonRules.ts` holds the rules from 2027 on: a photo for every entry, and sporting goals that are final after 7 January. Goals are whole numbers from 1 to 999: use `parseGoal()` for typed input.
- Finished seasons show up in the history automatically via `getHistoricalSeasons()`.
