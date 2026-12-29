import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-900.css';
import './ui/css/base.css';
import './ui/css/skins.css';
import './ui/css/game.css';
import { Backdrop } from './demo.ts';
import { codeIn, newCode } from '../net/code.ts';
import { PROTOCOL, type ToClient } from '../net/protocol.ts';
import type { SaveFile } from '../server/room.ts';
import { Sound } from './audio/sound.ts';
import { Game, type Host } from './game.ts';
import { addressOf, slowed, socketLink, workerLink, type Link, type WorkerLink } from './net/link.ts';
import { canShare, hostTable, peerLink, type Hosting } from './net/peer.ts';
import { download, keep, newId, tokenFor, type Kept } from './saves.ts';
import { onSetting, setting } from './settings.ts';
import { World } from './state/world.ts';
import { button, div } from './ui/dom.ts';
import type { Share } from './ui/invite.ts';
import { takePictures } from './ui/icons.ts';
import { Menu, player } from './ui/menu.ts';

const ui = document.querySelector<HTMLElement>('#ui')!, stage = document.querySelector<HTMLElement>('#stage')!;
const sound = new Sound(), query = new URLSearchParams(location.search), lag = Number(query.get('lag')) || 0;
let game: Game | undefined, link: Link | undefined, mine: Kept | undefined, frame = 0, tries = 0, wanted: { address: string; password?: string } | undefined, saver = 0;

/** Every world gets its own canvas, so nothing of the last one lingers on the graphics card. */
function canvas() { const c = document.createElement('canvas'); c.id = 'board'; stage.replaceChildren(c); return c; }
function run() {
  let last = performance.now();
  const f = (t: number) => {
    frame = requestAnimationFrame(f);
    // Some screens refresh faster than anyone can see, and some browsers call twice for one picture.
    const dt = Math.min(0.1, (t - last) / 1000);
    if (dt < 0.0035) return;
    last = t;
    try { game!.update(dt); } catch (e) { cancelAnimationFrame(frame); console.error(e); game!.hud.cover('Something tore', div('note', 'The game hit a problem it couldn’t get past. Your world is safe.'), button('Reload', () => location.reload(), 'btn main')); void save(); }
  };
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(f);
}
function stop() { closeTable(); cancelAnimationFrame(frame); clearInterval(saver); game?.dispose(); game = undefined; link?.close(); link = undefined; stage.replaceChildren(); }

/** Joins a world over a link. Rejects with why if it's turned away before it starts. */
function join(l: Link, host: Host, hello: { token: string; password?: string }): Promise<void> {
  return new Promise((res, rej) => {
    const world = new World(l), me = player();
    let begun = false, over = false;
    const patience = host.local ? 0 : window.setTimeout(() => fail('Nobody answered'), l.patience ?? 12000);
    const fail = (why: string) => { if (over) return; over = true; clearTimeout(patience); if (!begun) { l.close(); rej(new Error(why)); } else if (link !== l) return; else if (host.local) game?.hud.cover(why, button('Reload', () => location.reload(), 'btn main')); else lost(why); };
    l.lost = fail;
    l.hear = (m: ToClient) => {
      if (m.k === 'refused') { if (over) return; l.lost = () => {};  if (begun) { wanted = undefined; game?.hud.cover(m.why, button('Back to the menu', () => void leave(), 'btn main')); } else fail(m.why); return; }
      if (over) return;
      world.hear(m);
      if (m.k !== 'welcome') return;
      begun = true; clearTimeout(patience);
      // Coming back after a lost connection carries on looking at the same place.
      const v = game && !host.local && game.host.address === host.address ? game.scene.view : undefined, spot = v && [v.x, v.z, v.far, v.yaw, v.tip];
      stop(); link = l;
      backdrop.stop();
      menu.hide();
      game = new Game(world, canvas(), host);
      ui.replaceChildren(game.root);
      if (import.meta.env.DEV || query.has('test')) (window as any).g = { w: world, s: game.scene, game, T: null };
      if (spot) { const n = game.scene.view; [n.x, n.z, n.far, n.yaw, n.tip] = spot; [n.cx, n.cz, n.cfar, n.cyaw, n.ctip] = spot; }
      run();
      res();
    };
    world.say({ k: 'hello', protocol: PROTOCOL, name: me.name, livery: me.livery, ...hello });
  });
}

