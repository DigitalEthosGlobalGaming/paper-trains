import { Band } from './band.ts';
import type { Desk } from './engine.ts';
import type { PieceName } from './score.ts';

const CALM: PieceName[] = ['paper', 'menu', 'string'];
/** Seconds a piece goes on for, and the quiet after it. People play this for hours, so music comes and goes. */
const PLAYS = 170, RESTS = 45;

export class Music {
  private band: Band;
  private at = 0;
  private turn = 0;
  private was = 0;
  constructor(desk: Desk) { this.band = new Band(desk.context, desk.music); }
  /** Call often. `busy` is how much is going on, 0 to 1, and fills out the band. */
  tick(where: 'menu' | 'table', busy: number, now: number) {
    const dt = Math.min(1, now - this.was);
    this.was = now;
    if (where === 'menu') { this.at = 0; return this.band.play('menu', 0.1); }
    this.at += dt;
    if (this.at > PLAYS + RESTS) { this.at = 0; this.turn++; }
    this.band.play(this.at < PLAYS ? CALM[this.turn % CALM.length] : undefined, 0.15 + busy * 0.6);
  }
}
