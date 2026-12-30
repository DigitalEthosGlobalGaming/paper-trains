/** One world being played: the table, what the pointer and keys do, and everything that happens on it. */
import { added, stage } from '../sim/growth.ts';
import { BUILDINGS, ENGINES, GOODS, LIVERIES, SHEET, type EngineId, type GoodId } from '../sim/data.ts';
import { LOCKS, MILESTONE, station, STATION_UPGRADES } from '../sim/progress.ts';
import { cell, nx, ny, nz } from '../sim/grid.ts';
import type { Command, Town } from '../sim/sim.ts';
import type { Stop } from '../sim/track.ts';
import { Feel } from './feel.ts';
import type { Sound } from './audio/sound.ts';
import { STEP } from './render/ground.ts';
import { rgb, type Colour } from './render/paper.ts';
import { Scene } from './render/scene.ts';
import { actionFor, setting } from './settings.ts';
import { Debug } from './ui/debug.ts';
import type { World } from './state/world.ts';
import { Cards, type Chosen } from './ui/cards.ts';
import { Desk } from './ui/desk.ts';
import type { Need } from './ui/editor.ts';
import { div, money } from './ui/dom.ts';
import { Guide } from './ui/guide.ts';
import { Hud } from './ui/hud.ts';
import type { Share } from './ui/invite.ts';
import { Tags } from './ui/tags.ts';
import { Tools } from './ui/tools.ts';

export interface Host {
  local: boolean;
  /** Where the others can join, if there are others. */
  address?: string;
  sound: Sound;
  /** Back to the menu. */
  leave(): void;
  save(): Promise<boolean>;
  export(): void;
  /** Letting friends in, for worlds that live in this browser. */
  share?: Share;
}
const TAPES: Colour[] = ['#d5a95a', '#5b8494', '#b2603f', '#e8dcc0', '#8a688f', '#a8bf86'];

export class Game {
  readonly world: World;
  readonly scene: Scene;
  readonly feel: Feel;
  readonly tools: Tools;
  readonly hud: Hud;
  readonly cards: Cards;
  readonly desk: Desk;
  readonly debug: Debug;
  readonly tags: Tags;
  readonly guide: Guide;
  readonly host: Host;
  readonly root = div('game');
  chosen?: Chosen;
  /** Waiting for a click on something with a name. */
  private pointing?: (name: string) => void;
  private pointedOver?: () => void;
  busyView = false;
  /** Whether the next click names a place for a routine. */
  get picking() { return !!this.pointing; }
  private overlaid = 0;
  private stale = false;
  private held = new Set<string>();
  private pointer = { x: innerWidth / 2, y: innerHeight / 2 };
  private press?: { x: number; y: number; button: number; far: number; tool: boolean; id: number };
  private known = new Set<number>();
  private off = new AbortController();
  /** Held down to see what's waiting in each town. */
  ctrl = false;
  /** Held while dragging track, to lay it on its own rather than along what's there. */
  shift = false;
  private cursorAt = 0;
  private frame = 0;

  constructor(world: World, canvas: HTMLCanvasElement, host: Host) {
    this.world = world; this.host = host;
    const flash = div('flash');
    this.scene = new Scene(canvas, world);
    this.scene.begin();
    this.feel = new Feel(this.scene, host.sound, flash);
    this.tools = new Tools(this);
    this.tags = new Tags(this);
    this.hud = new Hud(this);
    this.cards = new Cards(this);
    this.desk = new Desk(this);
    this.debug = new Debug(this);
    this.guide = new Guide(this);
    this.root.append(this.tags.root, flash, this.cards.root, this.desk.root, this.hud.root, this.debug.root);
    this.hud.left.append(this.guide.root);
    host.sound.scene = this.scene;
    for (const t of world.towns.keys()) this.known.add(t);
    this.listen(canvas);
    this.news();
    this.whole(true);
  }
  get mates() { return !this.host.local || !!this.host.share?.code; }

