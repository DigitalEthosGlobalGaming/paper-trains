import { Planner, type Sim, type TrackOp } from '../sim/sim.ts';
import type { Answer, Ask, Track } from '../sim/track.ts';

export type ToSearcher = { ops: TrackOp[] } | { id: number; q: Ask };
export interface Searcher { post(m: ToSearcher): void; listen(f: (m: { id: number; a: Answer }) => void): void }

export function applyOps(t: Track, ops: TrackOp[]) {
  for (const o of ops)
    switch (o[0]) {
      case 'e': t.addEdge({ ...o[1] }); break;
      case '-e': t.removeEdge(o[1]); break;
      case 'w': t.setWire(o[1], o[2]); break;
      case 's': t.setSignal(o[1]); break;
      case '-s': t.removeSignal(o[1]); break;
      case 'p': t.addStop(o[1]); break;
      case '-p': t.removeStop(o[1]); break;
      case '.': t.settle(); break;
    }
}

/**
 * Hands route finding to other threads. A train always takes the same moment of game time to think, and by then the
 * answer has nearly always arrived. If it hasn't, it's worked out on the spot. Either way it's the same answer at the
 * same instant, so threads never change what happens in the world.
 */
export class ThreadedPlanner extends Planner {
  private searchers: Searcher[];
  private next = 1;
  private answers = new Map<number, Answer>();
  early = 0;
  late = 0;
  constructor(searchers: Searcher[]) {
    super();
    this.searchers = searchers;
    for (const s of searchers) s.listen(m => { if (this.waiting.has(m.id)) this.answers.set(m.id, m.a); });
  }
  private waiting = new Set<number>();
  override changed(ops: TrackOp[]) {
    const plain = ops.map(o => (o[0] === 'e' ? ['e', { ...o[1], block: undefined }] : o)) as TrackOp[];
    for (const s of this.searchers) s.post({ ops: plain });
  }
  override ask(sim: Sim, _train: number, q: Ask): () => Answer {
    const id = this.next++;
    this.waiting.add(id);
    // An answer that's never collected mustn't pile up.
    if (this.waiting.size > 20000) { const old = this.waiting.values().next().value!; this.waiting.delete(old); this.answers.delete(old); }
    this.searchers[id % this.searchers.length].post({ id, q });
    return () => {
      const a = this.answers.get(id);
      this.answers.delete(id);
      this.waiting.delete(id);
      if (a) { this.early++; return a; }
      this.late++;
      return sim.track.search(q);
    };
  }
}
