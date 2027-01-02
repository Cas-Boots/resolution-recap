---
name: screenshot
description: Shows what a page of the app looks like on a phone, with a group and photos in it, by running the build and taking screenshots. Use it after changing anything people can see, when asked how a page looks or to run the app, and for before and after pictures. Also gives a running app to try something in.
---

# Look at the app

```bash
npm run build
node .claude/skills/screenshot/scripts/screenshot.mjs stand log person/2
```

It prints the path of each picture. Open them and look: does it fit, is anything cut off, is it clear what to do next? It also fails on a page that does not load or has an error in the browser. Build again after every change, as it shows the build.

- `--dark`, `--en`, `--wide` (a computer), `--full` (the whole page), `--out <folder>`. Without `--out` the pictures go to the temporary folder; do not commit them.
- The group is the one of an empty database, with entries of the last 45 days as far as they fall in this season, goals and coloured squares as photos. Early in January there is little to see.
- You are person 1, who is also a manager. Add a login or an entry to the script when a page needs something else to be seen.

To click through something, such as logging an entry, write a short script of your own with `startApp()` and `openChrome()` from `scripts/app.mjs`, the way `screenshot.mjs` does.

Look at both languages when text changed, and at dark when colours did. Show the user the pictures when the change is something to see.
