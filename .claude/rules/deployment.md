---
paths:
  - "Dockerfile"
  - "docker-compose*.yml"
  - ".github/workflows/**"
  - "scripts/*{backup,restore}*"
  - "src/lib/server/backup-auth.ts"
  - "src/lib/server/db/backup.ts"
  - "src/lib/server/photoBackup*.ts"
  - "src/routes/api/{backup,export,import}/**"
  - ".env.example"
  - "src/env.ts"
---

# Deployment and backups

Production runs via Docker + Dokploy. The `docker-compose.yml` connects to the external `dokploy-network` and mounts a named volume `resolution-recap-data` at `/app/data`. The `Dockerfile` is a multi-stage build; the final image is Node 22 Alpine.

Daily backups run via `.github/workflows/backup.yml` (midnight UTC): hits `/api/export` (JSON) and `/api/backup/db` (gzipped SQLite), commits to `backups/`. The database copy is cleaned first: no PINs, invite link, VAPID keys or push addresses, so after restoring one people need new PINs. `scripts/verify-backup.py` and `check-backup.py` validate integrity.

## Environment variables

`.env.example` has an example of each. Without a good `AUTH_SECRET` nobody can log in to production.

| Variable | Purpose |
|---|---|
| `DB_PATH` | The SQLite file; the photos go in a folder next to it |
| `ADMIN_PIN` | Reserve PIN, only used to fill an empty database (`TRACKER_PIN` is the older name of a second one) |
| `AUTH_SECRET` | Min 32-char secret for HMAC cookie signing |
| `BACKUP_TOKEN` | Bearer token for `/api/backup/*` endpoints |
| `ORIGIN` | Full address of the app (required behind the proxy) |
| `ADDRESS_HEADER` | Set in `docker-compose.yml`; without it all visitors share one address and one limit for wrong PINs |
| `PHOTO_BACKUP_URL`, `_KEY_ID`, `_SECRET` | Optional: private S3 bucket for a copy of the photos (see README) |
