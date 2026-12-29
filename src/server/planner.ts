import { Planner, type Sim, type TrackOp } from '../sim/sim.ts';
import type { Answer, Ask, Track } from '../sim/track.ts';

export type ToSearcher = { ops: TrackOp[] } | { id: number; q: Ask; /** Blocks and who has them, one after the other. */ busy: number[] };
export interface Searcher { post(m: ToSearcher): void; listen(f: (m: { id: number; a: Answer }) => void): void; /** Says if it stops working. */ failed?(f: () => void): void; stop?(): void }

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

/** A searcher that owes answers and has said nothing for this long, in real milliseconds, isn't coming back. */
const GONE = 10000;
/** That many checks have to have found nothing as well, so a computer that was asleep doesn't count. */
const CHECKS = 25;
interface Hand { to: Searcher; /** Questions it hasn't answered, and when it last answered or was given its first. */ owes: Map<number, Job>; heard: number; /** Blocks taken or left that it hasn't been told of. */ busy: Map<number, number> }
interface Job { id: number; train: number; q: Ask; hand?: Hand; checks: number; a?: Answer }

/**
 * Hands route finding to other threads. A train takes a moment of game time to think, and by then the answer has nearly
 * always arrived. If it hasn't, the train goes on waiting and the world carries on, so a slow search only ever holds up
 * the train that asked. That means a busy computer can change when a train sets off, though never where trains may go.
 * If a thread stops working its questions go to the others, and with none left they're answered on the spot.
 */
export class ThreadedPlanner extends Planner {
  override readonly remote = true;
  private hands: Hand[];
  private next = 1;
  private jobs = new Map<number, Job>();
  private clock: () => number;
  /** Answers that were there at the first check, and ones that took longer. */
  early = 0;
  late = 0;
  constructor(searchers: Searcher[], clock = () => performance.now()) {
    super();
    this.clock = clock;
    this.hands = searchers.map(to => ({ to, owes: new Map(), heard: 0, busy: new Map() }));
    for (const h of this.hands) {
      h.to.listen(m => { h.heard = clock(); const j = h.owes.get(m.id); if (j) { j.a = m.a; h.owes.delete(m.id); } });
      h.to.failed?.(() => this.drop(h));
    }
  }
  override changed(ops: TrackOp[]) {
    const plain = ops.map(o => (o[0] === 'e' ? ['e', { ...o[1], block: undefined }] : o)) as TrackOp[];
    for (const h of this.hands) h.to.post({ ops: plain });
  }
  override traffic(busy: Map<number, number>) { for (const h of this.hands) for (const [b, who] of busy) h.busy.set(b, who); }
  override ask(sim: Sim, train: number, q: Ask): () => Answer | undefined {
    const j: Job = { id: this.next++, train, q, checks: 0 };
    this.jobs.set(train, j);
    this.give(j);
    return () => {
      j.checks++;
      if (!j.a && j.hand && j.checks > CHECKS && this.clock() - j.hand.heard > GONE) this.drop(j.hand);
      if (!j.a && !j.hand) j.a = sim.track.search(q);
      if (!j.a) return;
      if (this.jobs.get(train) === j) this.jobs.delete(train);
      if (j.checks > 1) this.late++; else this.early++;
      return j.a;
    };
  }
  /** Gives a question to whoever has the least to do, along with the traffic they haven't heard about. */
  private give(j: Job) {
    let h: Hand | undefined;
    for (const x of this.hands) if (!h || x.owes.size < h.owes.size) h = x;
    j.hand = h;
    if (!h) return;
    if (!h.owes.size) h.heard = this.clock();
    h.owes.set(j.id, j);
    const busy = [...h.busy].flat();
    h.busy.clear();
    h.to.post({ id: j.id, q: j.q, busy });
  }
  private drop(h: Hand) {
    if (!this.hands.includes(h)) return;
    this.hands = this.hands.filter(x => x !== h);
    h.to.stop?.();
    for (const j of h.owes.values()) { j.checks = 0; j.hand = undefined; if (this.jobs.get(j.train) === j) this.give(j); }
  }
}
