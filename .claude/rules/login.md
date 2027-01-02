---
paths:
  - "src/hooks.server.ts"
  - "src/lib/server/{auth,sessions,backup-auth}*.ts"
  - "src/lib/server/db/{pins,pinHash,settings,people}.ts"
  - "src/lib/login.ts"
  - "src/routes/+layout*"
  - "src/routes/{join,admin/people}/**"
  - "src/routes/api/{auth,pin,invite,join,people,reserve-pin}/**"
  - "src/lib/components/PinOverlay.svelte"
---

# Logging in

There is one kind of login: you are yourself. Managing the group is something a person may do as well (`people.is_manager`), not another login. The reserve PIN is nobody in the group and may manage everything; it is for an empty database and for when no manager can log in.

- `locals.personId` is who it is (undefined with the reserve PIN), `locals.isManager` whether they may manage the group. Pages check with `requireLogin(locals)` or `requireManager(locals)` from `auth.ts`, endpoints with `allow`.
- `mayOpen()` in `sessions.ts` is a second lock in `hooks.server.ts`: who is not a manager only gets to `/` and `PERSON_PATHS`, and the board game keeper also to `KEEPER_PATHS`. It only limits who is logged in: without a login it lets everything through, and the check of the page or endpoint itself has to stop them. A new page for everybody has to be added to `PERSON_PATHS`. Anything they can reach must only return their own data, except the feed, the standings, the achievements, the album, and finished seasons (`/history`, `/film`).
- PINs are made by a manager on `/admin/people` and stored hashed in `settings` as `person_pin:<id>` (`db/pins.ts`). They are unique, because the PIN alone decides who logs in. Removing the PIN or deactivating somebody also takes managing away.
- The invite link `/join/<token>` (`invite_token`) lets anyone who has it claim an active person without a PIN, never a manager; that logs them in and shows their PIN once. It is the only page shown without a login. People can choose another 6-digit PIN on `/log` (`POST /api/pin`).
- `POST /api/auth` checks a PIN and sets an httpOnly cookie, signed with HMAC-SHA256 (1 year, renewed on every visit). It also holds a fingerprint of the PIN, so a new PIN logs out every device. The name of the cookie and its `tracker`/`admin` texts are from when those were separate logins; they stay, so nobody is logged out.
- A device can hold several logins from that time. They count together: the person from one, managing from another.
- In-memory rate limiter: 5 failed attempts per IP per 15 minutes. Behind the proxy this needs `ADDRESS_HEADER`, otherwise all visitors share one address.
