/** One world with people in it. It knows nothing about sockets or workers: a host gives it connections and the time. */
import { LIVERIES } from '../sim/data.ts';
import { NEW, News, Planner, Sim, type SaveData, type Train } from '../sim/sim.ts';
import type { Sheet } from '../sim/world.ts';
import { goodCommand, packEdge, packPath, PROTOCOL, tidyName, type Delta, type ToClient, type ToServer, type WireSheet, type WireTrain } from '../net/protocol.ts';
import { sha256 } from './sha.ts';

export interface Conn {
  /** `text` is the same message ready for a socket, made once for everyone. */
  send(m: ToClient, text: () => string): void;
  close(): void;
  /** On the same machine, so it may change how the server runs. */
  local?: boolean;
}
export interface Options {
  /** Steps a second. */
  hz: number;
  world: string;
  cheats?: boolean;
  /** Whether people from elsewhere may cheat too. Left out, they may whenever cheats are on. */
  guestCheats?: boolean;
  password?: string;
  /** Most people at once. Left out, everyone fits. */
  most?: number;
  planner?: Planner;
  /** Stand still while nobody is here. */
  rests?: boolean;
  seed?: number;
}
export interface SaveFile { game: 'paper-trains'; saved: string; world: string; tokens: Record<string, number>; /** Whose world it was before it was moved here. The first newcomer takes their place. */ claim?: number; sim: SaveData }
interface Seat { conn: Conn; player: number; todo: { seq: number; c: unknown }[]; done: [number, string | 0, number?][]; budget: number; chat: number; watch?: number; told?: string }

const SPARE = 90;
export class Room {
  sim: Sim;
  hz: number;
  readonly options: Options;
  private seats = new Map<Conn, Seat>();
  private tokens: Record<string, number> = {};
  private claim?: number;
  private guestCheats: boolean;
  /** Where people are pointing, sent together a few times a second so that a full table isn't a flood. */
  private pointers = new Map<number, [number, number]>();
  private pointed = 0;
  private last = -1;
  private owed = 0;
  private townsDue = new Set<number>();
  private townsAt = 0;
  private quiet = 0;
  private paused = false;
  /** Game time that was dropped because the machine couldn't keep up. */
  dropped = 0;
  slowest = 0;

  constructor(options: Options, save?: SaveFile) {
    this.options = options;
    this.hz = options.hz;
    this.guestCheats = options.guestCheats ?? true;
    if (save) {
      if (save.game !== 'paper-trains') throw new Error('That isn’t a Paper Trains save');
      this.sim = Sim.load(save.sim, options.planner);
      this.tokens = Object.assign(Object.create(null), save.tokens);
      this.claim = save.claim;
    } else this.sim = Sim.fresh(options.seed ?? 1, options.planner);
    this.sim.cheats = !!options.cheats;
  }
  get people() { return this.seats.size; }
  private mayCheat(conn: Conn) { return this.sim.cheats && (!!conn.local || this.guestCheats); }
  save(): SaveFile { return { game: 'paper-trains', saved: new Date().toISOString(), world: this.options.world, tokens: { ...this.tokens }, ...(this.claim === undefined ? {} : { claim: this.claim }), sim: this.sim.save() }; }

  private tell(conn: Conn, m: ToClient) { conn.send(m, () => JSON.stringify(m)); }
  private all(m: ToClient, but?: Conn) {
    let text: string | undefined;
    const once = () => (text ??= JSON.stringify(m));
    for (const s of this.seats.values()) if (s.conn !== but) s.conn.send(m, once);
  }

