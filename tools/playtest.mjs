/** Plays the built game in a real browser: alone, then two screens on one server, then the server stops and comes back.
 *  Needs Chrome or Edge. Set CHROME to its path if it isn't found. Run with: npm run test:browser */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const spots = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'];
const chrome = spots.find(p => p && existsSync(p));
if (!chrome) { console.error('No browser found. Set CHROME to where Chrome is.'); process.exit(1); }
const port = 8797, save = join(mkdtempSync(join(tmpdir(), 'paper-trains-')), 'world.json'), errors = [];
const root = join(import.meta.dirname, '..');
const bun = join(root, 'node_modules/bun/bin/bun.exe');
const serve = async () => {
  const s = spawn(bun, ['src/server/main.ts', '--port', String(port), '--host', '127.0.0.1', '--seed', '1', '--cheats', '--save', save], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 80; i++) { try { await fetch(`http://127.0.0.1:${port}/status`); return s; } catch { await new Promise(r => setTimeout(r, 100)); } }
  throw new Error('The server did not start');
};
let server = await serve();
const browsers = [];
const screen = async (name, query) => {
  const b = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
  browsers.push(b);
  const c = await b.newContext({ viewport: { width: 1100, height: 700 } });
  await c.addInitScript(() => { localStorage['paper-trains.settings'] ??= '{"graphics":"low"}'; });
  const p = await c.newPage();
  p.setDefaultTimeout(40000);
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await p.goto(`http://127.0.0.1:${port}/?test&plain${query}`);
  return p;
};
const until = async (p, what, f, arg) => { try { await p.waitForFunction(f, arg, { timeout: 40000, polling: 200 }); console.log(`ok  ${what}`); } catch { await p.screenshot({ path: join(tmpdir(), 'paper-trains-fail.png') }).catch(() => {}); throw new Error(`Never happened: ${what}`); } };
const ready = async p => { await p.waitForSelector('.tray'); await p.evaluate(() => { g.s.most = 0.4; }); };
const draw = async (p, y) => { await p.evaluate(() => { g.s.view.halt(); g.s.view.x = g.s.view.cx = 34; g.s.view.z = g.s.view.cz = 32; g.s.view.far = g.s.view.cfar = 44; }); await p.keyboard.press('Digit1'); await p.mouse.move(330, y); await p.waitForTimeout(200); await p.mouse.down(); await p.mouse.move(560, y + 20, { steps: 5 }); await p.waitForTimeout(400); await p.mouse.up(); await p.keyboard.press('Escape'); };

let code = 0;
try {
  const alone = async () => {
    const p = await screen('alone', '&cheats');
    await p.click('text=New world'); await p.click('text=Unfold it'); await ready(p);
    const n = await p.evaluate(() => g.w.track.edges.size), m = await p.evaluate(() => g.w.money);
    await draw(p, 330);
    await until(p, 'alone: track laid with the mouse', ([n, m]) => g.w.track.edges.size > n && g.w.money < m, [n, m]);
    await p.keyboard.press('Control+z');
    await until(p, 'alone: and taken back', n => g.w.track.edges.size === n, n);
  };
  const together = async () => {
    const [a, b] = await Promise.all(['Ann', 'Ben'].map(async n => { const p = await screen(n, `&lag=100&join=127.0.0.1:${port}`); await ready(p); return p; }));
    await until(a, 'together: both are here', () => [...g.w.players.values()].filter(p => p.online).length === 2);
    const n = await b.evaluate(() => g.w.track.edges.size);
    await draw(a, 220);
    await until(b, 'together: one sees the other build', n => g.w.track.edges.size > n, n);
    await a.waitForTimeout(13000);
    await until(a, 'together: still joined after a while', () => [...g.w.players.values()].filter(p => p.online).length === 2 && !g.game.hud.blocked);
    const had = await b.evaluate(() => g.w.track.edges.size);
    const gone = new Promise(r => server.on('exit', r)); server.kill('SIGTERM'); await gone;
    server = await serve();
    for (const p of [a, b]) await until(p, 'together: back after the server restarted', n => g.w.me && g.w.track.edges.size === n && [...g.w.players.values()].filter(p => p.online).length === 2, had);
  };
  await Promise.all([alone(), together()]);
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('All good');
} catch (e) { console.error(e.message, errors.join('\n')); code = 1; }
await Promise.all(browsers.map(b => b.close()));
server.kill('SIGTERM');
process.exit(code);
