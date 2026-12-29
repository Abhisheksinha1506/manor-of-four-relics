# Manor of Four Relics

![Concept art: Ghosts drift through a moonlit mansion foyer as an explorer reaches for a glowing Egyptian artifact.](docs/concept-art.svg)

Explore a haunted mansion, find keys and four relics, and leave by the front door before the ghosts reach you.

> Inspired by an older game. It is not affiliated with or endorsed by that game's creators or rights holders.

**Play it:** https://manor-of-four-relics.vercel.app

![manor-of-four-relics Architecture](docs/architecture.svg)

<details>
<summary>Technical Architecture &amp; Audit Flowchart (Mermaid)</summary>

```mermaid
flowchart TB
    subgraph Entry["1. Entry & Interface (JavaScript/HTML)"]
        UI["render.js, fx.js"]
    end
    subgraph Core["2. Audited Code Modules"]
        Logic["resize, begin, roomAt, paintFloor"]
    end
    subgraph Data["3. State, Assets & Integrations"]
        Store["Local Runtime"]
        Audit["[AUDIT] No CI/CD workflow (.github/workflows)"]
    end
    UI -->|"Invokes / Events"| Logic
    Logic -->|"Reads / Writes"| Store
    Logic -.->|"Audit Finding"| Audit
```

</details>

## Features

- **A real mansion to explore** — 7 named rooms in a 34×25-tile
  grid with single-thick walls, 9 doorways, and three kinds of
  passage: open, key-locked (consumed on use), and artifact-sealed
- **Key & artifact economy** — brass and silver keys gate the upper
  and lower wings; 4 artifacts (Gallery, Master, Cellar, Hall) gate
  the exit; every pickup is placed to force route planning
- **Ghost AI with memory-lite states** — wander within their wing,
  aggro on LOS within ~190 px, chase at ~95 px/s, lose interest
  beyond ~300 px; 30 HP, die to pistol or melee
- **Two-weapon combat** — pistol (6-round mag, shells, R reload,
  280 px range) plus an infinite-use melee blade (short range,
  no ammo) for when the mag runs dry in a dark hallway
- **retro presentation** — near-black palette, dark floor
 boards, vignette edges, wisp-form ghosts with red eyes, floating
  pickup icons
- **Headless-testable sim** — all rules in `sim.js`; 24-check
  smoke suite runs under Node with no DOM

## How to Play / Controls

- **WASD or arrow keys** — move
- **Mouse** — aim (the figure turns to face the cursor)
- **Click / hold LMB** — fire the pistol (once you find it in the
  foyer)
- **SPACE or J** — melee attack in your facing direction
- **R** — reload the pistol
- **ENTER** — start, restart after death or victory

Locked doors open automatically when you touch them while carrying
the right key — the key is consumed. The front door (top of the
foyer) only opens with all 4 artifacts. Ghosts damage on contact
(14 HP) and knock you back; medkits restore 40 HP on pickup.

Route suggestion: the foyer pistol is right where you spawn — grab
it first. The hall connects everything; check the north hall for
the fourth artifact before descending.

## Getting Started / Run

No build step, no dependencies.

```sh
open game/index.html            # macOS
# or
python3 -m http.server 8000     # then http://localhost:8000/game/
```

## Verification

```sh
node game/tests/smoke.js        # 24 headless sim checks
node --check game/js/*.js       # syntax lint
```

The suite verifies map integrity (row widths, every item/ghost spawn
on a walkable tile), movement and wall collision, pistol pickup,
firing/reload economy, melee damage, ghost contact damage and death,
locked-door block/unlock/pass-through, the artifact-gated exit in
both states, bullet-vs-wall, bullet-kill, and artifact pickup.

## Game Content

- **Rooms**: Foyer, Library, Dining Room, North Hall, Portrait
  Gallery, Master Bedroom, Cellar — each with its own floor tint
- **Doors**: 6 open, brass-locked (hall→master), silver-locked
  (hall→cellar), exit-sealed (foyer front door)
- **Pickups**: 2 keys, 4 artifacts, 1 pistol, 3 shell boxes (+6
  each), 3 medkits (+40 HP)
- **Ghosts**: 4, one per wing — 30 HP, 14 damage, ~190 px detection,
  ~95 px/s chase
- **Player**: 100 HP, ~130 px/s, melee 34 dmg / pistol 60 dmg

## Project Structure

```
game/
  index.html          canvas shell
  js/data.js          rooms, doors, items, tuning
  js/sim.js           movement+doors, combat, ghost AI, pickups
  js/render.js        renderer: floors, doors, entities, HUD
  js/game.js          input, mouse aim, loop
  tests/smoke.js      24-check headless suite
docs/                 build plan, known issues, playtest notes
```

## Roadmap / Known Issues

Known gaps:

- **Ghost pathfinding is steer-and-slide** — they can catch on wall
  corners; the mansion's open halls make this rare
- **Door camping is possible** — a ghost parked in a doorway can
  body-block until killed; this is pressure, not a bug, but may
  feel unfair
- **No audio** — the CD-XA track's filmed sequences are not
  reproduced; presentation is visual-only
- **Single difficulty** — no easy/hard variants; the beta's actual
  difficulty curve is unknown

Possible extensions: servant/guest/creature enemy types per the
original's fiction, ritual-item weapons, a sanity meter, the
filmed-sequence intro, and multiple mansion layouts.

## Credits

- Code, art and text in this repository: the project author, with AI assistance.

## License

MIT, see [LICENSE](LICENSE). It covers this project's own code, art and text.
