import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { goodCommand, packPath, PROTOCOL, unpackPath, type ToClient } from '../src/net/protocol.ts';
import { Room, type Conn } from '../src/server/room.ts';
import { sha256 } from '../src/server/sha.ts';
import { step } from '../src/sim/grid.ts';

const seat = (local = false) => { const got: ToClient[] = []; const c: Conn & { got: ToClient[] } = { got, local, send: m => got.push(structuredClone(m)), close() {} }; return c; };
const hello = (token: string, name = 'A') => ({ k: 'hello' as const, protocol: PROTOCOL, token: token.padEnd(20, 'x'), name });

describe('room', () => {
  it('hashes like everyone else', () => { for (const s of ['', 'abc', 'x'.repeat(200)]) expect(sha256(s)).toBe(createHash('sha256').update(s).digest('hex')); });
  it('packs paths', () => { const n = 12345678 * 16; const p = { n: [n, step(n, 1), step(step(n, 1), 0, 1)], c: [3, 3 + Math.SQRT2, 4 + Math.SQRT2], d: [1, 0] }; expect(unpackPath(packPath(p))).toEqual(p); });
  it('gives each player their own money, and the same seat when they come back', () => {
    const r = new Room({ hz: 30, world: 'T' });
    const [a, b, c] = [seat(), seat(), seat()];
    r.receive(a, hello('a')); r.receive(b, hello('b'));
    expect(r.sim.players.size).toBe(2);
    r.leave(a);
    r.receive(c, hello('a', 'Again'));
    expect(r.sim.players.size).toBe(2);
    const you = (x: typeof a) => (x.got[0] as ToClient & { k: 'welcome' }).you;
    expect(you(c)).toBe(you(a));
    const back = new Room({ hz: 30, world: 'T' }, JSON.parse(JSON.stringify(r.save())));
    const d = seat();
    back.receive(d, hello('b'));
    expect(you(d)).toBe(you(b));
  });
  it('steps at its rate, answers orders, and refuses nonsense', () => {
    const r = new Room({ hz: 30, world: 'T' }), a = seat();
    r.receive(a, hello('a'));
    r.advance(0);
    r.receive(a, { k: 'do', seq: 1, c: { k: 'undo' } });
    r.receive(a, { k: 'do', seq: 2, c: { k: 'build', edges: [NaN, 1, 2, 3] } });
    for (let t = 0; t <= 1000; t += 10) r.advance(t);
    expect(r.sim.now).toBeGreaterThan(0.95);
    expect(r.sim.now).toBeLessThan(1.01);
    const done = a.got.flatMap(m => (m.k === 'tick' ? m.done ?? [] : []));
    expect(done).toEqual([[1, 'Nothing to undo'], [2, 'That made no sense']]);
    for (const c of [null, 3, {}, { k: 'buy', depot: 1, engine: 'steam1', cars: 'x' }, { k: 'research' }, { k: 'run', trains: [1.5], on: true }]) expect(goodCommand(c)).toBe(false);
    for (const c of [{ k: 'research', what: 'if' }, { k: 'guide', step: 2 }, { k: 'undo' }]) expect(goodCommand(c)).toBe(true);
  });
});

it('keeps cheats from guests until the host allows them, and doesn’t pause on them', () => {
  const room = new Room({ hz: 30, world: 'w', cheats: true, guestCheats: false });
  const host = seat(true), guest = seat();
  room.receive(host, hello('host'));
  room.receive(guest, hello('guest'));
  const welcome = (c: typeof guest) => c.got.find(m => m.k === 'welcome') as ToClient & { k: 'welcome' };
  expect([welcome(host).cheats, welcome(guest).cheats]).toEqual([true, false]);
  const refused = () => guest.got.flatMap(m => (m.k === 'tick' ? m.done ?? [] : [])).map(d => d[1]);
  room.receive(guest, { k: 'do', seq: 1, c: { k: 'cheat', money: 100 } });
  room.receive(host, { k: 'pause', on: true });
  room.advance(0); room.advance(100);
  expect(refused()).toEqual(['Cheats are off on this server']);
  room.receive(guest, { k: 'guests', cheats: true });
  expect(guest.got.some(m => m.k === 'cheats')).toBe(false);
  room.receive(host, { k: 'guests', cheats: true });
  expect(guest.got.filter(m => m.k === 'cheats')).toEqual([{ k: 'cheats', on: true }]);
  room.receive(guest, { k: 'do', seq: 2, c: { k: 'cheat', money: 100 } });
  room.advance(200);
  expect(refused().at(-1)).toBe(0);
});
