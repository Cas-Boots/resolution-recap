---
paths:
  - "src/routes/feed/**"
  - "src/routes/api/{feed,push}/**"
  - "src/lib/{feed,posts,push}.ts"
  - "src/lib/server/{posts,push,reminders}*.ts"
  - "src/lib/server/db/{feed,pushSubscriptions}.ts"
  - "src/lib/components/{PhotoTalk,PostTalk,NotifyCard,StoryViewer}.svelte"
---

# Feed and notifications

- Every entry logged with a photo is posted to `/feed`, where the whole group sees it for `FEED_DAYS` days and can react; after that it is in the album. From 2027 on it is an open competition, so the standings are no secret. `getFeedEntry()` decides what the group may see (also for `/api/entries/<id>/photo`).
- `PhotoTalk.svelte` shows reactions and replies, also for the photos of a set; the emoji to choose from are in `src/lib/feed.ts`, a few at hand and the rest behind a button. People can react to their own photos too. `PostTalk.svelte` adds the votes and who saw it. A notification about a photo that left the feed opens it in the album (`/album?season=&entry=` or `&set=&photo=`).
- Under a photo people can reply (`feed_replies`); who looked at it (`feed_views`) is only shown to who posted it. `/log?camera` opens the camera right away; the sport is then chosen under the photo.
- `src/lib/server/push.ts` sends Web Push to everybody else, 30 seconds after posting so an undone entry stays quiet, to the poster when somebody reacts, and to everybody in the conversation on a reply. The VAPID keys are made once and kept in `settings`. Every notification has a `url` and is silent between 22:00 and 8:00.
- Notifications only reach who switched them on, on their own phone: no browser lets us do that for them. `NotifyCard` asks on `/log` (also before there is a goal) and `/feed`, and `/admin/people` shows managers who does not get them.
- `src/lib/server/reminders.ts` checks every five minutes whether somebody needs a reminder: no goal yet, the standings on Sunday evening, or a week without an entry (once per silence). At most one a day per person, kept in `reminders_sent`. People choose per phone (`push_subscriptions.photos` and `.reminders`).
- iPhones only allow notifications for an app on the home screen. The service worker is not registered on localhost, so test notifications on https.
