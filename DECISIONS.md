# Choices made while building

These weren't settled in the design, or differ from it. Most are quick to change.

| Choice | Where to change it |
| --- | --- |
| Any number can join. The design said two, and four is what's tuned and tested. There are 12 colours, shared after that. | `--players`, `LIVERIES` in `src/sim/data.ts` |
| Each player has their own money, track and trains. Track can't be removed by anyone else. Sheets are paid for together. | `src/sim/sim.ts` |
| The tick rate changes only how soon orders are heard. Speeds and income stay the same. | |
| Your own building shows at once and is taken back if the server refuses it. | `src/client/state/world.ts` |
| `loop` is available from the start. | `MILESTONES` in `src/sim/data.ts` |
| Trains only go forwards. A line needs a loop, or a ring, to come back. Trains in older saves are turned engine first when loaded. This replaces reversing at platforms and dead ends in the design. | `src/sim/track.ts` |
| Coming out of a depot, a train always sets off from the doors, so a depot can turn one round. | `src/sim/sim.ts` |
| Track is cheaper than it was and people, post and coal pay more, to make up for the loops. | `src/sim/data.ts` |
| Towns never want what they make, and one building's goods feed the others in the same town. Post offices only send mail, and houses in towns without one want it. | `BUILDINGS`, `setFlows`, `updateTown` |
| People only get off in a different town from where they got on. They stay aboard otherwise, and won't wait in storage yards. | `handleCargo` in `src/sim/sim.ts` |
| The first train is free if it costs more than you have left. It has to be a little steam engine with up to four wagons. | `isFree` in `src/sim/sim.ts` |
| Reaching a goal puts a routine piece on the research card, and it joins the editor when it's picked up there, at no cost. This replaces greyed blocks in the design. | `PIECES` in `src/sim/data.ts` |
| Prices and pay were tuned with a robot player: first delivery inside a minute, second line at about eleven minutes, first new sheet at about seventeen. | `src/sim/data.ts`, `npm run balance` |
| A gate disappears when the sheet behind it opens, and trains sent to it say so. | `src/sim/sim.ts` |
| A server keeps running while everyone is away. | `--sleep` |
| Opening the menu pauses a world only when you're playing alone. | `src/client/game.ts` |
| Worlds played alone are kept in the browser. Clearing the browser's data removes them, so save a copy of any you care about. | |
| Models, paper textures and parts of the interface and sound come from StrongFold. | `public`, `src/client/audio` |
