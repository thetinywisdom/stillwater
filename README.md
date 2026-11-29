# Stillwater

A tiny pixel horror game. Stillwater is a fog-bound lakeside town of 8 neighbours. Each night something walks up out of the lake and takes one of them, and by morning it's wearing them. You have 5 nights to find every copy before the town is hollow.

The houses, lamps and people are Brian's [tiny-characters](https://github.com/thetinywisdom/tiny-characters), copied into `lib/tiny-characters/` (from commit f3b33cc). Plain ES modules on a 192x120 canvas, with no build step.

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
3. **Morning.** One neighbour (or more, if you missed one) is a copy. Compare everyone to your notebook and ring the bell on the ones that are wrong. You get one ring per copy. Every copy you miss takes another neighbour the next night.
   - Neighbours blame each other. Real people point out something true about a copy, or vouch for someone real. One scared real neighbour guesses at random ("I just know it"). Copies lie about something you can check, or cover for each other. Arguments break out in the street, and you hear them when you're close. Everything you hear goes in the notebook: on that neighbour's page, and on the "Who said what" page (T).
   - If you wait too long, the town rings the bell itself, for whoever got blamed most.
   - A wrong ring: tentacles come up out of the lake and drag that real neighbour under, screaming for help. They are gone for good, and whoever lived nearest won't talk to you that day.
   - When the bell is quiet, people react, and one real neighbour has heard where it goes tonight (copies tell you the wrong house). Then you choose: keep exploring, or go home (Enter, any time) and wait for dusk.
4. **The lake.** The real person behind a copy is held under the lake, alive. Catch the copy and they walk back out at the next dusk and tell you what they saw down there. Anyone still under after the fifth night stays there.

The first morning is guided: it walks you through opening the notebook, gives you a hint about the copy's most obvious tell, and shows you how to ring. It only appears until you finish it once (Esc skips it). To see it again, clear `stillwater-guided` from the browser's local storage.

## Controls

| Key | Does |
| --- | --- |
| Arrows / WASD | Walk (left, right, and up and down across the street) |
| E | Greet, go inside, open the door |
| B | Ring the bell on someone (morning) |
| N | Notebook, open on the page of whoever you're standing next to (or the nearest house). Left/Right go to the next house round the lake, T shows who said what. |
| M | The folded map of the lake. Arrows pick a house, Enter or a click opens its page. M again closes it. |
| Up (night) | Wipe the glass |
| Space (night) | Hold to wait faster |
| M | Map (the folded map in your notebook) |
| V | Sound on/off (or the Sound button) |

## Tells

A copy always gets something wrong. Early on it's obvious (too tall, dripping, standing in the wrong place). Later it's subtle: the wrong window lit, gliding without stepping, a coat a shade off, only moving when you aren't looking, repeating your words back, always turning to face you.

## Endings

There are three: **Clear morning**, **Hollow town**, and a secret one.

## Code

| File | What's in it |
| --- | --- |
| `src/main.js` | Canvas, input and the loop |
| `src/game.js` | Phases (title, dusk, night, morning, endings) and drawing |
| `src/people.js` | The neighbours (tiny-characters people) and how they move |
| `src/copies.js` | Which tells a copy gets on each night |
| `src/world.js` | The street of tiny-characters houses (windows found and lit per neighbour), old lamps, lake and fog. The street loops round the lake: walk right past the last house and you're home again |
| `lib/tiny-characters/` | Brian's tiny-characters library, unchanged. To update it, copy its `src/` over this folder |
| `src/notebook.js` | The notebook, drawn at twice the game's resolution: a folded map of the lake with polaroids of each house and neighbour, and a page per neighbour (photo, notes, a log of what was said, COPY / TAKEN / BACK stamps, the soaked state) |
| `src/talk.js` | What the neighbours say: accusations, arguments, rumours, reactions, daily lines, lake clues |
| `src/audio.js` | Generated Web Audio sound (drone, drips, knocks, bell, and voice blips as speech types out: a triangle blip on every second letter or digit, at the speaker's `voice` in Hz, ±6% each time) |
| `src/font.js` | A 3x5 pixel font |
| `src/rng.js` | Seeded random numbers |

For testing, `?seed=123` replays the same town and `?speed=3` runs time faster. In the console, `stillwaterDebug.ending('clear')` jumps to an ending, and `stillwaterDebug.setNight(5); stillwaterDebug.night()` jumps to night 5.