  // ---- What tools and cards ask for
  unlocked(lock: string) { return !lock || !LOCKS[lock] || this.world.has(lock); }
  lockText(k: string) {
    const me = this.world.me, doing = me?.research && station(me.research.what);
    if (doing?.gives.includes(k)) return `${doing.name} is still being researched`;
    if (me?.queue?.some(id => station(id)?.gives.includes(k))) return 'It’s waiting in the research queue';
    return LOCKS[k] ? `${LOCKS[k]} to unlock` : '';
  }
  toast(text: string, bad = false) { this.hud.toast(text, bad); }
  no(why: string) { this.toast(why, true); this.feel.play('no', 'tiny', undefined, { sound: 'no' }); }

  /** Builds or takes away. It shows, sounds and shakes at once, and only then is the server asked. */
  build(c: Command, quiet = false) {
    const { world: w, feel } = this, mine = LIVERIES[w.livery(w.you)] as Colour;
    if (c.k === 'remove') for (const id of c.stops) { const s = w.track.stops.get(id); if (s) this.scene.places.fold(s); }
    const spot = this.spotOf(c), isDecor = (id: number) => w.track.stops.get(id)?.kind === 'decor';
    const decor = (c.k === 'stop' && c.kind === 'decor') || (c.k === 'remove' && !c.edges.length && !c.signals.length && c.stops.length > 0 && c.stops.every(isDecor));
    if (c.k === 'stop') this.scene.places.pop(`s${c.kind}${c.node}`);
    if (c.k === 'signal') this.scene.places.pop(`g${c.at}`);
    let refused = false;
    const p = w.order(c).then(r => { if (r.why) { refused = true; this.no(r.why); } return r; });
    if (w.waiting === 0) { void p; return p; }
    if (!refused && !quiet) {
      if (c.k === 'build') {
        const n = c.edges.length / 4;
        feel.play('lay', n > 14 ? 'medium' : 'small', spot, { sound: 'lay', mine: true, colours: ['liner', 'bed', 'bone'] });
        // Dust all along it, following the track as it pops up.
        for (let i = 0; i < c.edges.length; i += 4 * Math.max(1, Math.ceil(n / 24))) { const a = c.edges[i], at = i / 4; setTimeout(() => this.scene.view.cfar < 110 && this.scene.effects.scrap(nx(a), nz(a) * STEP, ny(a), 2, ['liner', 'bed']), Math.min(550, at * 22)); }
      } else if (decor && c.k === 'stop') {
        // A flower pot lands lighter than a depot: a soft tap and a few scraps, with no shake.
        setTimeout(() => { feel.play('decor', 'tiny', spot, { sound: 'build', volume: 0.3, mine: true }); if (spot && this.scene.view.cfar < 110) this.scene.effects.scrap(spot.x, spot.y, spot.z, 3, ['liner', 'bone'], 0.6); }, 60);
      } else if (c.k === 'stop') setTimeout(() => feel.play('build', 'medium', spot, { sound: 'build', mine: true, colours: [mine, 'navy', 'liner'] }), 60);
      else if (c.k === 'signal') feel.play('flick', 'small', spot, { sound: 'flick', mine: true, colours: ['wood', mine] });
      else if (c.k === 'terrain') feel.play('build', c.w * c.h > 4 ? 'medium' : 'small', spot, { sound: c.how === 'down' ? 'remove' : 'lay', mine: true, colours: ['bed', 'grass', 'liner'] });
      else if (c.k === 'remove') feel.play('remove', decor ? 'tiny' : c.stops.length || c.edges.length > 12 ? 'medium' : 'small', spot, { sound: 'remove', volume: decor ? 0.4 : 1, mine: true, colours: ['bed', 'liner', 'grey'] });
    }
    return p;
  }
  private spotOf(c: Command) {
    if (c.k === 'terrain') { const x = c.x + (c.w >> 1), y = c.y + (c.h >> 1); return { x, y: this.world.ground.high(x, y) * STEP, z: y }; }
    const t = this.world.track, n = c.k === 'build' ? c.edges[c.edges.length - 4] : c.k === 'stop' ? c.node : c.k === 'signal' ? Math.floor(c.at / 8) : c.k === 'remove' ? (c.stops.length ? t.stops.get(c.stops[0])?.node : c.edges.length ? t.edges.get(c.edges[0])?.a : c.signals.length ? Math.floor(c.signals[0] / 8) : undefined) : undefined;
    return n === undefined ? undefined : { x: nx(n), y: nz(n) * STEP, z: ny(n) };
  }
  async undo() { const r = await this.world.order({ k: 'undo' }); if (r.why) this.no(r.why); else this.feel.play('undo', 'tiny', undefined, { sound: 'remove' }); }
  choose(c?: Chosen) {
    this.chosen = c;
    this.scene.trains.selected = new Set(c?.k === 'train' ? [c.id as number] : []);
    this.cards.show(c);
  }
  /** Everywhere a train could be sent by name. With something it has to do there, only the places that allow it. */
  places(need?: Need & { engine?: EngineId }) {
    const w = this.world, out: { name: string; kind: string }[] = [], fuel = need?.engine && ENGINES[need.engine].fuel;
    const goods = (good: GoodId | '', there: object) => (good ? good in there : Object.keys(there).length > 0);
    for (const t of w.towns.values()) {
      if (need?.refuel || (need?.load !== undefined && !goods(need.load, t.wait)) || (need?.unload !== undefined && need.unload !== 'passengers' && !goods(need.unload, t.shelf))) continue;
      out.push({ name: t.name, kind: t.buildings.find(b => b.id !== 'houses' && b.id !== 'post' && !added(b.id))?.id ?? t.buildings[0]?.id ?? 'houses' });
    }
    for (const s of w.track.stops.values()) {
      if (!s.name || ['platform', 'substation'].includes(s.kind) || (s.owner !== w.you && s.kind !== 'gate') || out.some(o => o.name === s.name)) continue;
      // A storage yard holds anything but people. A fuel stop only takes its own fuel, and a gate only takes goods.
      if (need?.refuel && !(s.kind === 'yard' || (s.kind === 'fuel' && (fuel === 'wire' || s.fuel === fuel)))) continue;
      if (need?.load !== undefined && !(s.kind === 'yard' && need.load !== 'passengers')) continue;
      if (need?.unload !== undefined && !((s.kind === 'yard' && need.unload !== 'passengers') || (s.kind === 'gate' && need.unload !== 'passengers') || (s.kind === 'fuel' && (!need.unload || need.unload === s.fuel)))) continue;
      out.push({ name: s.name, kind: s.kind === 'gate' ? 'arrow' : s.kind === 'fuel' ? `${s.fuel}stop` : s.kind });
    }
    return out;
  }
  point(done: (name: string) => void, over?: () => void) { this.tools.pick('look'); this.pointing = done; this.pointedOver = over; this.hud.say('Click a place'); this.root.classList.add('pointing'); }
  private pointed(name?: string) { const f = this.pointing; this.pointing = undefined; this.hud.say(); this.root.classList.remove('pointing'); const over = this.pointedOver; this.pointedOver = undefined; if (name) f?.(name); if (!this.pointing) over?.(); }
  flyTo(c: Chosen) {
    const { view: v } = this.scene, w = this.world, near = Math.min(v.far, 30);
    if (c.k === 'train') { const m = this.scene.trains.middle(c.id as number); if (m) v.fly(m.x, m.z, near); }
    else if (c.k === 'town') { const t = w.towns.get(c.id as number); if (t) v.fly(t.x, t.y, Math.min(v.far, 38)); }
    else if (c.k === 'stop') { const s = w.track.stops.get(c.id as number); if (s) v.fly(nx(s.node), ny(s.node), near); }
    else { const [x, z] = String(c.id).split(',').map(Number); v.fly((x + 0.5) * SHEET.size, (z + 0.5) * SHEET.size, 95); }
  }
  follow(id: number) { const v = this.scene.view; v.follow = v.follow ? undefined : () => this.scene.trains.middle(id); if (v.follow && v.far > 40) v.far = 26; }
  whole(at_once = false) {
    const { view: v } = this.scene, l = [...this.world.sheets.values()].filter(s => s.open), S = SHEET.size;
    const x0 = Math.min(...l.map(s => s.sx)), x1 = Math.max(...l.map(s => s.sx)) + 1, z0 = Math.min(...l.map(s => s.sy)), z1 = Math.max(...l.map(s => s.sy)) + 1, far = Math.max(1, x1 - x0, z1 - z0) * 88 + 14;
    const x = ((x0 + x1) / 2) * S, z = ((z0 + z1) / 2) * S;
    if (at_once) { v.x = v.cx = x; v.z = v.cz = z; v.far = far; v.cfar = setting<boolean>('calm') ? far : far * 1.7; } else v.fly(x, z, far);
  }