// ---- Worlds on this computer
let answer: ((s: SaveFile) => void) | undefined;
const snapshot = () => new Promise<SaveFile>((res, rej) => { if (!game) return rej(new Error('No world')); answer = res; game.world.say({ k: 'save' }); setTimeout(() => rej(new Error('No answer')), 8000); });
async function save(): Promise<boolean> {
  if (!mine || !game) return false;
  const g = game, k = mine;
  try { const s = await snapshot(), w = g.world; Object.assign(k, { save: s, at: Date.now(), trains: w.trains.size, sheets: w.opened + 1, money: Math.round(w.me.money) }); return await keep({ ...k }); } catch (e) { console.error(e); return false; }
}
// ---- Letting friends in
let table: Hosting | undefined, own: WorkerLink | undefined, code: string | undefined, friendsCheat = false, awake: (() => void) | undefined;
function closeTable() { table?.close(); table = undefined; code = undefined; awake?.(); awake = undefined; }
const share: Share = {
  get code() { return code; },
  // A page on this computer only has an address that means something here.
  get link() { return code && !/^(localhost|127\.|\[::1\])/.test(location.host) ? `${location.origin}${location.pathname}?join=${code}` : undefined; },
  get cheats() { return friendsCheat; },
  async open() {
    const w = own, kept = mine;
    if (!w || !kept || table) return;
    // Each world keeps its code, so friends come back to their own railway with the same one.
    const c = (kept.code ??= newCode());
    const t = await hostTable(c, { hear: (g, m) => w.guest(g, m), gone: g => w.guest(g) });
    if (own !== w || table) return t.close();
    table = t; code = c;
    w.toGuest = (g, text) => t.send(g, text);
    // Asks the browser not to put the tab to sleep while others are playing in it.
    void navigator.locks?.request('paper-trains.hosting', () => new Promise<void>(res => { awake = res; }));
    void save();
  },
  close: closeTable,
  allowCheats(on) { friendsCheat = on; own?.send({ k: 'guests', cheats: on }); },
};
addEventListener('beforeunload', e => { if (code && [...game?.world.players.values() ?? []].filter(p => p.online).length > 1) e.preventDefault(); });
addEventListener('pagehide', () => table?.close());

async function alone(k: Partial<Kept> & { name: string; seed?: number; cheats?: boolean }) {
  mine = { id: k.id ?? newId(), code: k.code, name: k.name, at: Date.now(), hz: Number(setting<string>('hz')), trains: 0, sheets: 1, money: 0, save: k.save! };
  await pictures;
  const cores = navigator.hardwareConcurrency || 4;
  friendsCheat = false;
  const l = workerLink({ options: { hz: mine.hz, world: k.name, seed: k.seed, cheats: k.cheats ?? true, guestCheats: false }, save: k.save, threads: Math.max(1, Math.min(3, cores - 2)) });
  await join(lag ? slowed(l, lag) : l, { local: true, sound, leave, save, export: async () => download(k.name, await snapshot()), share: canShare() ? share : undefined }, { token: tokenFor('local') });
  own = l;
  game!.world.on('saved', s => { answer?.(s as SaveFile); answer = undefined; });
  saver = window.setInterval(() => void save(), 30000);
  void save();
}
onSetting(() => { const hz = Number(setting<string>('hz')); if (mine && game?.host.local && game.world.hz !== hz) game.world.say({ k: 'rate', hz }); });

// ---- Worlds on other computers
/** To a friend's browser, if what was typed is a code, or else to a server at an address. */
async function away(typed: string, password?: string) {
  const world = codeIn(typed);
  if (world && !canShare()) throw new Error('Codes only work from the game’s https page, or on localhost');
  const address = world ?? addressOf(typed), name = world ?? new URL(address).host;
  mine = undefined; own = undefined;
  await pictures;
  const l = world ? peerLink(world) : socketLink(address);
  await join(lag ? slowed(l, lag) : l, { local: false, address: name, sound, leave, save: async () => false, export: () => {} }, { token: tokenFor(name), password });
  wanted = { address: typed, password }; tries = 0;
}
/** Keeps trying to get back in, waiting a little longer each time. */
function lost(why: string) {
  if (!wanted) return;
  const w = wanted, wait = Math.min(15, 1.5 ** tries++);
  game?.hud.cover(`${why}. Trying again…`, button('Back to the menu', () => void leave(), 'btn'));
  setTimeout(async () => { if (wanted !== w) return; try { await away(w.address, w.password); } catch (e) { if (wanted === w) lost((e as Error).message); } }, wait * 1000);
}
async function leave() { wanted = undefined; cancelAnimationFrame(frame); if (mine) await save(); mine = undefined; own = undefined; stop(); ui.replaceChildren(menu.root); await menu.show(); backdrop.start(); }

const menu = new Menu({ alone, away });
const backdrop = new Backdrop(stage, live => menu.root.classList.toggle('live', live), fps => menu.rate(fps));
addEventListener('visibilitychange', () => { if (document.hidden) void save(); });
addEventListener('pagehide', () => void save());
ui.append(menu.root);
await Promise.all([document.fonts.load('20px "Lilita One"'), document.fonts.load('700 16px Nunito')]).catch(() => {});
// ?plain leaves out the little pictures, which are slow to draw without a graphics card.
const pictures = query.has('plain') ? Promise.resolve() : takePictures();
await Promise.race([pictures, new Promise(r => setTimeout(r, 1500))]);
await menu.show();
void pictures.then(() => menu.pictured());
// After the little pictures, which want the graphics card to themselves. ?still leaves the picture as it was.
if (!query.has('still')) void pictures.then(() => { if (!game) backdrop.start(); });
const to = query.get('join');
if (to) void menu.try(() => away(to));
// Opened from someone's server, the way in is right here.
else if (!import.meta.env.DEV) fetch('status').then(r => (r.ok ? r.json() : undefined)).then((s: { world: string } | undefined) => { if (s?.world) menu.here(s.world, location.host); }).catch(() => {});
