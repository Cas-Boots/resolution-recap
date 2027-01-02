---
paths:
  - "src/**/*.svelte"
  - "src/app.css"
  - "src/lib/{i18n,menuLinks,dates}.ts"
  - "vite.config.ts"
---

# Pages and components

## Design

- `src/app.css` holds the colours and the shared classes (`.btn`, `.card`, `.chip`, `.field`, `.score`). Colour scales flip in dark mode by themselves, so do not write `dark:` variants.
- Green is sport and actions, berry is cake, gold is for winners, records and the past-season marker, and for what is active or has the focus, danger is for deleting and falling behind.
- Every page starts with `PageHeader` (title, actions, season menu). Scores are drawn as tally marks with `Tally`. Icons come from `@lucide/svelte`.
- The country map draws its own outlines from `src/routes/countries/world.json` (world-countries, ODbL: keep the credit).

## Languages

Two locales: `nl` (default) and `en`, kept in a cookie so the server renders the right language. Use `L('nl', 'en')` from `src/lib/stores/locale.svelte.ts` for text in a component and `getT()` for shared keys in `src/lib/i18n.ts`.

## Menu

`src/lib/menuLinks.ts` holds all links. `Navigation.svelte` shows one bar for everybody, and below it a second row with the pages for managing the group when one of those is open. A new page for managing goes under `/admin` and in `manageLinks()`.

## Speed

It has to feel quick on an average phone: a Lighthouse score (mobile) of 95 or more on every page with a year of photos in it.

- `compress.ts` compresses pages and JSON in `hooks.server.ts`; neither the adapter nor the proxy does that.
- Format dates with `formatDay()` from `src/lib/dates.ts`, never `toLocaleDateString()` in a list: that makes a new formatter on every call.
- Something that only shows up after loading (such as `NotifyCard`) goes below what people are looking at.
- The service worker keeps files with a hash in their name without checking them again. Large files that few pages need are in `ON_DEMAND`, so they are not downloaded with every new version.

## SvelteKit 3

- All settings are in `vite.config.ts`.
- `AUTH_SECRET` and `BACKUP_TOKEN` are declared in `src/env.ts`; the rest is read from `process.env`.
- `fewerFiles` in `vite.config.ts` puts small files together. Never let it touch code that uses SvelteKit: pages then look fine but nothing works. Only the smoke test sees that.

## Svelte 5

Components use runes (`$state`, `$derived`, `$effect`). `vite.config.ts` leaves out the warning `state_referenced_locally` on purpose: pages use what the server sent as the first value of their own `$state`, such as an open tab, and with `$derived` that would start again after every refresh.