  // ---- Tape along the track: which signals share a stretch, or how busy it is
  overlay() { this.stale = true; this.hud.busy(this.busyView); }
  private tape() {
    const { tools: t, scene: s, world: w } = this;
    if (this.busyView) {
      const most = Math.max(1.2, ...s.trains.use.values());
      const cold = rgb('teal'), warm = rgb('gold'), hot = rgb('brick');
      s.track.tape(k => { const v = Math.sqrt((s.trains.use.get(k) ?? 0) / most); const [a, b, q] = v < 0.5 ? [cold, warm, v * 2] : [warm, hot, v * 2 - 1]; return a.map((c, i) => c + (b[i] - c) * q); });
    } else if (t.tool === 'signals') {
      // Neighbouring stretches never get the same colour.
      const got = new Map<number, number>();
      const colour = (k: number) => {
        const b = w.track.edges.get(k)?.block;
        if (!b) return;
        let c = got.get(b.id);
        if (c === undefined) {
          const near = new Set<number>();
          for (const e of b.edges) for (const n of [e.a, e.b]) for (const o of w.track.adj.get(n) ?? []) if (o?.block && o.block !== b) { const q = got.get(o.block.id); if (q !== undefined) near.add(q); }
          c = [0, 1, 2, 3, 4, 5].map(i => (i + b.id) % 6).find(i => !near.has(i)) ?? b.id % 6;
          got.set(b.id, c);
        }
        return rgb(TAPES[c]);
      };
      s.track.tape(colour);
    } else s.track.tape();
  }

