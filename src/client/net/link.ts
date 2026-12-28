/** How a screen reaches its server: a worker in this page, or a socket to someone else's machine. */
import type { ToClient, ToServer } from '../../net/protocol.ts';
import type { Boot } from '../../server/worker.ts';

export interface Link {
  send(m: ToServer): void;
  close(): void;
  hear(m: ToClient): void;
  lost(why: string): void;
}
const nothing = () => {};

export function workerLink(boot: Boot): Link {
  const w = new Worker(new URL('../../server/worker.ts', import.meta.url), { type: 'module' });
  const link: Link = { send: m => w.postMessage(m), close: () => w.terminate(), hear: nothing, lost: nothing };
  w.onmessage = e => link.hear(e.data);
  w.onerror = e => { e.preventDefault(); console.error(e.message); link.lost('The world stopped working'); };
  w.postMessage(boot);
  return link;
}
/** Turns what someone typed into a socket address. */
export function addressOf(typed: string): string {
  let s = typed.trim().replace(/\/+$/, '');
  if (!/^\w+:\/\//.test(s)) s = (location.protocol === 'https:' ? 'wss://' : 'ws://') + s;
  const u = new URL(s.replace(/^http/, 'ws'));
  if (!u.port && u.protocol === 'ws:' && !/^\w+:\/\/[^/]*:\d/.test(typed)) u.port = '8790';
  u.pathname = '/play';
  return u.href;
}
export function socketLink(address: string): Link {
  const ws = new WebSocket(address);
  const wait: string[] = [];
  let over = false;
  const link: Link = {
    send: m => { const t = JSON.stringify(m); if (ws.readyState === ws.CONNECTING) wait.push(t); else if (ws.readyState === ws.OPEN) ws.send(t); },
    close: () => { over = true; ws.close(); },
    hear: nothing, lost: nothing,
  };
  ws.onopen = () => wait.splice(0).forEach(t => ws.send(t));
  ws.onmessage = e => link.hear(JSON.parse(e.data));
  ws.onclose = () => { if (!over) { over = true; link.lost('The connection was lost'); } };
  return link;
}
/** Pretends the server is far away, for testing. Add ?lag=150 to the address: milliseconds there and back. */
export function slowed(inner: Link, lag: number): Link {
  const queue = (f: (m: any) => void) => {
    let last = 0;
    return (m: any) => {
      const at = Math.max(last + 0.01, performance.now() + lag / 2 + Math.random() ** 3 * lag * 0.6);
      last = at;
      setTimeout(() => f(m), at - performance.now());
    };
  };
  const link: Link = { send: queue(m => inner.send(m)), close: () => inner.close(), hear: nothing, lost: nothing };
  inner.hear = queue(m => link.hear(m));
  inner.lost = w => link.lost(w);
  return link;
}
