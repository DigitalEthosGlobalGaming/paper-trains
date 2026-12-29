/** Single player's server: the same room other hosts run, in a worker beside the page. Friends can be let in too. */
import type { ToClient, ToServer } from '../net/protocol.ts';
import { ThreadedPlanner, type Searcher } from './planner.ts';
import { Room, type Conn, type Options, type SaveFile } from './room.ts';

export interface Boot { options: Omit<Options, 'planner'>; save?: SaveFile; threads: number }
/** What the page says for someone joining through it. */
type Guest = { peer: string; m?: ToServer; gone?: boolean };
const port = self as unknown as Worker;
const conn: Conn = { local: true, send: (m: ToClient) => port.postMessage(m), close: () => {} };
const guests = new Map<string, Conn>();
let room: Room | undefined;

function searchers(count: number): Searcher[] {
  return Array.from({ length: count }, () => {
    const w = new Worker(new URL('./search-worker.ts', import.meta.url), { type: 'module' });
    return { post: m => w.postMessage(m), listen: f => { w.onmessage = e => f(e.data); }, failed: f => { w.onerror = w.onmessageerror = f; }, stop: () => w.terminate() };
  });
}
function guest({ peer, m, gone }: Guest) {
  let c = guests.get(peer);
  if (gone) { if (c) room!.leave(c); guests.delete(peer); return; }
  if (!c) guests.set(peer, (c = { send: (_m, text) => port.postMessage({ peer, text: text() }), close: () => {} }));
  room!.receive(c, m!);
}
port.onmessage = (e: MessageEvent<Boot | ToServer | Guest>) => {
  if (room) return 'peer' in e.data ? guest(e.data) : room.receive(conn, e.data as ToServer);
  const { options, save, threads } = e.data as Boot;
  try {
    let planner: ThreadedPlanner | undefined;
    try { planner = threads ? new ThreadedPlanner(searchers(threads)) : undefined; } catch { /* This browser has no workers inside workers. One thread will do. */ }
    room = new Room({ ...options, planner }, save);
  } catch (err) {
    port.postMessage({ k: 'refused', why: err instanceof Error ? err.message : 'The world couldn’t be opened' } satisfies ToClient);
    return;
  }
  const beat = () => { room!.advance(performance.now()); setTimeout(beat, Math.max(1, 500 / room!.hz)); };
  beat();
};
