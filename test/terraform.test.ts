import { describe, expect, it } from 'vitest';
import { World } from '../src/client/state/world.ts';
import type { Link } from '../src/client/net/link.ts';
import { PROTOCOL, type ToClient, type ToServer } from '../src/net/protocol.ts';
import { Room, type Conn } from '../src/server/room.ts';
import { TERRAIN } from '../src/sim/data.ts';
import { cell, node } from '../src/sim/grid.ts';
import { planShape, type Area } from '../src/sim/rules.ts';
import { Sim } from '../src/sim/sim.ts';
import { WATER } from '../src/sim/terrain.ts';
import { game, must, town } from './helpers.ts';

/** The first square with nothing on or beside it that suits. */
function spot(s: Sim, ok: (x: number, y: number) => boolean): [number, number] {
  for (let y = 2; y < 60; y++) for (let x = 2; x < 60; x++) {
    let free = true;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (s.track.cells.has(cell(x + i, y + j)) || s.track.levels.has(cell(x + i, y + j))) free = false;
    if (free && ok(x, y)) return [x, y];
  }
  throw new Error('nowhere');
}
const flat = (s: Sim) => spot(s, (x, y) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (s.ground.high(x + i, y + j) || s.ground.kind(x + i, y + j) === WATER) return false; return true; });
const one = (x: number, y: number, how: Area['how'], to?: number): Area & { k: 'terrain' } => ({ k: 'terrain', x, y, w: 1, h: 1, how, ...(to === undefined ? {} : { to }) });
const shaper = () => { const g = game(); g.p.has.push('terraform'); return g; };

describe('shaping the ground', () => {
  it('needs the research, and money', () => {
    const { s, p } = game(), [x, y] = flat(s);
    expect(s.command(p.id, one(x, y, 'up'))).toMatch(/Research Terraforming/);
    p.has.push('terraform'); p.money = TERRAIN.step - 1;
    expect(s.command(p.id, one(x, y, 'up'))).toBe('Not enough money');
    expect(s.ground.high(x, y)).toBe(0);
  });
  it('raises, lowers and levels, and undo puts it back', () => {
    const { s, p } = shaper(), [x, y] = flat(s), had = p.money;
    must(s, p, one(x, y, 'up')); must(s, p, one(x, y, 'up'));
    expect(s.ground.high(x, y)).toBe(2);
    expect(had - p.money).toBe(2 * TERRAIN.step);
    must(s, p, one(x, y, 'down'));
    expect(s.ground.high(x, y)).toBe(1);
    must(s, p, one(x, y, 'level', 3));
    expect(s.ground.high(x, y)).toBe(3);
    must(s, p, { k: 'undo' });
    expect(s.ground.high(x, y)).toBe(1);
  });
  it('fills water', () => {
    const { s, p } = shaper(), [x, y] = spot(s, (a, b) => s.ground.kind(a, b) === WATER), had = p.money;
    expect(s.command(p.id, one(x, y, 'down'))).toBe('It can’t go any lower');
    must(s, p, one(x, y, 'up'));
    expect([s.ground.kind(x, y) === WATER, s.ground.high(x, y), had - p.money]).toEqual([false, 0, TERRAIN.fill]);
  });
  it('leaves anything built where it is', () => {
    const { s, p } = shaper(), a = s.track.stops.get(town(s, 'Thistleford').stops[0])!;
    const x = Math.floor(a.node / 16 / 16384) - 8192, y = (Math.floor(a.node / 16) % 16384) - 8192;
    expect(s.command(p.id, one(x, y, 'up'))).toMatch(/There’s/);
    expect(planShape(s, one(0, 0, 'up'))).toMatchObject({ ok: false, why: 'That’s the edge of the sheet' });
  });
  it('takes buildings on top, which then hold the ground', () => {
    const { s, p } = shaper(), [x, y] = flat(s);
    must(s, p, { k: 'terrain', x: x - 1, y: y - 1, w: 3, h: 3, how: 'level', to: 3 });
    expect(s.command(p.id, { k: 'stop', kind: 'decor', node: node(x, y, 0), dir: 0, look: 'flowers' })).toBe('It needs to sit on the ground');
    must(s, p, { k: 'stop', kind: 'depot', node: node(x, y, 3), dir: 0 });
    expect(s.track.levels.get(cell(x + 1, y))).toEqual([3]);
    expect(s.command(p.id, one(x, y, 'up'))).toMatch(/There’s/);
    // The doors need level ground, and the square in front has its track.
    expect(s.command(p.id, one(x + 1, y, 'down'))).toMatch(/track/);
  });
  it('is saved', () => {
    const { s, p } = shaper(), [x, y] = flat(s);
    must(s, p, one(x, y, 'up'));
    const again = Sim.load(JSON.parse(JSON.stringify(s.save())));
    expect(again.ground.high(x, y)).toBe(1);
  });
  it('shows at once, reaches everyone, and is taken back if refused', async () => {
    const room = new Room({ hz: 30, world: 'T', cheats: true });
    let now = 0;
    const mail: (() => void)[] = [];
    const join = (i: number) => {
      const conn: Conn = { send: m => { const c = structuredClone(m) as ToClient; mail.push(() => w.hear(c)); }, close() {}, local: true };
      const link: Link = { send: m => { const c = structuredClone(m) as ToServer; mail.push(() => room.receive(conn, c)); }, close() {}, hear() {}, lost() {} };
      const w = new World(link);
      w.say({ k: 'hello', protocol: PROTOCOL, token: `someone-${i}`.padEnd(20, 'x'), name: `P${i}` });
      return w;
    };
    const run = async () => { for (let i = 0; i < 8; i++) { for (const m of mail.splice(0)) m(); room.advance((now += 1000 / 30)); await Promise.resolve(); } };
    const a = join(0), b = join(1);
    await run();
    for (const p of room.sim.players.values()) { p.has.push('terraform'); p.money = 1e5; room.sim.news.players.add(p.id); }
    await run();
    const [x, y] = flat(room.sim);
    let told = 0;
    b.on('land', () => told++);
    void a.order(one(x, y, 'up'));
    expect(a.ground.high(x, y)).toBe(1);
    await run();
    expect([a.ground.high(x, y), b.ground.high(x, y), told]).toEqual([1, 1, 1]);
    const c = join(2);
    await run();
    expect(c.ground.high(x, y)).toBe(1);
    // Someone builds there first, so the next order is refused.
    must(room.sim, room.sim.players.get(b.you)!, { k: 'stop', kind: 'decor', node: node(x, y, 1), dir: 0, look: 'flowers' });
    const answer = a.order(one(x, y, 'up'));
    expect(a.ground.high(x, y)).toBe(2);
    await run();
    expect((await answer).why).toMatch(/building/);
    expect(a.ground.high(x, y)).toBe(1);
  });
});
