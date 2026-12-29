import { expect, test } from 'vitest';
import { codeIn, newCode } from '../src/net/code.ts';
import { GuestRoutes, HostRoutes, type Packet, type Wire } from '../src/net/relay.ts';

/** Peers and the links between them, with packets delivered in the order they were sent. */
function table() {
  const queue: (() => void)[] = [], links = new Set<string>();
  type Peer = { join(p: string): void; leave(p: string): void; hear(p: string, m: Packet): void };
  const peers = new Map<string, Peer>();
  const linked = (a: string, b: string) => links.has(`${a}>${b}`);
  const wire = (me: string): Wire => ({ send: (to, p) => { queue.push(() => { if (linked(me, to)) peers.get(to)!.hear(me, p); }); } });
  const link = (a: string, b: string) => { links.add(`${a}>${b}`); links.add(`${b}>${a}`); peers.get(a)!.join(b); peers.get(b)!.join(a); };
  const gone = (a: string) => { for (const b of peers.keys()) if (linked(a, b)) { links.delete(`${a}>${b}`); links.delete(`${b}>${a}`); peers.get(b)!.leave(a); } peers.delete(a); };
  const run = () => { while (queue.length) queue.shift()!(); };
  return { peers, wire, link, gone, run };
}
function setup() {
  const t = table(), heard: [string, string][] = [], left: string[] = [];
  const host = new HostRoutes(t.wire('host'), (g, d) => heard.push([g, d]), g => left.push(g));
  t.peers.set('host', host);
  const guest = (name: string) => {
    const got: string[] = [], lost: string[] = [];
    const g = new GuestRoutes(t.wire(name), d => got.push(d), why => lost.push(why));
    t.peers.set(name, g);
    return { g, got, lost };
  };
  return { t, host, guest, heard, left };
}

test('a guest with a direct link talks straight to the host', () => {
  const { t, host, guest, heard, left } = setup(), a = guest('a');
  a.g.send('hello');
  t.link('a', 'host'); t.run();
  expect(a.g.route).toBe('direct');
  host.send('a', 'welcome'); t.run();
  expect(heard).toEqual([['a', 'hello']]);
  expect(a.got).toEqual(['welcome']);
  t.gone('a');
  expect(left).toEqual(['a']);
});

test('a guest who can’t reach the host goes through a friend', () => {
  const { t, host, guest, heard, left } = setup(), a = guest('a'), b = guest('b');
  t.link('a', 'host'); t.link('a', 'b'); t.run();
  b.g.send('hello'); t.run();
  expect(b.g.route).toBeUndefined();
  b.g.settle(); t.run();
  expect(b.g.route).toBe('friend');
  host.send('b', 'welcome'); t.run();
  expect(heard).toEqual([['b', 'hello']]);
  expect(b.got).toEqual(['welcome']);
  expect(a.got).toEqual([]);
  t.gone('b'); t.run();
  expect(left).toContain('b');
});

test('losing the friend in the middle loses the way, and the host is told', () => {
  const { t, guest, left } = setup(), a = guest('a'), b = guest('b');
  t.link('a', 'host'); t.link('a', 'b'); t.run();
  b.g.send('hello'); b.g.settle(); t.run();
  t.gone('a'); t.run();
  expect(b.lost).toEqual(['gone']);
  expect(left.sort()).toEqual(['a', 'b']);
});

test('closing the world is told apart from losing it', () => {
  const { t, host, guest } = setup(), a = guest('a');
  t.link('a', 'host'); t.run();
  host.bye(); t.run();
  expect(a.lost).toEqual(['bye']);
});

test('codes are read however they arrive', () => {
  const c = newCode();
  expect(codeIn(c)).toBe(c);
  expect(codeIn(c.toLowerCase().replaceAll('-', ' '))).toBe(c);
  expect(codeIn(`https://example.com/paper-trains/?join=${c}`)).toBe(c);
  expect(codeIn('192.168.1.20:8790')).toBeUndefined();
  expect(codeIn('https://example.com/?join=192.168.1.20')).toBeUndefined();
});
