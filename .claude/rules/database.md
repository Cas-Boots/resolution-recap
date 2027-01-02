---
paths:
  - "src/lib/server/db/**"
  - "scripts/seed-sqlite.*"
---

# Database

Queries live in `src/lib/server/db/`, one module per subject (`entries.ts`, `feed.ts`, `pins.ts`, …); put a new one in the module of its subject. Only photo sets have theirs in `src/lib/server/photoSets.ts`. Import from `#lib/server/db/index.ts`, which passes everything on; within the folder import from the module itself. There is no ORM: typed functions around prepared statements of `better-sqlite3`.

- `db` opens the database on first use, so never query while a module loads: the build loads them too, without a database.
- To change the database, add a migration at the end of `MIGRATIONS` in `migrations.ts`; never change one that was released. Each runs once and completely or not at all (`PRAGMA user_version`), and a copy of the database from before is kept next to it. Only add, so the previous version still works after a rollback.
- A new table goes in `BACKUP_TABLES` or `NOT_IN_BACKUP` (`backup.ts`), or a test fails. New columns are in the backup by themselves.
- `seed.ts` fills an empty database.
