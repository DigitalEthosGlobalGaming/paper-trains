# Server benchmarks

Measured on 29 December 2026 on an i5-12600K with 64 GB, Node 24.16, on fast cores. The server only, with 4 simulated players and no real network.

Run them again with `npm run bench` (about 11 minutes), or `npm run bench -- --only 200x1000` for one world.

## Version 0.28 against 0.27, and the speed fixes that followed

All run one after the other on the same computer. "Fixed" is 0.28 with the changes below. The pictures were drawn on an RTX 3060 Ti.

### Server

| Towns and trains | Flat-out speed: 0.27 → 0.28 → fixed | Slowest 1% of steps: 0.28 → fixed | Main thread at normal speed: 0.28 → fixed |
| --- | --- | --- | --- |
| 24 and 120 | 428x → 394x → 683x | 0.31 → 0.22 ms | 0.6% → 0.4% |
| 100 and 500 | 150x → 137x → 208x | 0.59 → 0.48 ms | 1.4% → 1.3% |
| 200 and 1,000 | 63x → 60x → 109x | 1.08 → 0.78 ms | 2.7% → 1.9% |
| 200 and 1,000, choosing routes | 53x → 52x → 86x | 1.29 → 1.00 ms | 3.1% → 2.2% |
| 200 and 2,500 (jammed) | 270x → 245x → 334x | 0.41 → 0.29 ms | 1.2% → 1.1% |
| 400 and 2,000 | 28x → 27x → 50x | 2.7 → 1.6 ms | 5.0% → 3.4% |
| 800 and 4,000 | 15x → 14x → 26x | 4.5 → 3.4 ms | 8.6% → 5.7% |
| 1,600 and 8,000 | 6.9x → 6.5x → 13x | 9.3 → 6.4 ms | 18% → 9.6% |

- **0.28 costs about 5% of server speed** over 0.27. Trains also earn 5 to 7% more in these worlds, so they are not doing quite the same work.
- **0.27 was already much slower than 0.6** (15x against 27x at 800 towns). Most of the time went on two things: working out fuel on hills, and counting every train and signal for the milestones each time a train unloaded.
- **The fixes change no results.** A saved 800-town world run on for two minutes came out byte for byte the same, events included.
- **Sent to each player:** about 10% more in 0.28 than 0.27 (1.14 MB a second against 1.01 at 1,600 towns), as towns have new houses to describe. Not changed.
- **Longest single step:** with 1,600 towns, 19 ms in 0.27, 62 ms in 0.28 and 51 ms fixed. It is the once-a-minute step when hundreds of towns build a house at once, which these made-up worlds do and real ones mostly won't.

### What was fixed

- `hills.ts`: the fuel rate of each piece of a sloped path is worked out once.
- `sim.ts` and `track.ts`: trains, signals and decorations are counted as they come and go, and finished milestones are looked up in a set.
- `growth.ts`: the plot for a new house is found without sorting every square round the town.
- `trains.ts` (screen): the busy-track record fades once a second, not every frame (about 0.35 ms a frame on a big map).

### Picture

1920 by 1080 at High quality, 100 towns and 500 trains with 400 decorations round one town. Frames a second, the middle of three runs.

| View | 0.27 | 0.28, same scene | Fixed, same scene | Fixed, new decorations and grown towns |
| --- | --- | --- | --- | --- |
| Town, day | 110 | 112 | 109 | 111 |
| Town, night | 122 | 143 | 118 | 121 |
| Zoomed out, day | 193 | 191 | 196 | 167 |
| Zoomed out, night | 154 | 152 | 159 | 145 |
| Whole map, day | 159 | 158 | 178 | 153 |
| Whole map, night | 133 | 131 | 141 | 145 |

- **No slowdown from 0.28 worth fixing.** Readings for the same build swung by 20% or more between runs (the night town view ran from 115 to 165), so only larger differences mean anything.
- **All views stayed well over 60.** All builds, 0.27 included, have regular frames of about 22 ms. The cause was not found.

### Long games

Eight hours of game, 100 towns and 500 trains.

| | 0.27 | 0.28 |
| --- | --- | --- |
| Save size | 3.5 MB | 4.1 MB |
| Memory used by the world | 18 MB | 21 to 24 MB |

Most of the extra is the new houses. The history behind the charts was 20 KB after 8 hours, and can reach about 115 KB after 100 hours with every good.

---

## Version 0.6 against 0.3

Both were run again, one after the other. The server code in 0.8 is the same as in 0.6.