  receive(conn: Conn, m: ToServer) {
    if (!m || typeof m !== 'object') return;
    const seat = this.seats.get(conn);
    if (!seat) return m.k === 'hello' ? this.hello(conn, m) : undefined;
    const spot = (x: unknown, y: unknown): x is number => Number.isFinite(x) && Number.isFinite(y) && Math.abs(x as number) < 1e5 && Math.abs(y as number) < 1e5;
    switch (m.k) {
      case 'do':
        if (!Number.isSafeInteger(m.seq) || seat.todo.length > 200) return;
        seat.todo.push({ seq: m.seq, c: m.c });
        return;
      case 'cursor': if (seat.budget-- > 0 && spot(m.x, m.y)) this.pointers.set(seat.player, [m.x, m.y]); return;
      case 'ping': if (seat.budget > 0 && spot(m.x, m.y)) { seat.budget -= 5; this.all({ k: 'ping', who: seat.player, x: m.x, y: m.y }); } return;
      case 'chat': {
        const text = typeof m.text === 'string' ? m.text.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, 4000) : '';
        if (text && seat.chat-- > 0) this.all({ k: 'chat', who: seat.player, text });
        return;
      }
      case 'rate': if (conn.local && [10, 20, 30, 60, 120].includes(m.hz)) { this.hz = m.hz; this.all({ k: 'rate', hz: m.hz }); } return;
      case 'pause': if (conn.local) this.paused = !!m.on; return;
      case 'guests':
        if (conn.local) { this.guestCheats = !!m.cheats; for (const s of this.seats.values()) if (!s.conn.local) this.tell(s.conn, { k: 'cheats', on: this.mayCheat(s.conn) }); }
        return;
      case 'watch': if (Number.isSafeInteger(m.train) && seat.budget-- > 0) { seat.watch = m.train; seat.told = undefined; } return;
      case 'save': if (conn.local) this.tell(conn, { k: 'saved', data: this.save() }); return;
    }
  }
  private hello(conn: Conn, m: ToServer & { k: 'hello' }) {
    const no = (why: string) => { this.tell(conn, { k: 'refused', why }); conn.close(); };
    if (m.protocol !== PROTOCOL) return no('The game and the server are different versions. Reload the page');
    if (typeof m.token !== 'string' || m.token.length < 16 || m.token.length > 200) return no('That isn’t a proper key');
    if (this.options.password && m.password !== this.options.password) return no(m.password ? 'That isn’t the password' : 'This world needs a password');
    const key = sha256(m.token), sim = this.sim;
    let p = sim.players.get(this.tokens[key] ?? -1);
    // A world played alone and then put on a server goes to whoever comes first, which is the person who put it there.
    if (!p && (this.claim !== undefined || conn.local)) { p = sim.players.get(this.claim ?? -1) ?? (conn.local ? [...sim.players.values()][0] : undefined); if (p?.online && [...this.seats.values()].some(s => s.player === p!.id)) p = undefined; if (p) this.tokens[key] = p.id; }
    if (conn.local) this.claim = p?.id; else if (p?.id === this.claim) this.claim = undefined;
    if (!p && this.options.most && this.seats.size >= this.options.most) return no('This world is full');
    // Coming back in another tab takes the seat over from the old one.
    if (p) for (const s of [...this.seats.values()]) if (s.player === p.id) { this.tell(s.conn, { k: 'refused', why: 'You opened this world somewhere else' }); this.seats.delete(s.conn); s.conn.close(); }
    if (!p) {
      const taken = [...sim.players.values()].some(x => x.livery === m.livery);
      p = sim.join(tidyName(m.name), Number.isInteger(m.livery) && m.livery! >= 0 && m.livery! < LIVERIES.length && !taken ? m.livery : undefined);
      this.tokens[key] = p.id;
      if (conn.local) this.claim = p.id;
    } else p.name = tidyName(m.name);
    p.online = true;
    sim.news.players.add(p.id);
    // Everyone else hears any news first, so that the newcomer's picture and theirs agree.
    this.flush();
    this.seats.set(conn, { conn, player: p.id, todo: [], done: [], budget: SPARE, chat: 5 });
    this.tell(conn, { k: 'welcome', you: p.id, hz: this.hz, seed: sim.seed, opened: sim.sheetsOpened, cheats: this.mayCheat(conn), world: this.options.world, state: this.everything() });
  }
  leave(conn: Conn) {
    const s = this.seats.get(conn);
    if (!s) return;
    this.seats.delete(conn);
    const p = this.sim.players.get(s.player);
    if (p) { p.online = false; this.sim.news.players.add(p.id); }
  }

  /** Runs as many steps as are due. A host that falls behind slows the world down instead of freezing it. */
  advance(ms: number) {
    if (this.last < 0) this.last = ms;
    const real = Math.max(0, (ms - this.last) / 1000);
    this.last = ms;
    // Nobody's world stands still under them because the host opened a menu.
    if ((this.paused && this.seats.size < 2) || (this.options.rests && !this.seats.size)) return;
    this.owed += real;
    if (this.owed > 0.5) { this.dropped += this.owed - 0.5; this.owed = 0.5; }
    const dt = 1 / this.hz;
    while (this.owed >= dt - 1e-9) { this.owed -= dt; this.step(dt); }
  }
  private step(dt: number) {
    const began = performance.now();
    const { sim } = this;
    for (const s of this.seats.values()) {
      s.budget = Math.min(SPARE, s.budget + dt * 40);
      s.chat = Math.min(5, s.chat + dt);
      let n = 0;
      for (const { seq, c } of s.todo.splice(0)) {
        if (n++ > 60) { s.done.push([seq, 'Slow down a little']); continue; }
        let r: ReturnType<Sim['command']>;
        try { r = !goodCommand(c) ? 'That made no sense' : c.k === 'cheat' && !this.mayCheat(s.conn) ? 'Cheats are off on this server' : sim.command(s.player, c); } catch (e) { console.error('A command failed:', e); r = 'Something went wrong'; }
        s.done.push(typeof r === 'string' ? [seq, r] : r ? [seq, 0, r.id] : [seq, 0]);
      }
    }
    sim.advance(sim.now + dt);
    this.quiet += dt;
    if (this.pointers.size && (this.pointed += dt) >= 0.09) { this.pointed = 0; this.all({ k: 'cursors', l: [...this.pointers].map(([who, [x, y]]) => [who, x, y]) }); this.pointers.clear(); }
    this.flush();
    if ((this.looked += dt) >= 0.2) { this.looked = 0; this.watchers(); }
    this.slowest = Math.max(this.slowest * 0.999, performance.now() - began);
  }
  private looked = 0;
  /** Tells whoever has a train of theirs open how it's getting on. */
  private watchers() {
    for (const s of this.seats.values()) {
      if (!s.watch || this.sim.trains.get(s.watch)?.owner !== s.player) continue;
      const seen = this.sim.peek(s.watch);
      if (!seen) continue;
      const m: ToClient = { k: 'watched', train: s.watch, ...seen }, text = JSON.stringify(m);
      if (text !== s.told) { s.told = text; s.conn.send(m, () => text); }
    }
  }
  private flush() {
    const d = this.delta(), full = Object.keys(d).length > 1;
    let text: string | undefined;
    for (const s of this.seats.values()) {
      if (!full && !s.done.length && this.quiet < 0.1) continue;
      if (s.done.length) this.tell(s.conn, { k: 'tick', d, done: s.done.splice(0) });
      else { const m: ToClient = { k: 'tick', d }; s.conn.send(m, () => (text ??= JSON.stringify(m))); }
    }
    if (full || this.quiet >= 0.1) this.quiet = 0;
  }

  private sheet(s: Sheet): WireSheet { const a = this.sim.asks(s); return { sx: s.sx, sy: s.sy, open: s.open, biome: s.biome, paid: s.paid, got: { ...s.got }, clear: s.open ? s.clear : [], hint: s.hint, ...(s.land ? { land: s.land } : {}), ...(s.shaped ? { shaped: { ...s.shaped } } : {}), ...a }; }
  private train(t: Train, w: number): WireTrain {
    const o: WireTrain = { id: t.id };
    if (w & NEW.info) o.i = { owner: t.owner, name: t.name, engine: t.engine, cars: t.cars.map(c => (c.big ? `${c.kind}+` : c.kind)), routine: t.routine };
    if (w & NEW.path) o.p = packPath(t.path);
    if (w & (NEW.motion | NEW.path)) { const m = t.motion; o.m = [m.t, m.s, m.v, m.a, m.b, m.m, m.x, t.fuel, t.fs, Number(t.stored)]; }
    if (w & NEW.cargo) o.g = t.cars.map(c => [c.good ?? '', c.n]);
    if (w & NEW.state) o.s = { on: t.on, state: t.state, here: t.here, line: t.line, ...(t.flag ? { flag: { ...t.flag } } : {}), ...(t.behind ? { behind: t.behind } : {}), ...(t.full ? { full: t.full } : {}), made: Math.round(t.made), spent: Math.round(t.spent), recent: Math.round(t.recent.reduce((a, b) => a + b, 0)) };
    return o;
  }
  private everything(): Delta {
    const { sim } = this;
    return {
      t: sim.now, edges: [...sim.track.edges.values()].map(packEdge), signals: [...sim.track.signals.values()].map(s => ({ ...s })), stops: structuredClone([...sim.track.stops.values()]),
      towns: structuredClone([...sim.towns.values()]), sheets: [...sim.sheets.values()].map(s => this.sheet(s)), players: structuredClone([...sim.players.values()]), past: structuredClone(sim.past), gone: [...sim.gone],
      trains: [...sim.trains.values()].map(t => this.train(t, NEW.all)), powered: [...sim.powered],
    };
  }
  private lastPower?: Set<number>;
  private delta(): Delta {
    const { sim } = this, n = sim.news, d: Delta = { t: sim.now };
    sim.news = new News();
    const split = <K, V, W>(ids: Set<K>, map: Map<K, V>, out: (v: V) => W): [W[]?, K[]?] => {
      if (!ids.size) return [];
      const yes: W[] = [], no: K[] = [];
      for (const id of ids) { const v = map.get(id); if (v) yes.push(out(v)); else no.push(id); }
      return [yes.length ? yes : undefined, no.length ? no : undefined];
    };
    const put = <T extends keyof Delta>(k: T, v: Delta[T] | undefined) => { if (v !== undefined) d[k] = v; };
    const [e, ne] = split(n.edges, sim.track.edges, packEdge); put('edges', e); put('noEdges', ne);
    const [s, ns] = split(n.signals, sim.track.signals, x => ({ ...x })); put('signals', s); put('noSignals', ns);
    const [p, np] = split(n.stops, sim.track.stops, x => structuredClone(x)); put('stops', p); put('noStops', np);
    // Towns change with every sack that's moved, so they're told of a few times a second.
    for (const t of n.towns) this.townsDue.add(t);
    if (this.townsDue.size && sim.now - this.townsAt >= 0.2) { put('towns', split(this.townsDue, sim.towns, x => structuredClone(x))[0]); this.townsDue.clear(); this.townsAt = sim.now; }
    put('sheets', split(n.sheets, sim.sheets, x => this.sheet(x))[0]);
    put('players', split(n.players, sim.players, x => structuredClone(x))[0]);
    if (n.trains.size) {
      const yes: WireTrain[] = [], no: number[] = [];
      for (const [id, w] of n.trains) { const t = sim.trains.get(id); if (t) yes.push(this.train(t, w)); else no.push(id); }
      if (yes.length) d.trains = yes;
      if (no.length) d.noTrains = no;
    }
    if (n.events.length) d.events = n.events;
    if (n.minutes.length) d.minutes = n.minutes;
    if (n.gone) d.gone = [...sim.gone];
    if (sim.powered !== this.lastPower) { if (sim.powered.size || this.lastPower?.size) d.powered = [...sim.powered]; this.lastPower = sim.powered; }
    return d;
  }
}
