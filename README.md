# Paper Trains

Lay track across a kitchen table, give every train a routine, and earn new sheets of paper to build on. It runs in a browser, alone or with friends. The design is in [docs](docs).

**[Play it in your browser](https://digitalethosglobalgaming.github.io/paper-trains/)**, on your own. Every push to `main` updates that page. Friends can play together there with a code. Because it is https, it can only join a server that has a secure (`wss://`) address, such as through a tunnel.

To run it yourself you need [Node](https://nodejs.org) 22.18 or newer.

```
npm install
npm start
```

Then open http://localhost:8790 and choose **New world**. The first steps are shown as you go.

## Keys worth knowing

Trains only go forwards, so give every line a loop to come back by, and hold `Shift` while dragging to keep new track off what's already there. `R` turns whatever you're placing and `Shift+R` turns it back. With track in hand, `R` and `F` raise and lower it. `T` picks the next kind of structure or signal, `N` opens research and `6` picks decorations. Change any of them in **Settings, Keys**.

## Playing alone

Your world runs on your own computer, through the same server that friends would join. It's kept in the browser and saved every 30 seconds and when you leave. **Menu, Save to a file** makes a copy.

**Settings, Playing** changes how many steps a second it runs at. Trains go just as fast and earn just as much at any setting.

## Playing together

There are two ways. Neither needs an account.

**From your browser.** Open a world, choose **Menu, Invite friends, Open to friends**, and send your friends the code or link. They choose **Join a friend**. The world lives in your browser, so keep the tab open while they play. It can be in the background on a computer, but a phone may put it to sleep.

Public [Nostr](https://nostr.com) relays introduce the browsers to each other, using the [Trystero](https://trystero.dev) library, and Google's and Cloudflare's STUN servers tell each browser its own internet address. Those services can see your IP address and that something connected. The introductions are encrypted with the code, and the game itself goes straight between players, who can see each other's IP addresses. Some networks (often mobile or work ones) don't allow a direct connection. Then a player goes through another friend in the world who can reach the host. With nobody to go through, use a server, or set up the small [Cloudflare helper](cloudflare/README.md), which adds a TURN relay.

**With a server.** It keeps running while everyone is away. Run the server file for your computer and it opens the game, or `npm start` from the source. It prints the addresses to open, and anyone on your network who opens one can choose **Join**. The world is saved in `saves/world.json` (beside the server file), with the copy before it in `world.json.bak`. Stop it with Ctrl+C, which saves first.

`npm run package` builds the server file for this computer into `release/`, and `npm run package -- all` builds Windows, Linux and macOS ones. They aren't signed, so Windows and macOS will warn before running one.

Any number can join. Up to four is what the game is tuned and tested for.

To let people in from outside your home, forward the port on your router or use a tunnel, and set a password.

To put a world you started alone on the server, save it to a file and start the server with `--save that-file.json`. The first person to join gets your railway, so join before you share the address.

The server file takes these options. From the source they go after `--`, for example `npm run server -- --tick 60 --password biscuit`:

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
| `--no-open` | | Stops the server file opening a browser |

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
