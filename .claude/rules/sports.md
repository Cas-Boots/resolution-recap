---
paths:
  - "src/lib/{sports,sportIcons,sportText}*.ts"
  - "src/lib/sport-icons/**"
  - "src/lib/server/db/customSports*.ts"
  - "src/routes/admin/sports/**"
  - "src/routes/api/sports/**"
  - "src/lib/components/{ActivityIcon,NewSport,SportPicker}.svelte"
  - "scripts/icons/**"
---

# Sports and their pictures

`src/lib/sports.ts` defines the canonical sport type list, their groups, and aliases, so one sport does not get two names. The `Sporting` metric uses an entry's `tags` column to store the sport type. `src/lib/ranking.ts` and `src/lib/leveling.ts` handle leaderboard scoring and the levels on the person pages.

## Sports people add

`SPORTS` in `src/lib/sports.ts` is the fixed list. A sport somebody types in goes to `custom_sports` and works right away: its `value` is the entry's tag. A manager sorts it out on `/admin/sports`: approve it (then everybody can choose it) or merge it into another sport (its entries are changed). `findSport()` knows both kinds, `groupedSports()` only lists approved ones. Custom sports have no translation, so always write `t.sports[s.translationKey] ?? s.englishLabel`.

## Pictures

Show a sport or metric with `<ActivityIcon sport={tag} metric={metric} />`, never with its emoji. Every sport has its own 3D picture in `src/lib/sport-icons/<value>.webp` (384 px, transparent, as they are photo stickers too); a new one in `SPORTS` needs one too, and a test checks it. The emoji are still there for plain text: notifications, shared messages and the text labels on photos. Lists in a `<select>` show only the name. For added sports and metrics the chosen emoji decides the picture (`BY_EMOJI` in `src/lib/sportIcons.ts`), and an emoji without one is shown itself.

The pictures and the app icon are modelled in code (`scripts/icons/`). The `sport-icon` skill says how to make one, and how to add a sport.
