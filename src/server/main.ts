/// <reference types="bun-types" />
/** A server anyone can run: it serves the game's page, runs one world, and keeps it in a file. It runs on Bun. */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, copyFileSync, statSync } from 'node:fs';
import { availableParallelism, networkInterfaces } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import type { ServerWebSocket } from 'bun';
import type { ToServer } from '../net/protocol.ts';
import { Room, type Conn, type SaveFile } from './room.ts';
import { pool } from './threads.ts';

/** Built into one file by tools/package.ts, with the page inside it. */
const packed = typeof PACKED !== 'undefined';
declare const PACKED: boolean | undefined;
/** Started by double clicking, the window would vanish with the reason still on it. */
function give(why: unknown): never {
  console.error(why);
  if (packed && process.stdin.isTTY) prompt('Press Enter to close');
  process.exit(1);
}
const HELP = `Paper Trains server

  paper-trains-server [options]      or, from the source: npm run server -- [options]

  --port 8790        Port to listen on
  --host 0.0.0.0     Address to listen on. 127.0.0.1 keeps it to this computer
  --tick 30          Steps a second, 5 to 120. It changes how quickly orders are heard, never how fast trains run
  --save FILE        Where the world is kept (default saves/world.json, beside the server file). A world saved from the game works too
  --name NAME        What the world is called
  --seed N           Seed for a new world
  --password WORD    Ask players for this
  --players 0        Most players at once. 0 is no limit. Up to 4 is what the game is tuned for
  --threads N        Threads for finding routes (default: up to 3, 0 for none)
  --autosave 60      Seconds between saves
  --sleep            Stand still while nobody is connected. Without it trains keep running
  --cheats           Allow the cheat menu, for testing
  --no-open          Don't open the game in a browser here
`;
const { values: v } = parseArgs({
  options: {
    port: { type: 'string', default: process.env.PORT ?? '8790' }, host: { type: 'string', default: '0.0.0.0' }, tick: { type: 'string', default: '30' }, save: { type: 'string' },
    name: { type: 'string' }, seed: { type: 'string' }, password: { type: 'string', default: process.env.PAPER_TRAINS_PASSWORD }, players: { type: 'string', default: '0' }, threads: { type: 'string' },
    autosave: { type: 'string', default: '60' }, sleep: { type: 'boolean' }, cheats: { type: 'boolean' }, 'no-open': { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  },
});
if (v.help) { console.log(HELP); process.exit(0); }
const number = (name: string, s: string, lo: number, hi: number) => { const n = Number(s); if (!(n >= lo && n <= hi)) give(`--${name} must be from ${lo} to ${hi}`); return n; };
const hz = number('tick', v.tick!, 5, 120), port = number('port', v.port!, 0, 65535);
const threads = v.threads === undefined ? Math.min(3, Math.max(0, availableParallelism() - 1)) : number('threads', v.threads, 0, 32);
const file = v.save ? resolve(v.save) : resolve(packed ? dirname(process.execPath) : '.', 'saves/world.json');
let save: SaveFile | undefined;
if (existsSync(file)) {
  try { save = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { give(`${file} can't be read (${e}). An older copy may be beside it, ending in .bak`); }
}
const room = new Room({
  hz, world: v.name ?? save?.world ?? 'Our world', cheats: v.cheats, password: v.password || undefined, most: number('players', v.players!, 0, 10000),
  rests: v.sleep, seed: v.seed === undefined ? Math.floor(Math.random() * 1e6) : Number(v.seed), planner: threads ? pool(threads) : undefined,
}, save);

function store() {
  mkdirSync(dirname(file), { recursive: true });
  // Written beside the old one and swapped in, so a crash half way never costs the world.
  writeFileSync(file + '.new', JSON.stringify(room.save()));
  if (existsSync(file)) copyFileSync(file, file + '.bak');
  renameSync(file + '.new', file);
}

// In the server file the page is packed alongside the program. From the source it's wherever the last build put it.
const root = packed ? join(import.meta.dir, 'dist') : resolve(import.meta.dir, '../../dist');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.svg': 'image/svg+xml' };
function decodeSafe(s: string) { try { return decodeURIComponent(s); } catch { return '/404'; } }
const small = new Map<string, { at: number; bytes: Uint8Array<ArrayBuffer> }>();
async function page(q: Request): Promise<Response> {
  const path = decodeSafe(new URL(q.url).pathname);
  if (path === '/status') return Response.json({ world: room.options.world, people: room.people, tick: room.hz, trains: room.sim.trains.size, slowest: +room.slowest.toFixed(2), dropped: +room.dropped.toFixed(1) });
  const at = normalize(join(root, path === '/' ? 'index.html' : path));
  if (!at.startsWith(root + sep) || !existsSync(at) || !statSync(at).isFile()) return new Response(path === '/' ? 'The game hasn’t been built yet. Run: npm run build' : 'Not here', { status: 404 });
  const ext = extname(at);
  const headers: Record<string, string> = { 'content-type': TYPES[ext] ?? 'application/octet-stream', 'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' };
  if (['.js', '.css', '.html', '.glb'].includes(ext) && /\bgzip\b/.test(q.headers.get('accept-encoding') ?? '')) {
    const changed = statSync(at).mtimeMs;
    let z = small.get(at);
    if (z?.at !== changed) small.set(at, (z = { at: changed, bytes: Bun.gzipSync(readFileSync(at)) }));
    return new Response(z.bytes, { headers: { ...headers, 'content-encoding': 'gzip' } });
  }
  return new Response(readFileSync(at), { headers });
}

type Socket = ServerWebSocket<{ conn?: Conn }>;
function connect(ws: Socket): Conn {
  return {
    send(_m, text) {
      if (ws.readyState !== 1) return;
      // Someone who can't keep up is let go, and can join again with a fresh picture.
      if (ws.getBufferedAmount() > 8e6) return ws.terminate();
      const t = text();
      ws.send(t, t.length > 512);
    },
    close: () => ws.close(),
  };
}
function listen() {
  try {
    return Bun.serve<{ conn?: Conn }>({
      port, hostname: v.host,
      fetch(q, server) {
        if (new URL(q.url).pathname !== '/play') return page(q);
        return server.upgrade(q, { data: {} }) ? undefined : new Response('This is where the game connects', { status: 426 });
      },
      websocket: {
        maxPayloadLength: 256 * 1024, perMessageDeflate: true, backpressureLimit: 16e6,
        // Pings go out by themselves, and someone who stops answering is let go.
        idleTimeout: 30,
        open(ws) { ws.data.conn = connect(ws); },
        message(ws, d) { try { room.receive(ws.data.conn!, JSON.parse(String(d)) as ToServer); } catch (e) { if (!(e instanceof SyntaxError)) console.error(e); ws.close(); } },
        close(ws) { room.leave(ws.data.conn!); },
      },
    });
  } catch (e) {
    return give((e as { code?: string }).code === 'EADDRINUSE' ? `Port ${port} is taken. Try --port ${port + 1}` : e);
  }
}
const server = listen(), p = server.port!;
console.log(`${room.options.world}: ${save ? 'carrying on' : 'a new world'}, ${hz} steps a second, ${threads} route threads. Kept in ${file}`);
console.log(`  On this computer:  http://localhost:${p}`);
if (v.host === '0.0.0.0') for (const l of Object.values(networkInterfaces()).flat()) if (l && l.family === 'IPv4' && !l.internal) console.log(`  On your network:   http://${l.address}:${p}`);
if (packed) {
  console.log('Close this window, or press Ctrl+C, to stop. The world is saved first.');
  // Running the file is all it takes, so the game comes up by itself.
  if (!v['no-open'] && process.stdout.isTTY) {
    const url = `http://localhost:${p}`, opener = process.platform === 'win32' ? ['cmd', '/c', 'start', '', url] : process.platform === 'darwin' ? ['open', url] : ['xdg-open', url];
    try { Bun.spawn(opener, { stdio: ['ignore', 'ignore', 'ignore'] }).unref(); } catch { /* No browser to open. The address is above. */ }
  }
}
const beat = () => { room.advance(performance.now()); setTimeout(beat, Math.max(1, 400 / hz)); };
beat();
setInterval(store, number('autosave', v.autosave!, 5, 3600) * 1000);
let ending = false;
const end = () => { if (ending) return; ending = true; store(); console.log('Saved.'); process.exit(0); };
process.on('SIGINT', end);
process.on('SIGTERM', end);
// Closing the window.
process.on('SIGHUP', end);
