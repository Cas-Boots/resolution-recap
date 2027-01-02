---
paths:
  - "src/lib/{standings,achievements,achievementText,forecast,profiles,yearStory,ranking,leveling}*.ts"
  - "src/lib/server/{standings,achievements,yearForecast,film}*.ts"
  - "src/lib/server/db/{stats,streaks}.ts"
  - "src/routes/{stand,achievements,film,reveal}/**"
  - "src/lib/components/{Achievement*,YearForecast}.svelte"
---

# Standings, achievements, forecast and film

`/stand` is the open competition for participants; `src/lib/standings.ts` ranks, `src/lib/server/standings.ts` collects. The board on top is progress on your own goal, and "this week" starts at zero every Monday, so that not only the fittest can win. The text about yourself says what you can do next, never only how far behind you are. Keep that tone.

## Achievements

`/achievements` (linked from `/stand` and `/log`) shows what you earned this season, how far you are and who has what. The list and all rules are in `src/lib/achievements.ts`, the texts too; `src/lib/server/achievements.ts` collects the logs. Nothing is stored: everything is worked out from `counted_entries`, so undoing an entry or voting it out takes its achievements back, and changing a rule also changes earlier seasons. The table `achievements` is from before that and no longer used. An achievement belongs to the entry that did it: it shows after logging and above that photo in the feed. Try a new rule on the logs of a whole year first, so that it is neither given away nor out of reach, and do not reward working out every day for weeks.

## Forecast

`src/lib/forecast.ts` is the only forecast: use it for every expected total. It is a small statistical model (gamma-Poisson) that starts from somebody's pace of last season (`getUsualPace()`, the group's average for new people) and learns from every day of this year. Tested on 2026, starting from the totals of 2025, it was 7.9 workouts off on average, against 9.7 for simply extending the pace. Recent form, day of the week and time of year made it worse, so test again on a whole season before adding them. Learning from how the whole group does compared with last year made it worse too. It works from 1 January, as it starts from last year; only comparisons of the pace wait until `PACE_FROM`. `getYearForecast()` makes the chart on `/stand` (`YearForecast.svelte`): you only see your own, and managers see everybody's on the person pages. About yourself, below 20% no chance is mentioned but only what it takes, and a change is only told when it went up. The goal form on `/log` uses it to help choose a goal.

## Year film

`/film` is the data visualisation for New Year's Eve, on the big screen: `Film.svelte` shows the scenes, `src/lib/yearStory.ts` does the sums. Managers can play it all year; the others get it from 1 January after the season (`filmSeason()`). Scenes without data are left out. `src/lib/profiles.ts` gives everybody a title for what sets them apart from the rest (never the same one twice), which the group guesses before the names appear, and finds the two who are most alike. `/reveal` is the older quiz with prizes, for seasons in which the results were secret.
