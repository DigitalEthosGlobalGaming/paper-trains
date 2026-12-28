# Scale

**Targets:** 200 towns, 2,500 trains, two or more players, running in real time and still easy to read. The designer asks for routine logic spread across multiple threads, queues for routines, smart pathfinding and optimised train movement.

This is guidance that fits any engine.

## Shape of the simulation

- Keep the simulation separate from drawing, with one authority (the host). Screens only show it.
- Use a fixed time step, and make the same inputs give the same result. It helps with bugs, saves and multiplayer.
- **Sleep by default.** A train waiting, a full industry or a quiet signal costs nothing until an event wakes it.
- **Routines are event-driven.** Keep a queue of trains that need to think (arrived, block freed, timer, level crossed). Work through it with a time budget each step.
- **Movement is arithmetic, not physics.** A train is a segment, a position along it and a speed. Work out when it reaches the next signal or stop and schedule that, without nudging it every step. Wagons trail along the engine's path.

## Track and pathfinding

- Treat the track as a graph of **segments** between junctions and signals, not as squares. Cache each segment's length and cost.
- Cache routes between places, and remember that a route doesn't exist. Invalidate only what a track change touches.
- Make busy or occupied segments cost more, so trains spread over parallel lines.
- Queue repathing and limit how many happen per step, so one track edit can't freeze the game.
- `closest()`, `most_waiting()` and `most_wanted()` should read indexes kept per good, not scan every town.

## Threads

- Decisions that only read the world (routine evaluation, path searches) can run in parallel against a snapshot.
- Apply the results in a fixed order, so two trains never reserve one block and results don't depend on thread timing.
- Separate track networks that don't touch can be stepped independently.
- Measure first. Work limited by memory often gains nothing from more threads.

## Drawing and multiplayer

- Draw repeated things in batches, with simpler models further away and flat tokens at full zoom-out.
- Animate only what is on screen.
- Send players changes, not the whole world, and let their screens predict train motion between updates.

## Prove it early

Build a generator that lays out a world with 200 towns and 2,500 trains, and a headless run that can go faster than real time. Run it from the start and watch the time per step. Players never get a speed-up; development tools may.

## Where these ideas come from

- [Factorio Friday Facts #421](https://direct.factorio.com/blog/post/fff-421): idle machines switched off, far fewer updates for moving robots with their motion predicted for drawing, read-only logic run in parallel, and a multithreading attempt that failed because memory was the limit.
- [Factorio Friday Facts #121](https://direct.factorio.com/blog/post/fff-121): reusing cached paths and caching "unreachable". It was written about enemy pathfinding, not trains.
- [Factorio Friday Facts #395](https://direct.factorio.com/blog/post/fff-395) and [#389](https://direct.factorio.com/blog/post/fff-389): train schedule interrupts and groups, useful prior art for routines.
- [OpenTTD's pathfinder notes](https://wiki.openttd.org/en/Archive/Manual/Yet%20Another%20Pathfinder): caching track segments and only branching at places that matter.

The designer also suggested studying shapez 2's development logs. The one tried couldn't be read, so nothing here comes from them. They are worth a look.
