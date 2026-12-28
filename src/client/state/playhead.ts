/**
 * Chooses which moment of the match to draw. Snapshots arrive unevenly: each takes a different time to get
 * here, and after a stall several turn up at once. So the picture runs a little behind the server, just far
 * enough that the next snapshot has nearly always arrived before it's needed, and it catches up or falls back
 * by playing slightly faster or slower, never by jumping.
 *
 * All times are in seconds. `match` is how far into the match a snapshot is, as the server's clock would have
 * it at this speed. `at` is this device's clock.
 */
export const PLAYHEAD = {
  /** How long arrivals are remembered. */
  window: 6,
  /** Never closer behind the newest snapshot than one gap between them plus this. */
  slack: 0.015,
  /** The most it will fall behind for a bad connection. */
  longest: 1.4,
  /** How far it runs on past the newest snapshot, guessing, before it stands still. */
  coast: 0.4,
  /** Share of snapshots that should be in time. */
  inTime: 0.97,
  /** How much faster or slower than life it plays while correcting. */
  stretch: 0.2,
  /** Further out than this and it jumps: a hidden tab, or a very long stall. */
  lost: 2.5,
};

export class Playhead {
  /** How long each recent snapshot took, plus however far apart the two clocks are. */
  private seen: { at: number; took: number }[] = [];
  private newest = 0;
  /** The last few gaps between snapshots. An extra one can follow hard on another, so the longest counts. */
  private gaps: number[] = [];
  private delay = 0;
  private drawn = 0;
  private last = -1;

  reset() {
    this.seen = [];
    this.delay = 0;
    this.last = -1;
    this.gaps = [];
  }

  arrive(match: number, at: number) {
    if (this.seen.length && match > this.newest) this.gaps.push(Math.min(0.5, match - this.newest));
    if (this.gaps.length > 6) this.gaps.shift();
    this.newest = match;
    this.seen.push({ at, took: at - match });
    while (this.seen[0].at < at - PLAYHEAD.window) this.seen.shift();
  }

  /** How far behind a perfectly quick connection the picture is running. */
  get behind() {
    return this.delay;
  }

  /** The moment to draw now. */
  advance(at: number): number {
    if (!this.seen.length) return this.drawn;
    const took = this.seen.map(s => s.took).sort((a, b) => a - b);
    const quickest = took[0];
    const late = took[Math.floor((took.length - 1) * PLAYHEAD.inTime)] - quickest;
    const want = Math.min(
      PLAYHEAD.longest,
      (this.gaps.length ? Math.max(...this.gaps) : 0.1) + late + PLAYHEAD.slack,
    );
    const step = this.last < 0 ? 0 : Math.max(0, at - this.last);
    this.last = at;
    // Fall back quickly when the connection gets worse, and creep forward again once it has stayed good.
    if (!this.delay) this.delay = want;
    else if (want > this.delay) this.delay = Math.min(want, this.delay + step);
    else this.delay = Math.max(want, this.delay - step * 0.05);

    const ideal = at - quickest - this.delay;
    this.drawn += step;
    const off = ideal - this.drawn;
    if (!step || Math.abs(off) > PLAYHEAD.lost) this.drawn = ideal;
    else {
      const most = step * PLAYHEAD.stretch;
      this.drawn += Math.max(-most, Math.min(most, off * step * 3));
    }
    // Past the newest snapshot it's guesswork, which only holds for a moment. Waiting after that means a stall
    // is followed by playing a little fast until it has caught up, and never by a jump.
    return (this.drawn = Math.min(this.drawn, this.newest + PLAYHEAD.coast));
  }
}
