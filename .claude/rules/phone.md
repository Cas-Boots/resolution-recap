---
paths:
  - "src/service-worker/**"
  - "src/app.html"
  - "src/lib/{install,update}*.ts"
  - "src/lib/stores/offlineQueue.svelte.ts"
  - "src/lib/components/{Install*,UpdateBar}.svelte"
  - "static/manifest.json"
---

# On the phone: home screen, offline and new versions

## Home screen

`src/lib/install.svelte.ts` knows how Recap gets on the home screen of this phone: one tap when Chrome offers it (`app.html` catches `beforeinstallprompt`, which can come before the page has started), otherwise the steps for an iPhone, another Android browser or the browser inside another app. `InstallSteps` shows that. `InstallCard inviting` is the invitation on `/log` and after joining; after "Niet nu" it is folded up at the bottom of `/log`. Nothing shows on a computer or when the app is already there. An iPhone may ask for the PIN again in the app, so `PinOverlay` explains that.

## Offline queue

`src/lib/stores/offlineQueue.svelte.ts` keeps entries made while offline in IndexedDB and sends them when there is a connection again. An entry that the server refuses five times is dropped. Without a connection, with a server error, or when somebody else is logged in, it waits for as long as it takes. Each entry has a `clientId` from the phone; the server stores it once, also when it arrives twice.

## New versions

A new version never reloads the page by itself, because somebody may be taking a photo. `UpdateBar` shows a button when the server has a newer one (checked on opening the app and every five minutes); `src/lib/update.ts` lets the new service worker take over and reloads. Opening the app always gets the newest page from the network.
