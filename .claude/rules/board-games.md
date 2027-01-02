---
paths:
  - "src/routes/boardgames/**"
  - "src/routes/api/boardgames/**"
  - "src/lib/{boardGames,whatsapp}*.ts"
  - "src/lib/server/db/boardGame*.ts"
---

# Board games

`/boardgames` is for the person who makes the next quiz (Rik): a participant whose id is in the setting `board_game_keeper`, set once at startup. `isBoardGameKeeper(locals)` guards the page and `/api/boardgames`; nobody else may see it, managers included, because it is a surprise. It is separate from metrics and entries. The tables are in the backup, and so in the export that managers can download; do not show them anywhere else.

A game must not end up in the list twice. `gameKey()` in `src/lib/boardGames.ts` makes one key for all spellings of a name, `board_game_names` holds every name of a game by that key (also names of merged games), and the catalogue there knows common games with their Dutch and English names. Always look a game up with `resolveBoardGame()`. Changing `gameKey()` means recalculating the stored keys. Lookalikes are shown for judgement (`similarGames()`, answers in `board_game_distinct`), never merged automatically.

`PlayForm.svelte` has two screens, like `/log`: which game (tiles from `favouriteGames()`, or type), then who and when. Nothing else is in view then (`filling`), and the bar at the bottom holds the next step. A usual round takes one tap for the game, one per person and one to save; keep it that short. Say "ronde", not "potje". The phone's back button goes back one screen (`boardGameStep` in `page.state`). Rounds saved offline wait in `waiting.svelte.ts`.

`src/lib/whatsapp.ts` reads pasted messages or an exported chat in the browser and fills in the form, message by message; nothing is saved without a check. Only a hash of a message goes to the server (`board_game_messages`), so the same chat can be read again later; the same table makes adding safe to retry. Deleting is soft (`deleted_at`) because it can be undone.
