import { RATE, renderNote, sustains, unpitched } from './instruments.ts';
import { bar, barSeconds, PIECES, type PieceName, type Played } from './score.ts';

/** How far ahead notes are handed to the speakers, in seconds. */
const AHEAD = 0.3;
/** How many samples of notes are kept, about 30 MB. The oldest go first. */
const KEPT = 8_000_000;
/** The room the band plays in: how long its echo lasts, and how much of it there is. */
const ROOM = { seconds: 1.4, wet: 0.22 };
/** Brings the whole band up to about where the old music sat in the mix. */
const LOUD = 0.75;

interface Voice {
  name: PieceName;
  gain: GainNode;
  /** The bar being played, its notes still to come, and when it began. */
  notes: Played[];
  start: number;
}

/** Plays the pieces in the score, one at a time, fading from one to the next. */
export class Band {
  private context: BaseAudioContext;
  private input: GainNode;
  private filter: BiquadFilterNode;
  private level: GainNode;
  private voice?: Voice;
  /** Where each piece had got to, so it carries on from there next time. */
  private bars = new Map<PieceName, number>();
  private notes = new Map<string, AudioBuffer>();
  private kept = 0;

  constructor(context: BaseAudioContext, out: AudioNode) {
    this.context = context;
    this.input = context.createGain();
    this.input.gain.value = LOUD;
    this.filter = context.createBiquadFilter();
    this.filter.frequency.value = 12000;
    this.level = context.createGain();
    this.input.connect(this.filter).connect(this.level).connect(out);
    const echo = context.createConvolver();
    echo.buffer = this.room();
    const wet = context.createGain();
    wet.gain.value = ROOM.wet;
    this.level.connect(echo).connect(wet).connect(out);
  }

  private room() {
    const { sampleRate } = this.context;
    const buffer = this.context.createBuffer(2, Math.floor(ROOM.seconds * sampleRate), sampleRate);
    for (let side = 0; side < 2; side++) {
      const data = buffer.getChannelData(side);
      let soft = 0;
      for (let i = 0; i < data.length; i++) {
        soft += 0.5 * (Math.random() * 2 - 1 - soft);
        data[i] = soft * (1 - i / data.length) ** 3;
      }
    }
    return buffer;
  }

  /** How muffled the band is, from 0 to 1, for when the lights go out. */
  muffle(by: number) {
    const now = this.context.currentTime;
    this.filter.frequency.setTargetAtTime(12000 * (450 / 12000) ** by, now, 0.5);
    this.level.gain.setTargetAtTime(1 - by * 0.45, now, 0.5);
  }

  /** Call often, with the piece that fits the moment or nothing for silence. */
  play(name: PieceName | undefined, heat: number) {
    const now = this.context.currentTime;
    if (this.voice?.name !== name) this.change(name);
    const voice = this.voice;
    if (!voice) return;
    const piece = PIECES[voice.name];
    // Coming back after a pause, don't play everything that was missed.
    if (voice.start + barSeconds(piece) < now - 0.5) {
      voice.start = now - barSeconds(piece);
      voice.notes = [];
    }
    // One note ahead is worked out on each call, so a new instrument doesn't stall a frame.
    const coming = voice.notes.find(n => !this.notes.has(this.key(n)));
    if (coming) this.note(coming);
    for (;;) {
      if (!voice.notes.length) {
        const next = voice.start + barSeconds(piece);
        if (next > now + AHEAD) return;
        const number = this.bars.get(voice.name) ?? 0;
        this.bars.set(voice.name, number + 1);
        voice.start = next;
        voice.notes = bar(piece, number, heat);
        continue;
      }
      const due = voice.start + voice.notes[0].at;
      if (due > now + AHEAD) return;
      const note = voice.notes.shift()!;
      if (due > now - 0.05) this.sound(voice, note, Math.max(now, due));
    }
  }

  private change(name: PieceName | undefined) {
    const { context } = this;
    const now = context.currentTime;
    const old = this.voice;
    if (old) {
      old.gain.gain.setTargetAtTime(0, now, 0.3);
      setTimeout(() => old.gain.disconnect(), 3000);
    }
    this.voice = undefined;
    if (!name) return;
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, now, 0.15);
    gain.connect(this.input);
    this.voice = { name, gain, notes: [], start: now + 0.1 - barSeconds(PIECES[name]) };
  }

  /** Drums sound the same whatever the note, and most notes ring as long as they like. */
  private key(n: Played) {
    const midi = unpitched(n.instrument) ? 60 : n.midi;
    return `${n.instrument} ${midi} ${sustains(n.instrument) ? n.seconds.toFixed(2) : 0}`;
  }

  private note(n: Played) {
    const key = this.key(n);
    let buffer = this.notes.get(key);
    if (buffer) {
      // Back to the end of the queue for throwing away.
      this.notes.delete(key);
    } else {
      const data = renderNote(n.instrument, unpitched(n.instrument) ? 60 : n.midi, n.seconds);
      buffer = this.context.createBuffer(1, data.length, RATE);
      buffer.copyToChannel(data, 0);
      this.kept += data.length;
    }
    this.notes.set(key, buffer);
    for (const [old, b] of this.notes) {
      if (this.kept <= KEPT) break;
      this.notes.delete(old);
      this.kept -= b.length;
    }
    return buffer;
  }

  private sound(voice: Voice, n: Played, at: number) {
    const { context } = this;
    const source = context.createBufferSource();
    source.buffer = this.note(n);
    const gain = context.createGain();
    gain.gain.value = n.level;
    const pan = context.createStereoPanner();
    pan.pan.value = n.pan;
    source.connect(gain).connect(pan).connect(voice.gain);
    source.onended = () => pan.disconnect();
    source.start(at);
  }
}
