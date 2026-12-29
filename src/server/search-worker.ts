/** Finds routes on its own copy of the track, so the thread running the world doesn't have to. */
import { Track, type Answer } from '../sim/track.ts';
import { applyOps, type ToSearcher } from './planner.ts';

const own = new Track();
export function handle(m: ToSearcher, reply: (m: { id: number; a: Answer }) => void, track = own) {
  if ('ops' in m) return applyOps(track, m.ops);
  for (let i = 0; i < m.busy.length; i += 2) { const b = track.blocks.get(m.busy[i]); if (b) b.holders = m.busy[i + 1] ? [m.busy[i + 1]] : []; }
  reply({ id: m.id, a: track.search(m.q) });
}
const w = globalThis as unknown as { postMessage?: (m: unknown) => void; onmessage?: unknown };
if (typeof process !== 'undefined' && process.versions?.node) {
  const { parentPort } = await import('node:worker_threads');
  parentPort?.on('message', m => handle(m, r => parentPort.postMessage(r)));
} else w.onmessage = (e: MessageEvent) => handle(e.data, r => w.postMessage!(r));