  // ---- News from the world
  private news() {
    const { world: w, feel, scene } = this;
    w.on('track', () => { if (this.tools.tool === 'signals' || this.busyView) this.stale = true; if (this.tools.tool !== 'look') scene.track.xray(true); });
    w.on('land', () => this.tools.stale_());
    // What each town had grown into when last looked at, to say when it moves up.
    const stages = new Map([...w.towns.values()].map(t => [t.id, stage(t)]));
    w.on('town', t => {
      const at = stage(t), was = stages.get(t.id);
      stages.set(t.id, at);
      if (was && at > was) this.hud.note(`${t.name} is now a ${at === 2 ? 'village' : 'town'}`, true, () => this.flyTo({ k: 'town', id: t.id }));
    });
    w.on('grew', ({ town, i }) => {
      const b = town.buildings[i];
      scene.places.pop(`b${town.id}.${i}`);
      this.hud.note(b.id === 'garden' ? `${town.name} has planted a garden` : `${town.name} has built a ${BUILDINGS[b.id].name.toLowerCase()}`, true, () => this.flyTo({ k: 'town', id: town.id }));
      feel.play('land', 'small', { x: b.x + 0.5, z: b.y + 0.5 }, { sound: 'done', mine: false, colours: ['liner', 'grass', 'bone'] });
    });
    w.on('town', t => { if (this.known.has(t.id)) return; this.known.add(t.id); this.arrive(t); });
    w.on('sheet', ({ sheet, fresh }) => {
      if (!fresh) return;
      const S = SHEET.size, x = (sheet.sx + 0.5) * S, z = (sheet.sy + 0.5) * S, v = scene.view;
      this.host.sound.at('sheet', Math.max(0.35, Math.min(1, 120 / Math.max(60, Math.hypot(x - v.cx, z - v.cz)))));
      if (!setting<boolean>('calm') && !this.press) v.fly(x, z, Math.max(120, Math.min(v.far, 170)), 1.2);
      scene.popSheet(sheet.sx, sheet.sy, 1.45);
      setTimeout(() => { feel.play('land', 'large', { x, z }, { mine: true, colours: ['liner', 'grass', 'bone', 'gold'] }); const l = [...w.towns.values()].filter(t => t.sx === sheet.sx && t.sy === sheet.sy); this.hud.ribbon(l.map(t => t.name).join(' and ') || 'A new sheet', l.flatMap(t => t.buildings.map(b => b.id)).filter((b, i, a) => b !== 'houses' && !added(b) && a.indexOf(b) === i)); }, 1450);
      if (this.chosen?.k === 'sheet' && this.chosen.id === `${sheet.sx},${sheet.sy}`) this.choose();
    });
    w.on('gone', t => { if (this.chosen?.k === 'train' && this.chosen.id === t.id) this.choose(); });
    w.on('stop', s => { if (this.chosen?.k === 'stop' && this.chosen.id === s.id && !w.track.stops.has(s.id)) this.choose(); });
    w.on('undone', ({ c, why }) => { if (c.k === 'build' || c.k === 'stop' || c.k === 'signal' || c.k === 'remove') void why; });
    w.on('event', e => {
      if (e.k === 'pay') {
        const m = scene.trains.drawn.get(e.train), x = m?.x ?? e.at[0], z = m?.z ?? e.at[1], y = m?.y ?? 0, mine = e.player === w.you;
        this.tags.pay(e.train, e.sum, mine);
        if (scene.view.cfar < 130) scene.effects.pay(x, y + 0.5, z, Math.min(6, 1 + Math.floor(Math.sqrt(e.sum) / 3)));
        if (mine) this.hud.earned(e.sum);
        feel.play('pay', mine && e.sum > 60 ? 'small' : 'tiny', { x, y, z }, { sound: mine ? 'coins' : 'stamp', gap: 260, mine });
      } else if (e.k === 'cargo') {
        if (scene.view.cfar > 90) return;
        const m = scene.trains.drawn.get(e.train), t = w.trains.get(e.train), s = t && w.track.stops.get(t.here);
        if (!m || !t || !s) return;
        const on: [number, number, number] = [e.at[0] - 0.5, 0.75, e.at[1] - 0.5], town = s.kind === 'platform' ? w.towns.get(s.of!) : undefined;
        const off: [number, number, number] = town ? (town.along ? [town.x, 0.4, on[2]] : [on[0], 0.4, town.y]) : [on[0] + 0.9, 0.3, on[2] + 0.9];
        scene.effects.hop(e.into ? off : on, e.into ? on : off, e.good, Math.min(4, Math.ceil(e.n / 2)));
        feel.play('cargo', 'tiny', { x: on[0], z: on[2] }, { sound: 'cargo', gap: 200 });
      } else if (e.k === 'milestone') {
        const m = MILESTONE[e.id];
        if (m && e.player === w.you) { this.hud.sticker(m); this.hud.note(`You reached a milestone: ${m.family.name}`, true, () => this.hud.book()); }
        else if (m) this.hud.note(`${w.players.get(e.player)?.name ?? 'Someone'} reached a milestone: ${m.family.name}`);
      } else if (e.k === 'upgraded') {
        const t = w.towns.get(e.town), u = STATION_UPGRADES[e.what];
        if (t) { this.hud.note(`${t.name} has its ${u.name.toLowerCase()}`, true, () => this.flyTo({ k: 'town', id: t.id })); feel.play('researched', 'small', { x: t.x, z: t.y }, { sound: 'done', mine: false }); }
      } else if (e.k === 'researched') {
        const s = station(e.what);
        if (s && e.player === w.you) { this.hud.toast(`${s.name} is yours`, false, () => this.hud.research()); this.hud.note(`Research finished: ${s.name}`, true, () => this.hud.research()); feel.play('researched', 'small', undefined, { sound: 'done', mine: false, burst: { x: innerWidth / 2, y: innerHeight * 0.22 } }); }
      } else if (e.k === 'opened') {
        const t = w.towns.get(e.town);
        if (t) { this.hud.note(`${t.name} is open`, true, () => this.flyTo({ k: 'town', id: t.id })); this.scene.places.pop(`b${t.id}.0`); feel.play('researched', 'small', { x: t.x, z: t.y }, { sound: 'done', mine: false }); }
      } else if (e.k === 'wanted') {
        const t = w.towns.get(e.town);
        if (t) { this.hud.note(`${t.name} has a special order: ${e.n} ${GOODS[e.good].name.toLowerCase()}`, false, () => { this.choose({ k: 'town', id: t.id }); this.flyTo({ k: 'town', id: t.id }); }); feel.play('chat', 'tiny', { x: t.x, z: t.y }, { sound: 'chat', mine: false }); }
      } else if (e.k === 'filled') {
        const t = w.towns.get(e.town), mine = e.shares.find(([p]) => p === w.you);
        if (t) { this.hud.note(`${t.name}'s special order for ${GOODS[e.good].name.toLowerCase()} is complete${mine ? `. Your bonus is ${money(mine[1])}` : ''}`, true, () => this.flyTo({ k: 'town', id: t.id })); this.tags.done(t.id); feel.play('researched', 'small', { x: t.x, z: t.y }, { sound: 'done', mine: !!mine }); }
      } else if (e.k === 'jam') {
        const t = e.trains.map(i => w.trains.get(i)).find(q => q && w.mine(q));
        if (t) this.hud.note(`${e.trains.length} trains got stuck waiting for each other`, false, () => { this.choose({ k: 'train', id: t.id }); this.flyTo({ k: 'train', id: t.id }); });
        if (t) this.hud.toast(`${e.trains.length} trains are waiting for each other in a ring`, true, () => { this.choose({ k: 'train', id: t.id }); this.flyTo({ k: 'train', id: t.id }); });
      } else if (e.k === 'lift') feel.play('lift', 'small', { x: e.at[0], z: e.at[1] }, { sound: 'remove', mine: true });
    });
    const flagged = new Set<number>();
    for (const t of w.trains.values()) if (t.flag) flagged.add(t.id);
    w.on('train', t => {
      if (!t.flag) { flagged.delete(t.id); return; }
      if (flagged.has(t.id)) return;
      flagged.add(t.id);
      if (w.mine(t)) { const m = scene.trains.drawn.get(t.id); feel.play('flag', 'small', m, { sound: 'flag', mine: true, colours: ['brick', 'bone'] }); }
    });
    w.on('chat', m => { this.hud.chat(m.who, m.text); this.feel.play('chat', 'tiny', undefined, { sound: 'chat' }); });
    w.on('cursor', m => this.tags.cursor(m.who, m.x, m.y));
    w.on('ping', m => { this.tags.ping(m.who, m.x, m.y); this.feel.play('ping', 'tiny', undefined, { sound: 'ping' }); });
  }
  private arrive(t: Town) { if (this.scene.flipping(t.sx, t.sy)) this.scene.popSheet(t.sx, t.sy, 1.3); }

