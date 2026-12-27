# Sandworm Arena

### ▶ [Play now: sandworm-arena-production.up.railway.app](https://sandworm-arena-production.up.railway.app)

**Ride a giant sandworm, first person, through a desert shot like a 1962 widescreen epic. Outlast every other rider.**

![Riding a gold sandworm toward three open-jawed rivals, with a blue food crystal ahead and red sandstone cliffs on the horizon](docs/images/hero.jpg)

Play it [in your browser](https://sandworm-arena-production.up.railway.app), or download the project and open `index.html`. There is nothing to install or build. You need a browser with WebGL 2.

![A few seconds of play: steering between rivals as sand flies up from the worms](docs/images/ride.webp)

## How to play

You and your rivals share an 11 × 11 grid. Every worm moves one square per turn, at the same moment. Steer before the timer runs out, or your worm carries straight on. The last rider standing wins.

| Key                                                        | Action                 |
| ---------------------------------------------------------- | ---------------------- |
| <kbd>Space</kbd>                                           | Start, pause, resume   |
| <kbd>A</kbd> / <kbd>D</kbd> or <kbd>←</kbd> / <kbd>→</kbd> | Turn 90° left or right |
| <kbd>Q</kbd> / <kbd>E</kbd> or move the mouse              | Look left or right     |
| <kbd>M</kbd>                                               | Sound on or off        |
| <kbd>F</kbd>                                               | Fullscreen             |

Turns are relative to the way you are facing, and you can queue two. On a touchscreen, use the steering buttons. The map keeps north at the top, so use it to see who is behind you. In stereo, you can also hear which side a rival is on.

### The rules

- **Health** starts at 100 and drops by 1 every move. At 0 you are out.
- **Food**, the blue crystals, refills your health and makes you one segment longer.
- **The edge** of the arena is deadly. So is **every body**, including your own.
- **Head to head**, the longer worm survives. If the lengths are equal, both are out.
- **Tails move.** You can enter the square a tail is leaving, unless that worm has just eaten. Then its tail stays put for one more turn.

### Game modes

<table>
<tr>
<td width="50%"><img src="docs/images/standard.jpg" alt="Standard mode: rivals converging on a crystal"><br><b>Standard</b><br>You against three rivals.</td>
<td width="50%"><img src="docs/images/royale.jpg" alt="Royale mode: dark storm-scoured sand closing in on the arena"><br><b>Royale</b><br>Every 25 turns a sandstorm takes another row or column. Each move inside it costs 15 health instead of 1.</td>
</tr>
<tr>
<td width="50%"><img src="docs/images/duels.jpg" alt="Duels mode: a single rival ahead"><br><b>Duels</b><br>One rival, standard rules.</td>
<td width="50%"><img src="docs/images/constrictor.jpg" alt="Constrictor mode: long worm bodies filling the arena"><br><b>Constrictor</b><br>No food and no hunger. Every worm grows on every move, so the arena fills with walls.</td>
</tr>
</table>

You can also change the turn speed, the amount of dust and the colour of your worm.

## How it works

The game is plain JavaScript in ordinary `<script>` tags, with a bundled copy of [Three.js](https://threejs.org). There are no modules and no build step, because browsers block modules on pages opened straight from disk.

### One turn

`Rules.step(board, moves)` takes a board and everyone's moves and returns a new board. It never changes the old one, so the renderer can glide smoothly between the two.

```mermaid
flowchart LR
  A[Everyone<br>moves] --> B[Lose health,<br>storm damage] --> C[Eat<br>and grow] --> D[Out: no health<br>or off the board] --> E[Out:<br>collisions] --> F[New food,<br>storm moves]
```

Collisions are judged together, from the same positions. That is why two worms can knock each other out, and why a worm that falls still blocks its square until the turn ends.

### How rivals think

For each direction it could go, a rival floods outward across the empty squares and scores what it finds:

- **Room:** can its whole body fit in the space it would reach?
- **Food:** how far is the nearest crystal? This matters more when health is low.
- **Danger:** could a longer or equal worm reach the same square this turn?
- **Escape:** will there be a safe way out next turn?
- **Storm:** in Royale, how far is the nearest clear sand?

A little randomness keeps matches from repeating. Rivals only see the current board. They don't know which way you are about to turn. The code is `Rules.choose`.

### How it looks real

Apart from the texture of the worms' hide, everything you see is generated in code.

- **Land:** noise functions shape the dunes and sandstone cliffs once at startup. Each point then checks whether the land blocks its view of the sun, which gives the distance its long shadows.
- **Sand:** a shader draws the ripples, loose grains and grid furrows. Passing worms push up banks on either side.
- **Worms:** each body is one continuous tube, bent along a curve every frame. The jaws, teeth and folds are built from geometry.
- **Film:** the scene is drawn in high dynamic range. Then bright areas bloom, distant air shimmers with heat, and the colours are separated like a Technicolor print, with a little grain.
- **Sound:** the wind, rumbles and chimes are all synthesized with Web Audio.

There is more about the look in the [artwork notes](docs/ART.md).

### Where things are

| File                                   | What it does                                              |
| -------------------------------------- | --------------------------------------------------------- |
| [`src/rules.js`](src/rules.js)         | Turns, collisions, modes and rival decisions. No graphics |
| [`src/game.js`](src/game.js)           | The main loop, input, settings and dialogs                |
| [`src/modes.js`](src/modes.js)         | Mode names and instructions                               |
| [`src/map.js`](src/map.js)             | The map and compass                                       |
| [`src/sound.js`](src/sound.js)         | Wind, rumbles and notes                                   |
| [`src/scene.js`](src/scene.js)         | Camera, lighting and moving the worms                     |
| [`src/worms.js`](src/worms.js)         | Worm bodies, jaws and hide                                |
| [`src/rider.js`](src/rider.js)         | Your gloves, hooks and reins                              |
| [`src/desert.js`](src/desert.js)       | Sky, land, sand and the Royale storm                      |
| [`src/props.js`](src/props.js)         | Fence, food crystals and blowing sand                     |
| [`src/dust.js`](src/dust.js)           | Dust thrown up by the worms                               |
| [`src/film.js`](src/film.js)           | Bloom, heat shimmer, colour and grain                     |
| [`src/analytics.js`](src/analytics.js) | Optional anonymous play counts                            |

## Develop

Edit a file and reload the page. To run the checks you need Node.js 20 or later:

```sh
npm install
npm test              # rules, whole simulated matches, and the game loop without a GPU
npm run test:browser  # plays the game in Google Chrome, which must be installed
npm run format        # tidies the code with Prettier
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to add a mode or a file.

To host your own copy, serve the folder from any static web server. The included `Dockerfile` does this with Caddy.

### Play counts

The hosted game anonymously counts visits, and rides started and finished in each mode, without cookies. Downloaded copies send nothing. To count plays on your own copy, run the Docker image with `GOATCOUNTER_CODE` set to your [GoatCounter](https://www.goatcounter.com) site code. Without it, counting is off.

## Credits and license

The rules follow [Battlesnake](https://docs.battlesnake.com/rules), a programming game well worth trying. The engine here was written in JavaScript for this project, and its behaviour was checked against the official one. Sandworm Arena is not affiliated with or endorsed by Battlesnake.

The code is released under the [MIT License](LICENSE). [Three.js](assets/three-LICENSE) is also under MIT. The [Marcellus](assets/marcellus-LICENSE) and [Alegreya Sans](assets/alegreya-sans-LICENSE) fonts are under the SIL Open Font License. The hide texture is AI-generated, and its prompt is in the artwork notes.
