# How it fits together

- `src/sim` is the whole game with no screen, clock or network. `Sim.command` is the only way anything changes. Numbers to tune are in `data.ts`.
- `src/server/room.ts` runs a `Sim` and tells screens what changed. `worker.ts` hosts it in the page for one player, and `main.ts` hosts it in Node. Both run the same room.
- `src/net/protocol.ts` is every message.
- `src/client/state/world.ts` is a screen's copy. It applies its own building at once with the same rules, and undoes it if the server says no.
- `src/client/render` draws with three.js. `src/client/ui` is plain HTML over the top. `src/client/audio` makes every sound in code.
- `src/client/feel.ts` is the one place that decides how strongly the game answers something.

## Rules

- Trains aren't sent every step. The server sends a plan (`Motion` in `sim/motion.ts`): where, how fast, and where it must stop. Both sides work out the position from the time, so movement is smooth at any tick rate. Never tie speed, income or fuel to steps.
- The same seed and commands must always give the same world. No `Math.random` or clock in `src/sim`.
- Screens draw a moment behind the server (`state/playhead.ts`). Correct a train along its rails, never by jumping.
- Rules that decide whether something can be built live in `sim/rules.ts`, so the ghost under the pointer and the server always agree.
- The server never trusts a message: `protocol.ts` checks its shape and `Sim.command` checks who owns what.
- New effects go through `feel.play` with a size, come back to rest, and respect the Comfort settings.
- Node runs the TypeScript as it is, so no enums, namespaces or constructor properties, and imports end in `.ts`.
