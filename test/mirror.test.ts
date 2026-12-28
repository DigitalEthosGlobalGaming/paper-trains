import { describe, expect, it } from 'vitest';
import { World } from '../src/client/state/world.ts';
import type { Link } from '../src/client/net/link.ts';
import { PROTOCOL, type ToClient, type ToServer } from '../src/net/protocol.ts';
import { Room, type Conn } from '../src/server/room.ts';
import { START_MONEY, TRACK } from '../src/sim/data.ts';
import { going, node } from '../src/sim/grid.ts';
import { findWay } from '../src/sim/rules.ts';

/** A room and some screens, with messages that take `lag` steps each way. */
function party(lag: number, count = 1) {
  const room = new Room({ hz: 30, world: 'T', cheats: true });
  let now = 0, step = 0;
  const mail: [number, () => void][] = [];
  const later = (f: () => void) => mail.push([step + lag, f]);
  const worlds = Array.from({ length: count }, (_, i) => {
    const conn: Conn = { send: m => { const c = structuredClone(m) as ToClient; later(() => w.hear(c)); }, close() {}, local: true };
    const link: Link = { send: m => { const c = structuredClone(m) as ToServer; later(() => room.receive(conn, c)); }, close() {}, hear() {}, lost() {} };
    const w = new World(link);
    w.say({ k: 'hello', protocol: PROTOCOL, token: `someone-${i}`.padEnd(20, 'x'), name: `P${i}` });
    return w;
  });
  const run = async (steps: number) => {
    for (let i = 0; i < steps; i++) {
      step++;
      for (let j = 0; j < mail.length; ) if (mail[j][0] <= step) mail.splice(j, 1)[0][1](); else j++;
      room.advance((now += 1000 / 30));
      await Promise.resolve();
    }
  };
  return { room, worlds, run };
}
const same = (w: World, room: Room) => {
  const t = w.track, s = room.sim.track;
  expect([...t.edges.keys()].sort()).toEqual([...s.edges.keys()].sort());
  expect([...t.signals.keys()].sort()).toEqual([...s.signals.keys()].sort());
  expect([...t.stops.keys()].sort()).toEqual([...s.stops.keys()].sort());
  expect([...t.cells].sort((a, b) => a[0] - b[0])).toEqual([...s.cells].sort((a, b) => a[0] - b[0]));
  expect(t.blocks.size).toBe(s.blocks.size);
};

describe('a screen and its server', () => {
  it('shows building at once, and agrees with the server afterwards', async () => {
    const { room, worlds: [w], run } = party(5);
    await run(12);
    const list = findWay(w.board, node(16, 24), [44, 37], 0)!;
    const before = w.track.edges.size;
    const answer = w.order({ k: 'build', edges: list });
    expect(w.track.edges.size).toBeGreaterThan(before);
    expect(w.money).toBeLessThan(START_MONEY);
    expect(room.sim.track.edges.size).toBe(before);
    await run(20);
    expect((await answer).why).toBeUndefined();
    same(w, room);
    expect(w.money).toBe([...room.sim.players.values()][0].money);
  });
  it('takes back what the server refuses', async () => {
    const { room, worlds: [a, b], run } = party(4, 2);
    await run(12);
    a.order({ k: 'cheat', money: 5000, unlock: true }); b.order({ k: 'cheat', money: 5000, unlock: true });
    await run(12);
    // Both reach for the same square at once, one with a slope and one without.
    const at = node(20, 30);
    const x = a.order({ k: 'build', edges: [at, 0, 0, 0] }), y = b.order({ k: 'build', edges: [at, 0, 1, 0] });
    expect(a.track.edges.get(going(at, 0))!.dz).toBe(0);
    expect(b.track.edges.get(going(at, 0))!.dz).toBe(1);
    await run(20);
    expect([(await x).why, (await y).why].filter(Boolean)).toHaveLength(1);
    same(a, room); same(b, room);
    const d = a.order({ k: 'stop', kind: 'depot', node: node(30, 30), dir: 0 });
    expect([...a.track.stops.values()].some(s => s.kind === 'depot')).toBe(true);
    await run(20);
    expect((await d).id).toBeGreaterThan(0);
    same(a, room); same(b, room);
    // Taking away: at once here, and put back if it isn't yours.
    const mine = [...a.track.edges.values()].filter(e => e.owner === a.you).map(e => e.k);
    a.order({ k: 'remove', edges: mine, signals: [], stops: [] });
    b.order({ k: 'remove', edges: mine, signals: [], stops: [] });
    await run(20);
    same(a, room); same(b, room);
    expect(TRACK.flat).toBeGreaterThan(0);
  });
});
