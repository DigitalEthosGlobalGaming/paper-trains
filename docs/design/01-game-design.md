# Game design

All numbers here are first guesses to be tuned.

## The feel

- **A growing toy railway.** The satisfaction is watching your own lines fill with trains that you made work.
- **Calm, with puzzles.** Nothing attacks you and nothing ends. The pressure is your own wish to move more.
- **Every problem is visible.** A jam, a starved factory or a broken routine shows on the board, not only in a menu.
- **Small fixes, big spread.** Good designs can be copied: a junction, a routine, a whole kind of line.

## Core loop

1. Look at what towns want and what others have waiting.
2. Lay track, place signals and buy a train.
3. Give it a routine and watch it run.
4. Get paid. Fix the bottleneck that appears.
5. Earn milestones and open the next sheet, which brings new towns, goods and longer chains.

## The world

The world is a tabletop covered in **sheets**, each a square of torn paper landscape about 64 by 64 grid squares, with one to three towns. Sheets have hills, water, forest and rock that shape where track is cheap.

One saved world is returned to over weeks. It runs only while someone is hosting.

### Face-down sheets

Open sheets have face-down sheets along their free edges. Each shows:

- a **price** in money,
- a **delivery order**, for example 200 coal and 100 planks,
- a **hint**: a small cut-out of a roofline or industry that's on the other side.

Trains deliver the order to a **gate platform** at that edge. Any player can pay money and deliver goods, in any share. When both bars are full, the sheet flips over and unfolds, pop-up-book style, with its towns already on it.

- Players choose which sheet to open. That choice is the main strategy decision.
- Each sheet opened makes every remaining one dearer: price times 1.15, order size times 1.1.
- An order only asks for goods that can already be made.
- Gate deliveries count toward milestones but pay no money.

## Towns

A town owns its buildings and its **platforms**. Platforms are fixed: players can't build, move or lengthen them. Each platform has a maximum train length of 4, 6, 8 or 12 squares. Track connects to a platform's two ends.

### Buildings, inputs and outputs

Every town building is defined as data: a list of **inputs** (good and rate per minute) and a list of **outputs** (good and rate per minute). Either list can have any length. This matters: later a building must be able to accept a new good just by adding a line.

- A building with no inputs produces at a steady rate.
- A building with inputs produces in proportion to how well it's supplied.
- Outputs wait at the town's platform, up to a cap. Beyond that, production pauses.

### Demand

A town wants each imported good at a **rate per minute**. It keeps a small shelf holding two minutes' worth, so a train can unload in one go. When the shelf is full the town refuses more, and the cargo stays on the train. Demand doesn't run out: the same trains stay useful forever. New demand comes from new towns.

The town shows its demand as paper order tags on a string over the station. A full tag stands up, an empty one droops.

All players draw from the same demand and the same waiting goods. Whoever delivers gets paid.

## Goods

| # | Good | Made by (from) | Wanted by | Wagon |
| --- | --- | --- | --- | --- |
| 1 | Passengers | Houses | Other towns' houses | Coach |
| 2 | Mail | Post office | Other towns' post offices | Mail van |
| 3 | Coal | Coal pit | Steelworks, power station, fuel stops, gates | Hopper |
| 4 | Logs | Forester | Sawmill | Flat |
| 5 | Planks | Sawmill (logs) | Furniture works, toolworks, gates | Flat |
| 6 | Grain | Farm | Mill | Hopper |
| 7 | Flour | Mill (grain) | Bakery | Boxcar |
| 8 | Bread | Bakery (flour) | Houses | Boxcar |
| 9 | Iron ore | Iron mine | Steelworks | Hopper |
| 10 | Steel | Steelworks (ore, coal) | Toolworks, engine works | Flat |
| 11 | Furniture | Furniture works (planks) | Houses | Boxcar |
| 12 | Tools | Toolworks (steel, planks) | Farms, mines, engine works | Boxcar |
| 13 | Crude oil | Oil derrick | Refinery | Tanker |
| 14 | Diesel | Refinery (oil) | Fuel stops | Tanker |
| 15 | Machine parts | Engine works (steel, tools) | Power station, far-off towns | Boxcar |

Industries that want tools work without them, and produce 50% more with them. Passengers and mail carry their home town, and can only be delivered to a different one.

Chains lengthen with distance from the start: passengers, mail, logs and coal near the middle, then planks and grain, then bread and steel, then oil and machines.

## Money

Each player has their own money. It buys track, signals, structures, engines, wagons and shares of sheets.

**Pay for a delivery** = amount × good's value × distance × freshness

- **Distance:** grows with the straight-line distance from where the cargo was made to where it's delivered, so detours don't pay.
- **Freshness:** 1.5 for a fast trip, falling to 1.0. It never goes below 1.0. Passengers, mail and bread fall fastest.
- Later goods in a chain have higher values.

Money appears as coins hopping off the wagons, with the sum on a small tag.

**Running costs:** each train costs a little per minute. Money stops at zero and there is no debt, so you can always recover. Removing anything of yours refunds 75%.

**Start:** enough for about 40 squares of track, one steam engine and four wagons.

## Track

- Square grid. Straight, diagonal, 45-degree and 90-degree curves, junctions and flat crossings.
- **Height:** bridges are folded card arches. Tunnels are dark cut-outs in card hills. Track can cross over track.
- Laid by dragging, with a paper ghost showing the path and cost before you let go.
- **Ownership:** anyone may connect to any track and run on it, for free. Only the owner can remove or change it, including its signals.

