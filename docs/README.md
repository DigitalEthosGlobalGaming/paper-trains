# Paper Lines: design folder

A co-op, papercraft rail logistics game on a wooden table. You lay track, set signals, write routines for your trains and keep a growing world of towns supplied. There is no game over and no end.

"Paper Lines" is a working title. This folder describes the game's look, feel, assets and mechanics. It deliberately picks no engine, language or platform technology. That choice is yours.

## Read in this order

| File | What's in it |
| --- | --- |
| [design/01-game-design.md](design/01-game-design.md) | The whole game: world, towns, goods, money, track, signals, trains, milestones, co-op |
| [design/02-routines.md](design/02-routines.md) | The text language and card-block editor that drive trains |
| [design/03-look-and-feel.md](design/03-look-and-feel.md) | Art direction, camera, interface, motion and sound |
| [design/04-asset-list.md](design/04-asset-list.md) | Every asset the first version needs |
| [design/05-scale.md](design/05-scale.md) | The size targets and how to reach them |
| [reference/README.md](reference/README.md) | Screenshots, art sheets and image prompts |

## Decisions already made

The designer (Trent) decided these. Don't change them without asking.

1. Players build only rail and logistics things. Industries belong to towns, which appear as the world opens.
2. Built for co-op from the start. Playing alone runs the same way, with the simulation running locally behind the game. Players share track, towns and demand. Each has their own money and trains. They aren't competing.
3. No game over.
4. Real time, with no speed-up for players. Development tools and simulations may speed time up.
5. Track is laid on a square grid, with diagonals, curves, bridges and tunnels.
6. Block signals first, smarter signals later. Trains never crash.
7. Trains are assembled from an engine and wagons. Length limits which platforms they fit.
8. Deliveries pay. Longer and faster trips pay more.
9. Towns want a steady amount of each good per minute. Any building can have any number of inputs and outputs, and new ones can be added later.
10. New land comes from face-down sheets at the edges. Opening one takes money and deliveries, anyone can contribute, and each costs more than the last.
11. Milestones unlock things, and each player earns their own.
12. A train out of fuel runs at half speed. It never stops for lack of fuel.
13. The same papercraft world as StrongFold (the designer's tower defence game), with more bare cardboard.
14. Each train has its own routine, written as text or built from blocks, and copyable between trains. A line that can't be done, or can't be read, stops the train and raises a flag naming the line.
15. Players who are away keep their trains running while the other player hosts.
16. A new world starts with one sheet, two towns, money for one line and a short guided delivery.
17. Design for 200 towns and 2,500 trains, with routine logic spread across several threads.

## What is only a proposal

Everything else was filled in to make the design complete: names, numbers, the goods list, the milestone order, the language's exact syntax and the visual details. Treat them as a starting point. Change them when playing shows they're wrong, and keep numbers in data so they are easy to change.

## Still open

- Whether a town's demand should ever grow, or new demand should only come from new towns. Build so both are possible.
- How fun the sheet-unlock loop is. It's the least settled idea, so playtest it early.
- The final name.

## Suggested build order

1. One train running between two towns on hand-laid track, getting paid.
2. Block signals, several trains, platforms and depots.
3. Routines as text, with flags.
4. Goods chains, demand, face-down sheets and milestones.
5. Two players.
6. The block editor, later signals, diesel and electric.
7. The 2,500-train test (start measuring much earlier, see [05-scale.md](design/05-scale.md)).
