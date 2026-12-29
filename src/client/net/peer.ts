/**
 * Browser to browser, over WebRTC. Relays introduce the two ends, with the introductions sealed by the world's code,
 * and after that everything goes between the players, directly where their networks allow. Which relays, and what
 * helps when they don't, is in service.ts.
 */
import type { ToClient, ToServer } from '../../net/protocol.ts';
import { GuestRoutes, HostRoutes, type Packet, type Wire } from '../../net/relay.ts';
import type { Link } from './link.ts';
import { meeting } from './service.ts';

/** Whether this page is allowed to do it. Browsers keep the parts needed for secure pages and for this computer. */
export const canShare = () => typeof RTCPeerConnection === 'function' && !!globalThis.crypto?.subtle;
const LATEST = 8e6;
/** How long a direct link gets before going through a friend, and before giving up altogether. */
const DIRECT = 6000, GIVE_UP = 30000;

interface Table extends Wire { leave(): void }
let leaving: Promise<unknown> = Promise.resolve();
async function sit(code: string, on: { join(p: string): void; leave(p: string): void; hear(p: string, m: Packet): void; blocked(): void }): Promise<Table> {
  const { joinRoom } = await import('trystero');
  await leaving;
  const room = joinRoom({ appId: 'paper-trains', password: code, ...(await meeting()) }, code.slice(0, 4));
  const action = room.makeAction<any>('pt');
  // One queue for each person, so that a big message is never overtaken by a small one sent after it.
  const queues = new Map<string, { tail: Promise<unknown>; size: number }>();
  room.onPeerJoin(p => on.join(p.peerId));
  room.onPeerLeave(p => { queues.delete(p.peerId); on.leave(p.peerId); });
  room.onError(e => { if (e.code === 'peer-connect-failed') on.blocked(); });
  action.onMessage((m: unknown, { peerId }: { peerId: string }) => on.hear(peerId, m as Packet));
  return {
    send(to, p) {
      let q = queues.get(to);
      if (!q) queues.set(to, (q = { tail: Promise.resolve(), size: 0 }));
      const size = 'd' in p ? p.d.length : 0;
      // Someone who can't keep up is let go, and can join again with a fresh picture.
      if (q.size > LATEST) return;
      q.size += size;
      const mine = q;
      q.tail = q.tail.then(() => action.send(p as any, { target: to })).catch(() => {}).finally(() => { mine.size -= size; });
    },
    leave() { leaving = Promise.all([...queues.values()].map(q => q.tail)).then(() => room.leave()).catch(() => {}); },
  };
}

/** A guest's line to a shared world. */
export function peerLink(code: string): Link {
  let table: Table | undefined, routes: GuestRoutes | undefined, over = false, seen = false, blocked = false;
  const early: string[] = [], timers: number[] = [];
  const end = (why: string) => { if (over) return; close(); link.lost(why); };
  const close = () => { if (over) return; over = true; timers.forEach(clearTimeout); table?.leave(); };
  const link: Link = {
    patience: GIVE_UP + 5000,
    send: (m: ToServer) => { const d = JSON.stringify(m); if (routes) routes.send(d); else early.push(d); },
    close, hear: () => {}, lost: () => {},
  };
  void (async () => {
    try {
      const t = await sit(code, {
        join: p => { seen = true; routes?.join(p); }, leave: p => routes?.leave(p), hear: (p, m) => routes?.hear(p, m), blocked: () => { blocked = true; },
      });
      if (over) return t.leave();
      table = t;
      routes = new GuestRoutes(t, d => { if (!over) link.hear(JSON.parse(d) as ToClient); }, why => end(why === 'bye' ? 'Your friend closed the world' : 'The connection was lost'));
      early.splice(0).forEach(d => routes!.send(d));
      timers.push(window.setTimeout(() => routes!.settle(), DIRECT));
      timers.push(window.setTimeout(() => { if (!routes!.route) end(blocked || seen ? 'Your two networks wouldn’t connect to each other' : 'Nobody is there. Check the code, and that your friend’s world is open'); }, GIVE_UP));
    } catch (e) { console.error(e); end('This browser couldn’t start a connection'); }
  })();
  return link;
}

export interface Hosting { send(guest: string, text: string): void; close(): void }
/** Opens a world to whoever has the code. */
export async function hostTable(code: string, on: { hear(guest: string, m: ToServer): void; gone(guest: string): void }): Promise<Hosting> {
  let routes: HostRoutes | undefined;
  const table = await sit(code, { join: p => routes!.join(p), leave: p => routes!.leave(p), hear: (p, m) => routes!.hear(p, m), blocked: () => {} });
  routes = new HostRoutes(table, (g, d) => { let m: ToServer; try { m = JSON.parse(d); } catch { return; } on.hear(g, m); }, on.gone);
  return { send: (g, text) => routes!.send(g, text), close: () => { routes!.bye(); table.leave(); } };
}
