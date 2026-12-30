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
| Friends can also play in a world kept in the host's browser, over WebRTC. Public Nostr relays introduce them (through the Trystero library), so there is no account or server of ours. A Cloudflare Worker in `cloudflare` also introduces players and, once it has a TURN key, gives them a relay. A guest who can't reach the host goes through another guest who can. | `src/client/net/peer.ts`, `src/net/relay.ts` |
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
- Ultra is chosen by hand only. Track loses its rails at the same distance on every setting (`MAP_VIEW` in view.ts). Trains are never swapped for markers: zoomed out they are drawn up to 2.5 times life size, a long one with fewer wagons so it covers about the same track.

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

## Shaping the ground (0.15)

- A square is level at any height, so depots, substations and decorations may stand on any square with a height to itself, hills included.
- Terraforming is a research of its own. Raising or lowering costs by the square and the step, and filling water costs more. The prices are `TERRAIN` in `src/sim/data.ts`, and the research's cost is in `src/sim/progress.ts`.
- Nothing that stands on the ground or runs over or through it is ever disturbed: a drag that takes in track, a building or a town is refused, with the reason. So routes, slopes and fuel never change under a train.
- Trees and rocks ride up and down with their square. Water that's raised or levelled is filled in for good, and ground can't be dug below the table.
- The outermost squares of a sheet can't be shaped, because hills are cut out sheet by sheet.
- A sheet keeps only the heights that were changed (`shaped`); the rest is still worked out from the seed.

## Claiming, Prestige and research time

- Milestones give their rewards as soon as they're reached (claiming was tried in 0.15 and dropped in 0.26). Rewards left unclaimed in a save arrive when it's opened.
- Research points are called Prestige on screen. The code still calls them `points`.
- One research at a time, at 15 seconds of game time per Prestige (`SECONDS_PER_PRESTIGE`): half a minute for the first upgrades, seven and a half minutes for electric. It can't be cancelled. It carries on while its owner is away, and stops while the world is paused.
- Saves from before keep everything.
- Art is picked up by file name from `src/client/stickers`, `src/client/art/research` and `src/client/art/celebrate`.

## Menu, camera, outlines and options (0.16)
- The phrase under the title is picked from src/client/ui/phrases.ts.
- The follow camera is a critically damped spring, worked out exactly for the time passed, and never lets the train get far from the middle.
- The frames for placing and removing are src/client/render/outline.ts. Swap public/textures/cardboard.webp (repeats) to change their look.
- Resolution is a percentage of the screen's own, capped at 1.75 dots to a pixel. Cards and words aren't affected.
- The picture behind the menu no longer counts towards automatic graphics quality.

## Surfaces on buildings

- Sixteen swatches from the supplied sheet are cut to one repeat each and packed 4 by 4, 224px in a 256px cell with wrapped gutters (public/textures/surfaces.webp and surfaces_normal.webp).
- Paper.surf(name, tinted) covers the next faces, laid flat on each face at world scale. Tinted keeps the colour chosen and takes only light and shade from the swatch.
- Relief strength 0.7, off on Low. No extra draw calls: it's one vertex attribute and two textures in the building shader.

## Parted models beside the track (0.20)

- The depot, fuel stops, siding, yard, waypoint, substation, wire poles and signals are lists of named parts with pivots, in src/client/render/crafted.ts. Nothing new is animated yet.
- They stand on plain card. Signals, poles and the waypoint have only a small foot, so nothing crowds the track. Player colour is on roofs, rims, bands, signs, crane cab, flag and signal caps.
- From far off they drop their small pieces.

## Track, bridges and gates from the concept sheet

- render/railway.ts builds them.
- Rails stay at their old height, so trains, the path string and signal colours sit as before (the coloured paper moved down onto the sleepers).
- Gravel and stone use the building swatches. Far off, track is two flat strips. Fixings under rails are left out on Low.
- Signal variations are picked from the track square, so everyone sees the same ones.

## Parted engines and wagons (0.22)

- Engines are in src/client/render/engines.ts and wagons in wagons.ts, as named parts like crafted.ts.
- Each still takes one square, and smoke, headlamp and wire heights are unchanged. Big steam carries its coal inside its own square.
- Wheels turn, side rods go round with them (`MOVE.crank`) and roof fans spin. Doors, flaps, tags, the lid and the roof arm are separate parts that don’t move yet.
- A wagon’s look comes from its train and its place in it (`looks`): some are turned end for end, and most carry small fittings. No extra drawing calls.

## Trees, rocks and decorations (0.23)

- They are in src/client/render/scenery.ts.
- Which sort and shade grows on a square, and which version of a decoration stands there, follow from the square, so everyone sees the same. Autumn trees are about one broad tree in thirty.
- Bushes and birches are only drawing. They change nothing about where you can build.
- New decorations: fence 10, fountain 60, statue 80, bandstand 100, clock tower 120. Ferns and reeds keep their simple look, with painted cut-outs stood in them.
- The fountain’s water and the clock’s hands are separate parts that don’t move yet.

## Towns and industries in named parts (0.24)

- They are in src/client/render/town.ts, made like crafted.ts.
- Footprints and what moves are unchanged. No card smoke on chimneys: the game makes its own.
- Each building has three small variations and houses six streets, picked from where it stands, so everyone sees the same ones. Signals pick their own.
- Batches of about the same height share one material (`share` in paper.ts). Without this the variations cost about 4 ms a frame in a crowded view. Never change a shared material.
- From far off, every tree and bush shape now has its own simple far version. Only the first of each sort had one before, so most were drawn in full. A 25 sheet table went from 4.1 to 0.9 million triangles.

