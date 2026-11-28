# Stillwater

A tiny pixel horror game. Stillwater is a fog-bound lakeside town of 8 neighbours. Each night something walks up out of the lake and takes one of them, and by morning it's wearing them. You have 5 nights to find every copy before the town is hollow.

Plain ES modules and a 160x100 canvas. No build step and no dependencies.

## Play

Any static server works:

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

Opening `index.html` straight from disk won't work, because browsers block ES modules on `file://`. Sound starts on your first key press, and headphones help.

## How a night goes

1. **Dusk.** Walk the street and greet each neighbour. The first time you greet someone, your notebook records their coat colour, height, where they stand, which window they light and whether they pace.
2. **Night.** You're locked inside, watching through your window. Hold Up to wipe the fogged glass and see what comes out of the lake, but if it catches you watching, it will come and knock. Don't open the door, or you'll lose your notes for the morning.
3. **Morning.** One neighbour (or more, if you missed one) is a copy. Compare everyone to your notebook and ring the bell on the ones that are wrong. You get one ring per copy. A wrong ring takes away a real neighbour, and every copy you miss takes another neighbour the next night.

## Controls

| Key | Does |
| --- | --- |
| Arrows / WASD | Walk |
| E | Greet, go inside, open the door |
| B | Ring the bell on someone (morning) |
| N | Notebook (Left/Right to flip pages) |
| Up (night) | Wipe the glass |
| Space (night) | Hold to wait faster |
| M | Sound on/off |

## Tells

A copy always gets something wrong. Early on it's obvious (too tall, dripping, standing in the wrong place). Later it's subtle: the wrong window lit, gliding without stepping, a coat a shade off, only moving when you aren't looking, repeating your words back, always turning to face you.

## Endings

There are three: **Clear morning**, **Hollow town**, and a secret one.

## Code

| File | What's in it |
| --- | --- |
| `src/main.js` | Canvas, input and the loop |
| `src/game.js` | Phases (title, dusk, night, morning, endings) and drawing |
| `src/people.js` | Tiny people (5 wide, ~15 tall, no eyes) and neighbour behaviour |
| `src/copies.js` | Which tells a copy gets on each night |
| `src/world.js` | Street, houses, lamps, lake and fog |
| `src/notebook.js` | The notebook pages |
| `src/audio.js` | Generated Web Audio sound (drone, drips, knocks, bell) |
| `src/font.js` | A 3x5 pixel font |
| `src/rng.js` | Seeded random numbers |

For testing, `?seed=123` replays the same town and `?speed=3` runs time faster. In the console, `stillwaterDebug.ending('clear')` jumps to an ending, and `stillwaterDebug.setNight(5); stillwaterDebug.night()` jumps to night 5.