  // ---- Pointer and keys
  private listen(canvas: HTMLCanvasElement) {
    const o: { signal: AbortSignal } = { signal: this.off.signal }, v = this.scene.view;
    canvas.addEventListener('pointerdown', e => {
      (document.activeElement as HTMLElement | null)?.blur?.();
      canvas.setPointerCapture(e.pointerId);
      this.pointer = { x: e.clientX, y: e.clientY };
      if (this.press) return;
      const tool = e.button === 0 && !this.pointing && this.tools.down(e.clientX, e.clientY);
      this.press = { x: e.clientX, y: e.clientY, button: e.button, far: 0, tool, id: e.pointerId };
    }, o);
    canvas.addEventListener('pointermove', e => {
      const p = this.press, was = this.pointer;
      this.pointer = { x: e.clientX, y: e.clientY };
      this.tools.move(e.clientX, e.clientY);
      if (!p || p.id !== e.pointerId) return;
      const dx = e.clientX - was.x, dy = e.clientY - was.y;
      p.far = Math.max(p.far, Math.hypot(e.clientX - p.x, e.clientY - p.y));
      if (p.tool || p.far < 5) return;
      this.root.classList.add('moving');
      if (p.button === 2) v.turn(-dx * 0.006, dy * 0.004); else v.drag(was.x, was.y, e.clientX, e.clientY);
    }, o);
    const up = (e: PointerEvent) => {
      const p = this.press;
      if (!p || p.id !== e.pointerId) return;
      this.press = undefined;
      this.root.classList.remove('moving');
      if (e.type === 'pointercancel') return;
      if (p.tool) this.tools.up_(e.clientX, e.clientY);
      else if (p.far < 5) { if (p.button === 2) { if (!this.tools.cancel()) this.choose(); } else if (p.button === 0) this.click(); }
    };
    canvas.addEventListener('pointerup', up, o); canvas.addEventListener('pointercancel', up, o);
    canvas.addEventListener('dblclick', () => { if (this.tools.tool === 'look' && this.chosen) this.flyTo(this.chosen); }, o);
    canvas.addEventListener('wheel', e => { e.preventDefault(); const by = Math.exp(Math.max(-140, Math.min(140, e.deltaY * (e.deltaMode ? 30 : 1))) * 0.0016); v.zoom(by, e.clientX, e.clientY); }, { passive: false, ...o });
    canvas.addEventListener('contextmenu', e => e.preventDefault(), o);
    const ctrl = (e: KeyboardEvent | PointerEvent) => { this.ctrl = e.ctrlKey || e.metaKey; this.shift = e.shiftKey; };
    for (const k of ['keydown', 'keyup', 'pointermove'] as const) addEventListener(k, ctrl, { capture: true, ...o });
    const typing = (e: Event) => (e.target as Element).closest?.('input, textarea, select');
    addEventListener('keydown', (e: KeyboardEvent) => {
      if (this.hud.blocked || this.hud.binding) return;
      if (e.key === 'Escape') { if (typing(e)) (e.target as HTMLElement).blur(); else this.escape(); return; }
      // The cheat card's key works even with its slider in hand, but never while words are being typed.
      if (e.code === 'Backquote' && !e.ctrlKey && !e.metaKey && !e.altKey && !this.desk.shown && !(e.target as Element).closest?.('input:not([type=range]):not([type=checkbox]), textarea, select')) { e.preventDefault(); if (!e.repeat) this.debug.toggle(); return; }
      if (typing(e) || this.desk.shown) return;
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); void this.undo(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const a = actionFor(e.code) ?? ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as Record<string, string>)[e.code];
      if (!a || (a === 'chat' && (e.target as Element).closest?.('button'))) return;
      e.preventDefault();
      if (['left', 'right', 'up', 'down', 'turnLeft', 'turnRight'].includes(a)) { this.held.add(a); this.steer(); return; }
      if (!e.repeat || a === 'raise' || a === 'lower') this.act(a, e.shiftKey);
    }, o);
    addEventListener('keyup', (e: KeyboardEvent) => { const a = actionFor(e.code) ?? ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as Record<string, string>)[e.code]; if (a) { this.held.delete(a); this.steer(); } }, o);
    addEventListener('blur', () => { this.held.clear(); this.ctrl = this.shift = false; this.steer(); }, o);
    // Back after time away: the table is shown as it is now, with nothing left over still in the air.
    this.world.on('resumed', () => { this.scene.settle(); this.tags.settle(); });
  }
  private steer() { const h = this.held, n = (a: string, b: string) => Number(h.has(b)) - Number(h.has(a)); this.scene.view.push = [n('left', 'right'), n('down', 'up'), n('turnLeft', 'turnRight')]; }
  private escape() {
    if (this.pointing) this.pointed();
    else if (this.hud.close()) return;
    else if (this.debug.shown) this.debug.close();
    else if (this.desk.close()) return;
    else if (this.tools.cancel()) return;
    else if (this.busyView) this.act('busy');
    else if (this.chosen) this.choose();
    else this.hud.menu();
  }
  act(a: string, back = false) {
    const t = this.tools;
    switch (a) {
      case 'track': case 'signals': case 'structures': case 'wires': case 'decor': case 'copy': case 'remove': case 'land': t.pick(t.tool === a ? 'look' : a); if (t.tool !== 'look') this.busyView = false; this.overlay(); break;
      case 'raise': if (t.turns) t.spin(back ? -1 : 1); else t.raise(back ? -1 : 1); break;
      case 'lower': if (!t.turns) t.raise(-1); break;
      case 'kind': t.next(back ? -1 : 1); break;
      case 'trains': this.hud.trains(); break;
      case 'charts': this.hud.charts(); break;
      case 'book': this.hud.book(); break;
      case 'research': this.hud.research(); break;
      case 'busy': this.busyView = !this.busyView; if (this.busyView) t.pick('look'); this.overlay(); break;
      case 'home': this.whole(); break;
      case 'chat': if (this.mates) this.hud.type(); break;
      case 'ping': { const p = this.scene.view.pick(this.pointer.x, this.pointer.y, this.world.ground); if (p) this.world.say({ k: 'ping', x: p.x, y: p.z }); }
    }
    this.hud.refresh();
  }
  private click() {
    this.tools.update();
    const o = this.tools.over;
    if (this.pointing) { if (o.place) this.pointed(o.place); else this.feel.play('no', 'tiny', undefined, { sound: 'no' }); return; }
    const c: Chosen | undefined = o.train ? { k: 'train', id: o.train } : o.stop ? { k: 'stop', id: o.stop } : o.town ? { k: 'town', id: o.town } : o.sheet ? { k: 'sheet', id: o.sheet } : undefined;
    this.choose(c);
    if (c) this.feel.play('open', 'tiny', undefined, { sound: 'open' });
  }

  // ---- Every frame
  update(dt: number) {
    const { scene: s, tools: t } = this;
    s.update(dt);
    t.update();
    s.trains.forget(dt);
    if (this.stale || (this.busyView && performance.now() - this.overlaid > 2000)) { this.stale = false; this.overlaid = performance.now(); this.tape(); }
    for (const [x, z] of s.places.flicked) if (Math.hypot(x - s.view.cx, z - s.view.cz) < s.view.cfar) { this.feel.play('arm', 'tiny', { x, z }, { sound: 'flick', gap: 90 }); }
    this.host.sound.trains();
    this.tags.update(dt);
    // Only the train whose routine is in front of the player is worth hearing about.
    this.world.watch(this.desk.watching || (this.chosen?.k === 'train' ? this.chosen.id as number : 0));
    this.guide.frame();
    if (this.frame++ % 12 === 0) { this.hud.refresh(); this.cards.refresh(); this.desk.refresh(); this.guide.refresh(); }
    this.hud.roll(dt);
    if (this.mates && performance.now() - this.cursorAt > 90) { const p = s.view.pick(this.pointer.x, this.pointer.y, this.world.ground); this.cursorAt = performance.now(); if (p && (Math.abs(p.x - this.sent[0]) > 0.05 || Math.abs(p.z - this.sent[1]) > 0.05)) { this.sent = [p.x, p.z]; this.world.say({ k: 'cursor', x: Math.round(p.x * 20) / 20, y: Math.round(p.z * 20) / 20 }); } }
    s.draw(dt);
  }
  private sent: [number, number] = [0, 0];
  dispose() { this.off.abort(); this.host.sound.scene = undefined; this.desk.close(true); this.scene.dispose(); this.root.remove(); }
}
export const goodName = (g: GoodId) => GOODS[g].name;
export { BUILDINGS, cell };
export type { Stop };
