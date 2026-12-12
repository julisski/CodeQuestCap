# CodeQuest

CodeQuest is a Phaser platform game for practicing Python. Start at Bytewood Village, explore loops in Python Peaks, and work with weather data in Data Docks. Solve the optional Mosslight Cache puzzle for the Hidden Byte.

## Run locally

Use Node.js 24 and npm. Run `npm ci` and `npm run dev`, then open the local address printed by Vite. The game needs no account or API keys.

## Play

| Action                         | Keyboard                         | Touch or mouse                     |
| ------------------------------ | -------------------------------- | ---------------------------------- |
| Choose an unlocked destination | Arrow keys                       | Select a colored marker            |
| Start after the hero arrives   | Enter                            | Play                               |
| Move                           | A and D or left and right arrows | Hold ◀ or ▶                        |
| Jump                           | Space or up arrow                | Tap Jump while holding a direction |
| Answer or arrange code         | 1, 2, 3                          | Select an answer or line           |
| Undo a line                    | Backspace                        | Undo last line                     |
| Continue from results          | Enter                            | Select the displayed button        |

Each world has four monsters. A wrong monster answer costs one of five lives. A flag marks a checkpoint for falls. Bonus blocks award coins. At the exit, arrange three Python lines in the correct order to earn the collectible and master the level.

Progress is stored in this browser under `codequest-progress`. Lives, monsters and the checkpoint resume together. Mastery and Game Over clear the current run immediately. Unlocks and collectibles remain. If saving fails, a warning appears and you can keep playing in the current tab. Reloading can lose unsaved progress.

## Verify changes

- `npm test` checks level geometry, challenge logic, progression and save compatibility.
- `npx playwright install chromium --only-shell` installs the browser for the integration tests.
- `npm run test:browser` runs Chromium against a local Vite server on port 5179. Tests use Phaser collisions, keyboard input, taps and simultaneous touches.
- `npm run lint` and `npm run format:check` check the source and tests. Run `npm run format` to apply Prettier.
- `npm run build` produces the static site in `dist/`. Run `npm run preview` to try the build.