| Towns and trains | Flat-out speed | Slowest 1% of steps | Main thread used at normal speed |
| --- | --- | --- | --- |
| 24 and 120 | 1,166x → 1,118x | 0.16 → 0.18 ms | 0.4% → 0.4% |
| 100 and 500 | 328x → 302x | 0.37 → 0.40 ms | 0.9% → 1.0% |
| 200 and 1,000 | 173x → 165x | 0.54 → 0.56 ms | 1.4% → 1.6% |
| 200 and 1,000, choosing routes | 111x → 100x | 0.92 → 1.07 ms | 2.2% → 2.3% |
| 200 and 2,500 (jammed) | 450x → 376x | 0.23 → 0.35 ms | 0.8% → 1.0% |
| 400 and 2,000 | 81x → 62x | 0.95 → 1.35 ms | 2.7% → 3.0% |
| 800 and 4,000 | 39x → 27x | 1.9 → 2.9 ms | 4.7% → 6.6% |
| 1,600 and 8,000 | 15x → 9.8x | 5.3 → 7.5 ms | 10% → 13% |

- **Large maps got about a third slower.** Since places can share a name, a train setting off for a town looks at every other train to see which places are taken (`Sim.taken`). It does this even for towns, where nothing can be taken.
- **A fix tried on a separate copy** only looks when a siding, yard or fuel stop is among the choices. The 800-town game alone went from 28x to 52x, and trains earned exactly the same.
- **Players are sent the same amount.** A routine left open on every screen added under 0.05 KB a second for each player. The time of day and weather add nothing from the server.
- **Unchanged:** money earned, trains moving, rerouting, the 0.2 seconds for a route, memory, autosave and joining.
- **Not covered:** these worlds have no sidings, yards, fuel stops or places sharing a name.

### Worth fixing next

1. **`Sim.taken`**, as above.
2. **Autosave.** 300 ms at 1,600 towns.
3. **Route threads.** They still take no load off the main thread.

---

## Version 0.3 against the version before it

Both versions were run again, one after the other, with the same benchmark.

| Towns and trains | Flat-out speed | Slowest 1% of steps | Main thread used at normal speed |
| --- | --- | --- | --- |
| 24 and 120 | 1,260x → 1,202x | 0.17 → 0.16 ms | 0.4% → 0.4% |
| 100 and 500 | 324x → 392x | 0.39 → 0.29 ms | 0.9% → 0.9% |
| 200 and 1,000 | 143x → 184x | 0.74 → 0.51 ms | 1.5% → 1.5% |
| 200 and 1,000, choosing routes | 104x → 117x | 1.04 → 0.92 ms | 2.5% → 2.5% |
| 200 and 2,500 (jammed) | 620x → 472x | 0.33 → 0.24 ms | 0.7% → 0.8% |
| 400 and 2,000 | 60x → 91x | 1.8 → 0.9 ms | 3% → 2.5% |
| 800 and 4,000 | 20x → 40x | 5.3 → 2.1 ms | 8% → 4% |
| 1,600 and 8,000 | 5.9x → 17x | 12.4 → 5.6 ms | 21% → 8% |

- **Listing busy blocks is gone.** It was 59% of the time at 1,600 towns.
- **Trains fare the same in these worlds.** Over 5 minutes of game, money earned was within 4% and the share of trains moving within 1 point. They have no second way round.
- **Routes arrive in the usual 0.2 seconds.** No search took longer, so the new waiting for a slow one was never used.
- **The jammed world got slower.** Waiting trains now look for another way (18,000 looks in 5 minutes, none taken). It is still far faster than needed.
- **Route threads didn't help here.** The main thread was as busy with 3 as with none, and they used more processor in total, about double on the two largest worlds.
- **Unchanged:** memory, autosave, joining and track edits.

### Rerouting

Four trains on a line with a second way round one part of it. The main way is blocked, then clear for 60 seconds, for an hour of game.

| Blocked for | Trains moving | Money earned | Longest wait at a signal |
| --- | --- | --- | --- |
| 60 seconds | 42% → 43% | 11,508 → 11,470 | 38 → 34 s |
| 300 seconds | 18% → 43% | 6,898 → 11,469 | 294 → 34 s |

### Where the time goes now, at 1,600 towns

Routines 19%, signals and blocks 16%, planning motion 14%, updates for players 19% (with JSON), finding routes 11%, event queue 11%, the rest 11%.

### Worth fixing after 0.3

1. **Finding a town by name.** `placeNamed` looks through every town each time a train sets off. It is the dearest single line at 1,600 towns, about 10%.
2. **Autosave.** Still 250 ms at 1,600 towns.
3. **Route threads.** Try without them by default.
4. **Jammed trains.** They could look for another way less often.

---

# Earlier results, before version 0.3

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
