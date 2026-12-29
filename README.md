# Paper Trains

Lay track across a kitchen table, give every train a routine, and earn new sheets of paper to build on. It runs in a browser, alone or with friends. The design is in [docs](docs).

**[Play it in your browser](https://digitalethosglobalgaming.github.io/paper-trains/)**, on your own. Every push to `main` updates that page. It has no server for friends, and because it is https it can only join one that has a secure (`wss://`) address, such as through a tunnel. To play together at home, run it yourself as below.

To run it yourself you need [Node](https://nodejs.org) 22.18 or newer.

```
npm install
npm start
```

Then open http://localhost:8790 and choose **New world**. The first steps are shown as you go.

## Keys worth knowing

Trains only go forwards, so give every line a loop to come back by. `R` turns whatever you're placing and `Shift+R` turns it back. With track in hand, `R` and `F` raise and lower it. `T` picks the next kind of structure or signal, and `N` opens research. Change any of them in **Settings, Keys**.

## Playing alone

Your world runs on your own computer, through the same server that friends would join. It's kept in the browser and saved every 30 seconds and when you leave. **Menu, Save to a file** makes a copy.

**Settings, Playing** changes how many steps a second it runs at. Trains go just as fast and earn just as much at any setting.

## Playing together

`npm start` is also the server for friends. It prints the addresses to open, and anyone on your network who opens one can choose **Join**. The world keeps running while everyone is away, and is saved on your computer in `saves/world.json`, with the copy before it in `world.json.bak`. Stop it with Ctrl+C, which saves first.

Any number can join. Up to four is what the game is tuned and tested for.

To let people in from outside your home, forward the port on your router or use a tunnel, and set a password.

To put a world you started alone on the server, save it to a file and start with `npm run server -- --save that-file.json`. The first person to join gets your railway, so join before you share the address.

Options go after `--`, for example `npm run server -- --tick 60 --password biscuit`:

| Option | Usual | What it does |
| --- | --- | --- |
| `--tick` | 30 | Steps a second, 5 to 120 |
| `--port` | 8790 | Port to listen on |
| `--host` | 0.0.0.0 | Use 127.0.0.1 to keep it to this computer |
| `--save` | saves/world.json | Where the world is kept |
| `--name` | Our world | What it's called |
| `--seed` | any | Which table a new world gets |
| `--password` | none | Asked of everyone who joins. `PAPER_TRAINS_PASSWORD` works too |
| `--players` | 0 | Most at once, 0 for no limit |
| `--autosave` | 60 | Seconds between saves |
| `--sleep` | off | Stands still while nobody is there |
| `--threads` | up to 3 | Threads for finding routes |
| `--cheats` | off | Money and everything unlocked, for testing |

`npm run server` doesn't rebuild the page, so run `npm start` or `npm run build` once first, and again after changing the code.

## Changing it

`npm run dev` opens the game at http://localhost:5173 and reloads as you edit.

| Command | What it checks |
| --- | --- |
| `npm run check` | Types and tests, in a few seconds |
| `npm run test:browser` | Plays it in Chrome: alone, then two people through a server restart |
| `node tools/crowd.ts --players 4 --lag 100 --tick 30` | Many people building on a slow connection, and whether every screen ends up the same |
| `npm run balance` | A robot plays the opening and prints when each thing happens |
| `npm run scale` | 200 towns and 2,500 trains |

Add `?lag=150` to the address to feel a slow connection, `?cheats` for a cheat button in your own worlds, and `?test` for `window.g` in the console.

[AGENTS.md](AGENTS.md) says how the code fits together. [DECISIONS.md](DECISIONS.md) lists the choices made while building it.

The fonts are Lilita One and Nunito, both under the SIL Open Font License.
