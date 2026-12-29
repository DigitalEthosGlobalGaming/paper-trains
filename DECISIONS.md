# Choices made while building

These weren't settled in the design, or differ from it. Most are quick to change.

| Choice | Where to change it |
| --- | --- |
| Any number can join. The design said two, and four is what's tuned and tested. There are 12 colours, shared after that. | `--players`, `LIVERIES` in `src/sim/data.ts` |
| Each player has their own money, track and trains. Track can't be removed by anyone else. Sheets are paid for together. | `src/sim/sim.ts` |
| The tick rate changes only how soon orders are heard. Speeds and income stay the same. | |
| Your own building shows at once and is taken back if the server refuses it. | `src/client/state/world.ts` |
| `loop` is available from the start, so a first train can go back and forth. | `MILESTONES` in `src/sim/data.ts` |
| Prices and pay were tuned with a robot player: first delivery inside a minute, second line at about six minutes, first new sheet at about nine. | `src/sim/data.ts`, `npm run balance` |
| A gate disappears when the sheet behind it opens, and trains sent to it say so. | `src/sim/sim.ts` |
| A server keeps running while everyone is away. | `--sleep` |
| Opening the menu pauses a world only when you're playing alone. | `src/client/game.ts` |
| Worlds played alone are kept in the browser. Clearing the browser's data removes them, so save a copy of any you care about. | |
| Models, paper textures and parts of the interface and sound come from StrongFold. | `public`, `src/client/audio` |
