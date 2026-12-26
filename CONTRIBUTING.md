# Contributing

Bug reports, ideas and pull requests are welcome.

## Before you open a pull request

```sh
npm install
npm run format
npm test
npm run test:browser
```

The browser tests need Google Chrome. They save screenshots to a temporary folder and print its path, which is handy for checking visual changes.

## Things to know

- **The game must work when `index.html` is opened from disk.** That rules out JavaScript modules, `fetch` and separate image files for WebGL textures. The hide texture is embedded in a script for this reason.
- **Scripts share one global scope and load in order.** Add a new file to the list at the end of `index.html`, after anything it needs as it loads. The tests read that list, so they pick it up too.
- **`src/rules.js` stays free of graphics and page code.** It also runs in Node. `step` must return a new board and leave the old one unchanged, because the renderer draws the movement between them.
- **Positions are in squares.** `{x: 0, y: 0}` is the north-west corner. Directions run clockwise: 0 is north, 1 east, 2 south and 3 west.

## Adding a game mode

1. Add its rules to `create` and `step` in `src/rules.js`. `board.mode` holds the current mode. If rivals should play it differently, adjust `choose`.
2. Add its name and instructions to `src/modes.js`.
3. Add an option to the `#ruleset` menu in `index.html`.
4. Add tests to `test/rules.test.js`, and add the mode to the lists in `test/game.test.js` and `test/modes.test.mjs`.