## Signals

Signals cut the track into **blocks**. **One block holds one train.** With no signals at all, a whole connected network is one block, so only one train can move on it. That is the first lesson of the game.

| Signal | Unlock | Behaviour |
| --- | --- | --- |
| Block signal | Early | Splits blocks. Placed on one side it makes track one-way, on both sides two-way |
| Chain signal | Middle | A train passes only if it can also get out of the block beyond, so junctions stay clear |
| Priority signal | Later | Marks which approach goes first when trains compete |

Signals are little card semaphores. Arm **down** means stop and arm **up** means go, so it reads without colour. While placing signals, each block is tinted with a different strip of tape.

**No crashes.** A train that can't enter a block waits. Trains may reverse at platforms and dead ends. If trains are waiting on each other in a circle, each raises a paper flag, and the owner can lift a train off the table and return it to a depot for a small fee.

## What players build

| Structure | What it does |
| --- | --- |
| Depot | Buy, sell, assemble and store trains. Stored trains take no track |
| Fuel stop | Holds coal or diesel that you deliver to it. Trains refill here |
| Waiting siding | A named spot off the main line where trains can queue |
| Storage yard | Holds your goods to transfer between your trains |
| Waypoint | A named marker that routines can send trains through |
| Decorations | Flowers, ferns, reeds, a bench and a lamp. They do nothing but look nice and count towards a milestone |
| Signals, bridges, tunnels | As above |
| Substation and overhead wire | Power for electric trains, fed by a town's power station |

## Trains

A train is one **engine** plus **wagons**, each one grid square long. More wagons carry more but accelerate slowly and need long platforms. A wagon carries one kind of good (see the table above). Trains are assembled in a depot, and each has a name.

| Engine | Unlock | Speed | Pulls well | Runs on |
| --- | --- | --- | --- | --- |
| Little steam | Start | Slow | 4 | Coal |
| Big steam | Early | Medium | 7 | Coal |
| Diesel | Middle | Fast | 8 | Diesel |
| Heavy diesel | Later | Medium | 11 | Diesel |
| Electric | Late | Fastest | 11 | Wire |

Going past "pulls well" is allowed, and slows the train.

**Fuel:** each engine has a tank that drains with distance. Empty, the train runs at **half speed** and keeps going. It can therefore always haul its own rescue coal. Your first fuel stop comes filled.

## Milestones and research

Each player earns their own. All the numbers are in `src/sim/progress.ts`.

**Milestones** have a page of their own. Reaching one gives its rewards at once: Prestige, and sometimes something unlocked. The page shows what each has given so far.

| Milestone | Levels | Unlocks |
| --- | --- | --- |
| First delivery | 1 | |
| Kinds of goods delivered | 2, 4, 6, 9, 12 | Fuel stop at 2, storage yards at 4 |
| Trains owned | 2, 3, 5, 10, 20, 30 | Block signals at 2; sidings, copying routines and `foreach` at 3; `when` at 5; priority signals at 30 |
| Signals standing | 10 | Chain signals |
| Money a minute, over the last 5 whole minutes | 200 to 8,000 | |
| Decorations standing | 5, 15, 30, 60, 120 | |
| Distance goods are carried | 10 to 2,500 km (or miles) | |
| Deliver a good, one family for each | 100, 500, 600, 1,100, 1,700 and so on, 8 levels | 100 passengers unlocks `if` |

There is no milestone for holding money, so waiting about earns nothing.

**Research** is a toy railway map. Prestige runs a line on to the next station, and only stations next to yours show what they are. Research takes 15 seconds of game time for each Prestige it costs, one thing at a time, and a little train on the line shows how far it's got.

| Line | Stations |
| --- | --- |
| Engines | Big steam, diesel, heavy diesel, electric (which also needs top speed 4) |
| Top speed | 10 levels of 5%, each half as dear again as the last |
| Pulling away | 8 levels of 10% quicker acceleration |
| Bigger loads | 8 levels of 10% more in every wagon |
| Routine cards | `through` and waypoints, `closest`, most waiting and most wanted, `let` and `while` |

Upgrades apply to all of a player's trains, including those already out.

## Co-op

- One or more players, built around two. The host's machine runs the simulation. Playing alone is the same thing with one player.
- **Shared:** the world, open sheets, sheet progress, towns, demand, waiting goods, and running on any track or platform.
- **Your own:** money, trains, routines, milestones, and the right to change what you built.
- Each player has a **livery** colour on their engines, depot roofs and signal posts.
- Players can see each other's cursors and ping a spot with a paper pin.
- An away player's trains keep running and earning for them.
- Leaving a world never removes anything.

## The first ten minutes

One sheet. **Thistleford** (houses, post office) and **Cindermoor** (houses, coal pit), with a station each and a short gap between. The guide is a few paper arrows and ghost track, with very little text:

1. Drag track between the two platforms.
2. Place a depot (available from the start), and assemble a little engine with two coaches.
3. Give it the two-stop routine, shown as two cards.
4. Watch it arrive and pay out.
5. Deliver a second kind of goods and the fuel stop unlocks. Buy a second train and block signals unlock. The face-down sheets light up.

## Quality of life

- Copy and paste for track layouts and signal arrangements, as well as routines.
- Undo for building.
- A list of all trains, filtered by "waiting", "flagged", "no fuel" and "losing money". Click to fly there.
- A view that colours track by how busy it is.
- Charts of deliveries and money per minute.
