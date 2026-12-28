import type { Desk } from './engine.ts';

export interface Note {
  /** Hertz, at the start and where it slides to. */
  from: number;
  to?: number;
  wave?: OscillatorType;
  length: number;
  level: number;
  /** Seconds from now. */
  after?: number;
  attack?: number;
}

/** Rises quickly, then dies away, then disconnects itself. */
function envelope(desk: Desk, out: AudioNode, level: number, at: number, length: number, attack = 0.005) {
  const gain = desk.context.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(level, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(length, attack + 0.01));
  gain.connect(out);
  return gain;
}

export function tone(desk: Desk, out: AudioNode, n: Note) {
  const at = desk.context.currentTime + (n.after ?? 0);
  const osc = desk.context.createOscillator();
  osc.type = n.wave ?? 'sine';
  osc.frequency.setValueAtTime(n.from, at);
  if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, at + n.length);
  const gain = envelope(desk, out, n.level, at, n.length, n.attack);
  osc.connect(gain);
  osc.onended = () => gain.disconnect();
  osc.start(at);
  osc.stop(at + n.length + 0.05);
}

export interface Burst {
  length: number;
  level: number;
  /** What the noise is filtered to, and where that slides. */
  from: number;
  to?: number;
  filter?: BiquadFilterType;
  after?: number;
  attack?: number;
}

export function noise(desk: Desk, out: AudioNode, b: Burst) {
  const at = desk.context.currentTime + (b.after ?? 0);
  const source = desk.context.createBufferSource();
  source.buffer = desk.noise;
  source.loop = true;
  const filter = desk.context.createBiquadFilter();
  filter.type = b.filter ?? 'lowpass';
  filter.frequency.setValueAtTime(b.from, at);
  if (b.to) filter.frequency.exponentialRampToValueAtTime(b.to, at + b.length);
  const gain = envelope(desk, out, b.level, at, b.length, b.attack);
  source.connect(filter).connect(gain);
  source.onended = () => gain.disconnect();
  source.start(at, Math.random() * 0.5);
  source.stop(at + b.length + 0.05);
}
