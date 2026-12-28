/** A server anyone can run: it serves the game's page, runs one world, and keeps it in a file. */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, copyFileSync, statSync, createReadStream } from 'node:fs';
import { availableParallelism, networkInterfaces } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createGzip } from 'node:zlib';
import { WebSocketServer, type WebSocket } from 'ws';
import type { ToServer } from '../net/protocol.ts';
import { Room, type Conn, type SaveFile } from './room.ts';
import { pool } from './threads.ts';

const HELP = `Paper Trains server

  npm run server -- [options]

  --port 8790        Port to listen on
  --host 0.0.0.0     Address to listen on. 127.0.0.1 keeps it to this computer
  --tick 30          Steps a second, 5 to 120. It changes how quickly orders are heard, never how fast trains run
  --save FILE        Where the world is kept (default saves/world.json). A world saved from the game works too
  --name NAME        What the world is called
  --seed N           Seed for a new world
  --password WORD    Ask players for this
  --players 0        Most players at once. 0 is no limit. Up to 4 is what the game is tuned for
  --threads N        Threads for finding routes (default: up to 3, 0 for none)
  --autosave 60      Seconds between saves
  --sleep            Stand still while nobody is connected. Without it trains keep running
  --cheats           Allow the cheat menu, for testing
`;
const { values: v } = parseArgs({
  options: {
    port: { type: 'string', default: process.env.PORT ?? '8790' }, host: { type: 'string', default: '0.0.0.0' }, tick: { type: 'string', default: '30' }, save: { type: 'string', default: 'saves/world.json' },
    name: { type: 'string' }, seed: { type: 'string' }, password: { type: 'string', default: process.env.PAPER_TRAINS_PASSWORD }, players: { type: 'string', default: '0' }, threads: { type: 'string' },
    autosave: { type: 'string', default: '60' }, sleep: { type: 'boolean' }, cheats: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  },
});
if (v.help) { console.log(HELP); process.exit(0); }
const number = (name: string, s: string, lo: number, hi: number) => { const n = Number(s); if (!(n >= lo && n <= hi)) { console.error(`--${name} must be from ${lo} to ${hi}`); process.exit(1); } return n; };
const hz = number('tick', v.tick!, 5, 120), port = number('port', v.port!, 0, 65535);
const threads = v.threads === undefined ? Math.min(3, Math.max(0, availableParallelism() - 1)) : number('threads', v.threads, 0, 32);
const file = resolve(v.save!);
let save: SaveFile | undefined;
if (existsSync(file)) {
  try { save = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { console.error(`${file} can't be read (${e}). An older copy may be beside it, ending in .bak`); process.exit(1); }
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

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../dist');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.svg': 'image/svg+xml' };
const http = createServer((q, r) => {
  const path = decodeSafe(new URL(q.url ?? '/', 'http://x').pathname);
  if (path === '/status') { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ world: room.options.world, people: room.people, tick: room.hz, trains: room.sim.trains.size, slowest: +room.slowest.toFixed(2), dropped: +room.dropped.toFixed(1) })); return; }
  const at = normalize(join(root, path === '/' ? 'index.html' : path));
  if (!at.startsWith(root + sep) || !existsSync(at) || !statSync(at).isFile()) {
    r.statusCode = 404;
    r.end(path === '/' ? 'The game hasn’t been built yet. Run: npm run build' : 'Not here');
    return;
  }
  const ext = extname(at);
  r.setHeader('content-type', TYPES[ext] ?? 'application/octet-stream');
  r.setHeader('cache-control', path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
  if (['.js', '.css', '.html', '.glb'].includes(ext) && /\bgzip\b/.test(String(q.headers['accept-encoding']))) { r.setHeader('content-encoding', 'gzip'); createReadStream(at).pipe(createGzip()).pipe(r); } else createReadStream(at).pipe(r);
});
function decodeSafe(s: string) { try { return decodeURIComponent(s); } catch { return '/404'; } }

const wss = new WebSocketServer({ server: http, path: '/play', maxPayload: 256 * 1024, perMessageDeflate: { threshold: 512 } });
wss.on('connection', (ws: WebSocket) => {
  const conn: Conn = {
    send(_m, text) {
      if (ws.readyState !== ws.OPEN) return;
      // Someone who can't keep up is let go, and can join again with a fresh picture.
      if (ws.bufferedAmount > 8e6) return ws.terminate();
      ws.send(text());
    },
    close: () => ws.close(),
  };
  let alive = true;
  const beat = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping(); }, 15000);
  ws.on('pong', () => { alive = true; });
  ws.on('message', d => { try { room.receive(conn, JSON.parse(String(d)) as ToServer); } catch (e) { if (!(e instanceof SyntaxError)) console.error(e); ws.close(); } });
  ws.on('close', () => { clearInterval(beat); room.leave(conn); });
  ws.on('error', () => ws.terminate());
});
http.on('error', (e: NodeJS.ErrnoException) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is taken. Try --port ${port + 1}` : e); process.exit(1); });
http.listen(port, v.host, () => {
  const p = (http.address() as { port: number }).port;
  console.log(`${room.options.world}: ${save ? 'carrying on' : 'a new world'}, ${hz} steps a second, ${threads} route threads. Kept in ${file}`);
  console.log(`  On this computer:  http://localhost:${p}`);
  if (v.host === '0.0.0.0') for (const l of Object.values(networkInterfaces()).flat()) if (l && l.family === 'IPv4' && !l.internal) console.log(`  On your network:   http://${l.address}:${p}`);
});
const beat = () => { room.advance(performance.now()); setTimeout(beat, Math.max(1, 400 / hz)); };
beat();
setInterval(store, number('autosave', v.autosave!, 5, 3600) * 1000);
let ending = false;
const end = () => { if (ending) return; ending = true; store(); console.log('Saved.'); process.exit(0); };
process.on('SIGINT', end);
process.on('SIGTERM', end);
