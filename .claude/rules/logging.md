---
paths:
  - "src/routes/log/**"
  - "src/routes/api/entries/**"
  - "src/lib/server/logEntry*.ts"
  - "src/lib/{sportText,favouriteSports}*.ts"
  - "src/lib/components/{PhotoButtons,SportPicker,Camera}.svelte"
---

# Log screen

`/log` (`LogForm.svelte`) is what people use most, on a phone: a photo, one tap on the sport, and "log". Keep it that short.

- The photo comes first, at the top; who taps a sport tile first can still do that. After picking a photo it is shown large; the entry can be logged from there, and more photos can be added.
- The bar at the bottom always holds the next step and stays in view.
- Tiles come from `getSportTiles()`, also for the pickers of managers: only what this person did this and last year, recent logs weighing more, and sports of the group only for who has hardly logged. Test on real logs before changing `favouriteSports()`.
- The day follows the EXIF date of the photo, unless it was chosen by hand.
- A draft survives the phone closing the page while the camera is open.
- Text on the photo that names one sport (`sportInText()`, a word list) chooses it, and so does the first sport sticker (`Item.sticker`, the same pictures as the icons, also for cake), unless one was tapped.
- Use `PhotoButtons` for picking photos: it has separate camera and gallery buttons, because newer Android versions may offer no camera for `accept="image/*"`.
