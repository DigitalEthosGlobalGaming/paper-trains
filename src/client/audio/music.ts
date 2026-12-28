import { Band } from './band.ts';
import type { Desk } from './engine.ts';
import type { PieceName } from './score.ts';

export interface Mood {
  where: 'menu' | 'build' | 'wave' | 'quiet';
  /** How far into the match, from 0 to 1. Later waves are faster and fuller. */
  heat: number;
  /** Which wave is on, or coming next. */
  wave: number;
  /** Whether that wave is a boss's. */
  boss: boolean;
  /** Stored energy, from 0 to 1. The grid hums higher the fuller it is. */
  charge: number;
  /** How much of the player's defence is out of power, from 0 to 1. */
  dark: number;
  /** Whether there's a grid to hear at all. */
  grid: boolean;
}

/** The piece for a moment. A finished match is left to its jingle. */
export function pieceFor(mood: Mood): PieceName | undefined {
  if (mood.where === 'quiet') return undefined;
  if (mood.where === 'menu') return 'menu';
  if (mood.where === 'build') return mood.wave % 2 ? 'paper' : 'string';
  if (mood.boss) return 'boss';
  return mood.heat > 0.5 ? 'last' : 'hold';
}

/** The band, and the hum of the grid under it. */
export class Music {
  private desk: Desk;
  private band: Band;
  private hum: { osc: OscillatorNode; gain: GainNode };
  private drone: { gain: GainNode };

  constructor(desk: Desk) {
    this.desk = desk;
    this.band = new Band(desk.context, desk.music);
    this.hum = this.held('sine', 60, desk.effects);
    // A low beating pair, heard only when the lights go out.
    const low = this.held('sawtooth', 43, desk.effects, 220);
    const beside = desk.context.createOscillator();
    beside.type = 'sawtooth';
    beside.frequency.value = 45.5;
    beside.connect(low.input);
    beside.start();
    this.drone = low;
  }
  private held(type: OscillatorType, hz: number, out: AudioNode, cutoff = 0) {
    const { context } = this.desk;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.value = hz;
    const gain = context.createGain();
    gain.gain.value = 0;
    let input: AudioNode = gain;
    if (cutoff) {
      const filter = context.createBiquadFilter();
      filter.frequency.value = cutoff;
      filter.connect(gain);
      input = filter;
    }
    osc.connect(input);
    gain.connect(out);
    osc.start();
    return { osc, gain, input };
  }

  /** Call often. Schedules the notes that are about to be due. */
  tick(mood: Mood) {
    const { context } = this.desk;
    const now = context.currentTime;
    const ease = (p: AudioParam, v: number, time = 0.4) => p.setTargetAtTime(v, now, time);
    ease(this.hum.gain.gain, mood.grid ? 0.02 + mood.charge * 0.035 : 0);
    ease(this.hum.osc.frequency, 55 + mood.charge * 75);
    ease(this.drone.gain.gain, mood.dark > 0.25 ? 0.05 + mood.dark * 0.1 : 0, 0.8);

    this.band.muffle(mood.dark > 0.25 ? mood.dark : 0);
    this.band.play(pieceFor(mood), mood.heat);
  }
}
