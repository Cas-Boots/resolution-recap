---
name: sport-icon
description: Adds a sport to the fixed list, or makes or changes one of the 3D pictures of sports, metrics and the app icon. Use it when a sport is missing, when a sport people added should become a permanent one, and for anything about how these pictures look.
---

# A sport and its picture

## Adding a sport

1. `SPORTS` in `src/lib/sports.ts`: the `value` is what entries store, so it never changes later. Add other spellings as aliases.
2. `src/lib/i18n.ts`: the key in the type, and the Dutch and English name.
3. `src/lib/sportText.ts`: the words on a photo that mean this sport, and no other.
4. The picture, `src/lib/sport-icons/<value>.webp`, see below. `sportIcons.test.ts` fails without it.
5. If people already added it themselves, their entries have another tag. A manager merges those on `/admin/sports`.

## Making a picture

The pictures are modelled in code, so that they stay one family. `scripts/icons/models.py` has the objects, `people.py` the figures (`person()` takes the joints), `kit.py` the shapes, the light and the camera. The name of the function is the value of the sport, with `_` for `-`.

Needs Python 3.13 with `pip install bpy pillow`.

```bash
OUT=/tmp/icons SIZE=256 SAMPLES=16 python scripts/icons/render.py padel   # A quick look
python scripts/icons/render.py padel                                      # The real one
```

Start from the function of a sport that looks like it. Draw the sport being done when the gear alone does not say which one it is. Then look at it at 44 px, on white and on dark, because that is how people see it, and next to a few others.

`app` is the app icon: the tally mark on a die, with a pawn. What matters must stay inside the circle that Android cuts out of `icon-maskable.png`.