## The older models are gone, and the string is round (0.25)

- The models from before 0.20 to 0.24 and their three Old choices were removed once the new ones had been seen in game. A saved Old setting is ignored. Git history has them.
- The path string is a round cord lying on the sleepers. Its twist, hairs and nicked outline are drawn by its own shader (render/string.ts), so it needs no picture and stays sharp close up. Ten sides and a piece every 0.14 squares keep long routes cheap.

## The guide and the signal lesson (0.26)

- The guide's first train is a coach and a mail van, so both goods for the coal stop arrive without a detour. The coal stop step is a checklist.
- Holding Shift while dragging keeps new track off what's there. The guide's loop uses it, because a loop that shares its middle stretch can't take two trains with block signals alone.
- The signal lesson comes up when block signals unlock, ahead of whatever else the guide was saying, and can be skipped. It asks for three signals on a loop (one stretch more than there are trains) and a route for the second train. `test/lesson.test.ts` checks that this advice works.

## Train panel and live routine edits (0.26)
- A running train takes a changed routine at once and keeps its place: if the step it is on still exists it carries on, and if that step changed it starts again from that line. A half-made routine (no place chosen, unknown name, empty) is held back and the train keeps its old one; a stopped train takes anything.
- "Go to" has no load or unload of its own, so its place list is narrowed by the Load and Unload cards that follow it, before the next "Go to".
- Storage yards count as places to refuel: the sim takes coal or diesel from the yard's stock.

## Clearer routine conditions (0.27)
- Every choice on a card shows a down arrow, and the first one in a condition says what the condition is about (this replaces the "..." button). Adding "or" / "and" asks what the new part is about, so it no longer arrives as another 30 seconds.
- `here` in a condition means the station the train is at, unless the routine has used `let` to give the word another meaning.

## Gameplay in 0.28
- The stats window keeps each minute for an hour, then ten-minute and hour totals, so the save stays small. It's the same for everyone in co-op, and starts empty in older worlds.
- A town grows one house at a time, up to 8, after enough minutes of being brought goods of any kind. A poor minute only pauses it. Houses need two squares by two of level ground with a clear square all round, so they never land on anything built (`src/sim/growth.ts`, numbers in `GROWTH`).
- Special orders only ask for goods another town makes and someone has carried before, at most 2 open per town. The bonus is split by who delivered. What the town puts up can be removed by anyone.
- Upgrade lines carry on past their ends: half a step, then nine tenths of the last each time, so speed tops out 25% and pulling away and loads 50% above the end of the line. Prices rise 1.25x a step and research never takes more than 30 minutes.

## Little lives, working buildings and bigger decorations (0.28)

- People, sheep and ducks are drawn only, in `render/lives.ts`. They read the world and never change it, so they differ from screen to screen.
- A decoration’s size comes from its look (`DECOR` in data.ts), so nothing new is saved and decorations already placed stay one square. `squaresFree` in rules.ts is the one check for whether squares are open.
- A decoration gives light by having a line in `GLOWS` in render/decor.ts.

## Industries and towns that grow into them (0.30)

- Replaces "towns don't grow" in docs/design, and the 8-house limit of 0.28. Growth is now a main part of play.
- Raw and worked goods come from industries that stand on their own, each with its own platform. New worlds and new sheets have no industry inside a town. Worlds already made keep what they have.
- An industry starts closed. It opens when its own platform has been brought what it asks for (passengers, and for works the first thing they use), and stays open. Numbers in `siteNeed` in data.ts.
- The starting sheet has a coal pit, Sootwell Pit, which needs 40 passengers. Cindermoor no longer digs coal.
- Stone is a new good, from stoneworks. Towns build with planks and stone.
- A town is a hamlet, then a village, then a town, by how many buildings it has added and how much planks and stone it has been brought (`GROWTH`). It puts up one building at a time, near what's there, and now and then rebuilds an old cottage as something bigger (`src/sim/growth.ts`).

## Research, fast track and station upgrades (0.31)

- Nothing is shown before it can be reached: the research map draws stations whose way is open (with a short end of track where a line goes on), and tools, engines and choices appear once unlocked.
- Research takes 45 seconds a Prestige, and half as much again for each station before it, up to two hours. Up to five more can wait in a queue, paid for up front and refunded if taken out.
- Bridges (over water too), slopes and tunnels are research. Saves from before (no `gen` in the file) give every player all three, and all the decoration packs.
- Fast track is a flag on a piece of track. No piece of it may bend at both ends. Trains on it have 1.5 times the top speed.
- A station upgrade is built at a town or industry by delivering its bill (`STATION_UPGRADES` in progress.ts). One at a time at each place. Industry upgrades should reuse this.
- Larger wagons hold 1.6 times as much, cost twice as much, and only diesel and electric engines pull them.

## Far lands, rare goods and industry upgrades (0.32)

- From two sheets out, some are a city (several streets of tenements, shops and gardens round an emporium; it starts full and does not grow) or a single industry among lakes. From three out, some hold a rare industry, only where what it needs is already being made somewhere. Which is which follows from the seed. Sheets drawn before this keep what they had.
- Gold, silk and crystal aren't mentioned anywhere until a player has come across them. Sheet orders never ask for them.
- A rare industry needs a lot to open (`siteNeed`) and stops without passengers and several goods.
- Machinery (half as much again) and then masterworks (twice) are built at industries the way station upgrades are. A grand station follows a station house. The last two need rare goods.
