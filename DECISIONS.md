# Choices made while building

These weren't settled in the design, or differ from it. Most are quick to change.

| Choice | Where to change it |
| --- | --- |
| Any number can join. The design said two, and four is what's tuned and tested. There are 12 colours, shared after that. | `--players`, `LIVERIES` in `src/sim/data.ts` |
| Each player has their own money, track and trains. Track can't be removed by anyone else. Sheets are paid for together. | `src/sim/sim.ts` |
| The tick rate changes only how soon orders are heard. Speeds and income stay the same. | |
| Your own building shows at once and is taken back if the server refuses it. | `src/client/state/world.ts` |
| `loop` is available from the start. | `FAMILIES` in `src/sim/progress.ts` |
| Trains only go forwards. A line needs a loop, or a ring, to come back. Trains in older saves are turned engine first when loaded. This replaces reversing at platforms and dead ends in the design. | `src/sim/track.ts` |
| Coming out of a depot, a train always sets off from the doors, so a depot can turn one round. | `src/sim/sim.ts` |
| Track is cheaper than it was and people, post and coal pay more, to make up for the loops. | `src/sim/data.ts` |
| Towns never want what they make, and one building's goods feed the others in the same town. Post offices only send mail, and houses in towns without one want it. | `BUILDINGS`, `setFlows`, `updateTown` |
| People only get off in a different town from where they got on. They stay aboard otherwise, and won't wait in storage yards. | `handleCargo` in `src/sim/sim.ts` |
| The first train is free if it costs more than you have left. It has to be a little steam engine with up to four wagons. | `isFree` in `src/sim/sim.ts` |
| Prices and pay were tuned with a robot player: first delivery inside a minute, second line at about eleven minutes, first new sheet at about seventeen. | `src/sim/data.ts`, `npm run balance` |
| A gate disappears when the sheet behind it opens, and trains sent to it say so. | `src/sim/sim.ts` |
| A busy stretch counts for less the further away it is, by half at 60 squares. | `FADE` in `src/sim/track.ts` |
| After 10 seconds at a signal a train looks for another way, then after 20, 40 and every 60. It changes its mind at most three times in one journey, and only for a clearly better way. | `PATIENCE` in `src/sim/sim.ts` |
| If other threads are slow to find a route, that train waits a little longer and the game carries on. This gives up the design's rule that thread timing never changes anything. | `src/server/planner.ts` |
| The version and release notes are written in one place. | `src/client/releases.ts` |
| A server keeps running while everyone is away. | `--sleep` |
| Friends can also play in a world kept in the host's browser, over WebRTC. Public Nostr relays introduce them (through the Trystero library), so there is no account or server of ours. There is no TURN relay. A guest who can't reach the host goes through another guest who can. | `src/client/net/peer.ts`, `src/net/relay.ts` |
| Each world keeps its code, so friends come back to their own railway. Guests can't use cheats unless the host ticks the box. A hosted world isn't paused while anyone else is in it. | `src/client/main.ts`, `src/server/room.ts` |
| The separate server runs on Bun and is packed into one file with the page. The page's tools (Vite, tests) still use Node. | `src/server/main.ts`, `tools/package.ts` |
| Opening the menu pauses a world only when you're playing alone. | `src/client/game.ts` |
| Worlds played alone are kept in the browser. Clearing the browser's data removes them, so save a copy of any you care about. | |
| Models, paper textures and parts of the interface and sound come from StrongFold. | `public`, `src/client/audio` |
| Your own built places may share a name. "Go to" takes the nearest one that no other train is at or heading for, and waits if they're all taken. Towns and gates keep names of their own. | `depart`, `taken`, `rename` in `src/sim/sim.ts` |
| Ticks and rings show only on `if`, `while`, `when` and `wait until`, and only for questions that can be answered without searching for a way. | `peek` in `src/sim/sim.ts` |
| The time of day, weather and wind follow from the world's clock and seed, so co-op players see the same. They never change speeds or pay. A day and night lasts 12 minutes and a new world starts on a clear morning. | `src/client/render/sky.ts` |
| All music is written in the code for this game or for StrongFold, so there is nothing to license. | `src/client/audio/score.ts` |
| Your own worlds always allow cheats. A shared server allows them only when started with `--cheats`. The time and weather picked on the cheat card change only your own screen. | `src/client/main.ts`, `src/client/ui/debug.ts` |

## Painted art
- The plants, litter, puffs, splashes and leaves in `public/textures/scatter.webp` (8 across, 6 down) and the eight ground papers in `public/textures/ground.webp` were cut from pictures the project owner made with an image AI. The wave and mist pictures were left out.
- The meadow greens are pulled towards the first one, so the map keeps its colour. Earth papers are placed by what each square is: forest floor, shore, stony ground and round town buildings.

## Lists, running from a line, and time away (0.10)

- `foreach` takes a quoted name or a list of them. A name that several places share stands for each of them, and the variable holds that exact place, so a check and the trip after it are about the same one. `waiting(shared name, good)` still adds them all up, and `go(shared name)` still picks the closest free one.
- It comes with A small fleet, the earliest point where one routine covering several places matters.
- A routine that goes through a list and finds nothing to do waits and looks again. It isn't flagged as a loop that does nothing.
- Running from a line restarts the routine there, with `let` names filled in and any list around the line on its first place.
- "Stuck" is worked out on each screen: trying to get somewhere (or waiting for a full place) and not moving for 60 seconds. It changes nothing in the game.
- After more than a second without a picture, payments, cargo and scraps from the gap are dropped, not played. Stickers and jams are still told.
- Ultra is chosen by hand only. Trains turn to arrows at the same distance on every setting.

## Menu scenes, hills and tidy-ups (0.12)
- Behind the menu are three staged worlds, each a real server run in the page, shown in turn every 40 seconds.
- Hills: a climb slows a train (a full one more, never below 45% speed) and doubles the fuel per square; a descent is up to 20% faster and burns about a third. Worked out by the server, the same at any tick rate. Numbers are in src/sim/hills.ts.
- A clicked train's path is drawn in red along the track, so it shows against the card whoever owns the train.

## Light after dark (0.14)

- Lamps and headlights light what is really there, worked out from the picture's depth in one pass, so any number of them costs little.
- On High and Ultra the nearest trains also get real spotlights (6 and 10, of which 2 and 4 throw shadows). They fade across as trains change places, and shadows stop when zoomed well out. The numbers are in `TIERS` in `src/client/render/lights.ts`.
- Automatic quality starts at High.

## Stickers, points and the research map (0.13)

- Milestones hand out what keeps a railway moving (fuel stop, signals, `if`, `when`, sidings, yards) and research points. Engines, the cleverer routine cards and the train upgrades are bought with points. All the numbers are in `src/sim/progress.ts`.
- Nobody can get stuck: an empty engine still runs at half speed, block signals come with a second train, and the two goods for the fuel stop can both be had at the start.
- Delivery levels follow the owner's Fibonacci scale from 100 and 500, so the second step is five times the first and the third barely more.
- "Have X trains" counts trains owned. Decorations count while they stand. Distance is the track run while carrying goods, at 100 m a square.
- Saves from before keep everything they had unlocked, and are given points for milestones they have already met.
- Stickers are blank until there are pictures. The names they need are in `src/client/stickers/README.md`.
