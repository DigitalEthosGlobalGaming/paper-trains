import { ENGINES } from '../../sim/data.ts';
import type { Scene } from '../render/scene.ts';
import { EFFECTS, render } from './effects.ts';
import { open, unlockOnGesture, type Desk } from './engine.ts';
import { Music } from './music.ts';

/** How many trains can be heard one by one. The rest are part of the bustle. */
const VOICES = 5;

/** Everything the player hears. It only listens: nothing in the game waits for it. */
export class Sound {
  private played = new Map<string, number>();
  private takes = new Map<string, AudioBuffer[]>();
  private music?: Music;
  private desk?: Desk;
  private bustle?: GainNode;
  /** The table to listen to, or nothing on the menu. */
  scene?: Scene;
  private gone = new Map<number, { s: number; beat: number; joint: number; v: number }>();
  private busy = 0;

  constructor() {
    unlockOnGesture();
    addEventListener('pointerup', e => { if ((e.target as Element).closest?.('button:not(:disabled), label, select')) this.play('click'); });
    // Its own timer, so the menu has music and a slow frame doesn't make it stutter.
    setInterval(() => this.tick(), 60);
  }
  play(name: string) { this.at(name, 1, 0); }
  /** Plays a sound so loud, and so far to the left or right. */
  at(name: string, level: number, pan = 0, speed = 1) {
    const desk = open(), recipe = EFFECTS[name];
    // Nothing is saved up to be heard all at once on coming back.
    if (!desk || !recipe || level < 0.03 || document.hidden) return;
    const now = desk.context.currentTime;
    if (now - (this.played.get(name) ?? -Infinity) < recipe.gap) return;
    this.played.set(name, now);
    const take = Math.floor(Math.random() * recipe.takes), source = desk.context.createBufferSource(), gain = desk.context.createGain(), side = desk.context.createStereoPanner();
    source.buffer = this.takes.get(name)?.[take] ?? this.make(desk, name, take);
    source.playbackRate.value = speed * (1 + (Math.random() * 2 - 1) * recipe.drift);
    gain.gain.value = Math.min(1, level); side.pan.value = Math.max(-0.8, Math.min(0.8, pan));
    source.connect(gain).connect(side).connect(desk.effects);
    source.onended = () => side.disconnect();
    source.start();
  }
  private make(desk: Desk, name: string, take: number) {
    const rate = desk.context.sampleRate, data = render(name, rate, take), buffer = desk.context.createBuffer(1, data.length, rate);
    buffer.getChannelData(0).set(data);
    let takes = this.takes.get(name);
    if (!takes) this.takes.set(name, (takes = []));
    return (takes[take] = buffer);
  }
  /** Works out one sound that hasn't been needed yet, so a busy moment doesn't have to. */
  private prepare(desk: Desk) { for (const [name, r] of Object.entries(EFFECTS)) for (let take = 0; take < r.takes; take++) if (!this.takes.get(name)?.[take]) return void this.make(desk, name, take); }

  /** The trains near the camera, by how far they've rolled: a breath for each beat of the wheels, and a click for each joint. */
  trains() {
    const { scene } = this;
    if (!scene || !open()) return;
    const v = scene.view, reach = Math.max(18, v.cfar * 0.8), loud = Math.min(1, (30 / v.cfar) ** 0.8), near: { id: number; d: number; x: number }[] = [];
    let moving = 0;
    for (const m of scene.trains.drawn.values()) {
      if (m.hidden) { this.gone.delete(m.id); continue; }
      const d = Math.hypot(m.x - v.cx, m.z - v.cz);
      if (d > reach) continue;
      if (m.v > 0.1) moving++;
      near.push({ id: m.id, d, x: m.x - v.cx });
    }
    this.busy = Math.min(1, scene.world.trains.size / 40);
    this.bustle?.gain.setTargetAtTime(v.cfar > 45 ? Math.min(0.05, moving * 0.004) : 0, this.desk!.context.currentTime, 0.6);
    if (v.cfar > 110) return;
    near.sort((a, b) => a.d - b.d);
    for (const { id, d, x } of near.slice(0, VOICES)) {
      const m = scene.trains.drawn.get(id)!, t = scene.world.trains.get(id)!;
      let g = this.gone.get(id);
      if (!g) this.gone.set(id, (g = { s: m.s, beat: 0, joint: 0, v: m.v }));
      const by = Math.max(0, Math.min(1, m.s - g.s)), level = loud * (1 - d / reach) ** 1.5, pan = x / reach;
      g.s = m.s; g.beat += by; g.joint += by;
      if (g.v > 0.3 && m.v < 0.05) this.at('sigh', level * 0.8, pan);
      if (g.v < 0.05 && m.v > 0.05 && Math.random() < 0.4) this.at(ENGINES[t.engine].fuel === 'coal' ? 'whistle' : 'horn', level * 0.7, pan);
      g.v = m.v;
      const beat = t.engine === 'electric' ? 1.6 : ENGINES[t.engine].fuel === 'diesel' ? 0.5 : t.engine === 'steam2' ? 0.95 : 0.75;
      // It works hardest when pulling away.
      if (g.beat >= beat) { g.beat = 0; this.at(t.engine === 'electric' ? 'whirr' : ENGINES[t.engine].fuel === 'diesel' ? 'putter' : t.engine === 'steam2' ? 'chuffBig' : 'chuff', level * (m.v < ENGINES[t.engine].speed * 0.8 ? 1 : 0.6), pan); }
      if (g.joint >= 2) { g.joint = 0; this.at('clack', level * 0.7, pan); }
      if (t.state === 'refuelling' && Math.random() < 0.05) this.at('pour', level, pan);
    }
    for (const id of this.gone.keys()) if (!scene.world.trains.has(id)) this.gone.delete(id);
  }

  private tick() {
    const desk = open();
    if (!desk) return;
    if (desk !== this.desk) {
      this.desk = desk;
      this.music = new Music(desk);
      // A quiet, far-off bustle for when there are too many trains to tell apart.
      const n = desk.context.createBufferSource(), f = desk.context.createBiquadFilter(), g = (this.bustle = desk.context.createGain());
      n.buffer = desk.noise; n.loop = true; f.type = 'bandpass'; f.frequency.value = 340; f.Q.value = 0.6; g.gain.value = 0;
      n.connect(f).connect(g).connect(desk.effects); n.start();
    }
    if (!this.scene) this.bustle?.gain.setTargetAtTime(0, desk.context.currentTime, 0.3);
    this.music!.tick(this.scene ? 'table' : 'menu', this.busy, desk.context.currentTime, (this.scene?.sky.night ?? 0) > 0.6);
    this.prepare(desk);
  }
}
