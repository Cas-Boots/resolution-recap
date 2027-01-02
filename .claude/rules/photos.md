---
paths:
  - "src/lib/photo*.ts"
  - "src/lib/server/{photo,sendPhoto}*.ts"
  - "src/lib/server/db/photoFiles.ts"
  - "src/routes/album/**"
  - "src/routes/api/{album,avatar,entries}/**"
  - "src/lib/components/{Photo*,EntrySheet,Avatar*,Camera}.svelte"
---

# Photos

## Storage

`src/lib/server/photos.ts` stores photos as files in `photos/` next to the database; `entries.photo` holds the file name of the first photo, `entry_photos` the others (at most `MAX_PHOTOS` together; use `getEntryPhotos()`). `/api/entries/<id>/photo` adds (POST), shows and removes one photo; `?v=` is the start of its file name. The daily backup does **not** include these files. `src/lib/server/photoBackup.ts` copies them every hour to a private bucket (when `PHOTO_BACKUP_*` is set) and brings back what is missing here. It only deletes there what `removePhoto()` deleted here: never delete a photo file in another way. Everybody can also download them as a zip on `/album`. The browser compresses to below 300 KB, and `BODY_SIZE_LIMIT` in the Dockerfile leaves room for five of them in one request.

## Changing an entry

`EntrySheet.svelte` is the one place to change something you logged: add, replace and delete photos, or delete the entry. It opens from `/log`, your own posts in the feed, and the album. Every entry keeps at least one photo, so the only one can be replaced but not deleted. Deleting an entry asks nothing but can be undone right there; people can bring back what they deleted themselves, not what a manager took away (`deletedByPerson()`). In `PhotoEditor` a sticker that was just added or tapped has a button to take it off.

## Camera and editor

`Camera.svelte` is our own full-screen camera; `PhotoButtons` opens it and falls back to the phone's camera app. `PhotoEditor.svelte` puts filters, text, stickers and drawings on it; `photoEdit.ts` draws them into the JPEG when it is posted (pixel by pixel, because Safari has no `ctx.filter`). Keep the sizes there shared between screen and canvas. `entries.caption` is the same text again, for the notification and alt text; `entries.notes` is only for managers.

## Album and sets

`/album` shows all photos of the year to the whole group, with reactions and replies. Only managers also see those with `entries.shared = 0`, from before people knew that the group would see them.

Photos of a moment that is not an entry, such as New Year's Eve, are a set: a title, a date, a text and up to `MAX_SET_PHOTOS` photos (`photo_sets`, `set_photos`, `src/lib/server/photoSets.ts`). Anybody can start one on `/album` and add photos to somebody else's. They never count for anything. The phone sends the photos one by one, each with a `clientId`, so a failed one can be tried again. The date is only for show: a set belongs to the season that was open in the album when it was made. People react and reply to each photo of a set (`set_reactions`, `set_replies`, by the id in `set_photos`), which goes away with the photo.

## Profile photos

Profile photos (`people.photo`, `/api/avatar/<id>`) are stored the same way. Show a person with `<Avatar name emoji />`: it finds the photo through `avatars` in the layout data and falls back to the emoji.

## Sizes

`&small` gives a 360 px square for lists and `&medium` an 800 px wide one for the feed (`readThumb()`, made on first use in `photos/thumbs/`). Give a photo in the feed its size from `photoShape()`, so nothing jumps when it arrives. With `?v=` the browser keeps a photo for a month, as a file never changes: always put it in the URL.
