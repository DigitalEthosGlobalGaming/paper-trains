/** Finds routes on its own copy of the track, so the thread running the world doesn't have to. */
import { Track, type Ask } from '../sim/track.ts';
import { applyOps, type ToSearcher } from './planner.ts';

const track = new Track();
export function handle(m: ToSearcher, reply: (m: unknown) => void) {
  if ('ops' in m) return applyOps(track, m.ops);
  reply({ id: m.id, a: track.search(m.q as Ask) });
}
const w = globalThis as unknown as { postMessage?: (m: unknown) => void; onmessage?: unknown };
if (typeof process !== 'undefined' && process.versions?.node) {
  const { parentPort } = await import('node:worker_threads');
  parentPort?.on('message', m => handle(m, r => parentPort.postMessage(r)));
} else w.onmessage = (e: MessageEvent) => handle(e.data, r => w.postMessage!(r));
