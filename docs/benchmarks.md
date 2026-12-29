# Server benchmarks

Measured on 29 December 2026 on an i5-12600K with 64 GB, Node 24.16, using the game as it was at 11:05 that day. The server only, with 4 simulated players and no real network.

Run them again with `npm run bench` (about 8 minutes), or `npm run bench -- --only 200x1000` for one world.

## Results

| Towns | Trains (moving) | Flat-out speed | Average step | Slowest 1% of steps | One core used at normal speed | World in memory | Sent to each player |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 24 | 120 (75) | 1,201x | 0.03 ms | 0.2 ms | 2% | 6 MB | 7 KB/s |
| 100 | 500 (228) | 319x | 0.10 ms | 0.4 ms | 2% | 20 MB | 19 KB/s |
| 200 | 1,000 (473) | 147x | 0.23 ms | 0.8 ms | 3% | 39 MB | 31 KB/s |
| 200, choosing routes* | 1,000 (477) | 96x | 0.35 ms | 1.2 ms | 4% | 40 MB | 30 KB/s |
| 200 | 2,500 (149) | 570x | 0.06 ms | 0.4 ms | 2% | 49 MB | 12 KB/s |
| 400 | 2,000 (1,104) | 61x | 0.54 ms | 1.7 ms | 8% | 79 MB | 54 KB/s |
| 800 | 4,000 (2,191) | 18x | 1.8 ms | 5.4 ms | 11% | 154 MB | 95 KB/s |
| 1,600 | 8,000 (4,286) | 5x | 6.5 ms | 14.6 ms | 27% | 301 MB | 168 KB/s |

A step has 33.3 ms at 30 steps a second. Speed and step times include working out and writing the messages for players. "One core used" is with no route threads. "Sent" is compressed.

\* These trains use `most_waiting` and `most_wanted` instead of named towns.

## What to know when reading them

- **The 2,500-train world is a traffic jam.** Only 6% of its trains were moving, and waiting trains cost almost nothing. `npm run scale` uses the same world, so it makes the design target look easier than it is. The 800-town world has about 2,200 trains really moving, and is the better test of that target.
- **Windows can halve the speed.** This processor has fast and slow cores, and Windows often puts background programs on the slow ones. The same world ran at about 195x on fast cores and 105x on slow ones. The table is for fast cores.
- **Not covered:** electric trains and power, many players building at once, and compression and sending on a real network.

## Where the processor time goes

| Part | 200 towns, 1,000 trains | 800 towns, 4,000 trains | 1,600 towns, 8,000 trains |
| --- | --- | --- | --- |
| Listing busy blocks for each route | 19% | 45% | 58% |
| Updates for players, with JSON | 23% | 10% | 7% |
| Planning motion | 14% | 8% | 6% |
| Signals and blocks | 12% | 9% | 6% |
| Routines | 10% | 10% | 10% |
| Finding the route itself | 6% | 4% | 2% |
| Everything else | 16% | 13% | 11% |

## Where the memory goes

For 200 towns and 1,000 trains: track squares 36%, remembered stretches of track 22%, trains 31% (their paths are 11%), towns and ground 5%, signal blocks 4%, the rest 2%.

Memory grows in step with the world. The whole process takes more than the world itself: 262 MB at 200 towns and 888 MB at 1,600. Collecting garbage takes 1 to 3% of the time.

## Pauses that everyone feels

These happen in one go, so nothing else moves on until they finish.

| | 200 towns, 1,000 trains | 800 towns, 4,000 trains | 1,600 towns, 8,000 trains |
| --- | --- | --- | --- |
| Autosave, every minute (before writing to disk) | 31 ms | 137 ms | 248 ms |
| Someone joining | 15 ms | 66 ms | 117 ms |
| One small track edit | 2 ms | 7 ms | 14 ms |

## Worth fixing, in order

1. **The list of busy blocks.** Each time a train wants a route, `Sim.busy` goes through every signal block in the world and `Track.run` copies the result into a set, though a route only looks at a few of them. Asking each block directly when the search reaches it, tried on a separate copy, made the 800-town game about 2.5 times as fast and the 200-town game about 1.4 times. Trains earned exactly the same. That trial had no route threads: they work on their own copy of the track, so they'd still need to be told which blocks are busy.
2. **Autosave.** At 200 towns it takes about one step. From 800 towns it's long enough to hold up several.
3. **Route threads.** They used more processor in total in seven of the eight worlds. The slowest steps got shorter only on the largest world, from 15 to 11 ms. Look again after the first fix.

Small ones: `Need` is an `Error`, and making one takes 2 to 6% of the time. `placeNamed` looks through every town by name each time a train sets off, which is 3 to 5% on the largest worlds.
