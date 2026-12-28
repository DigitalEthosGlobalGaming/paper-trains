import { isBoss, lastWave, waveDef, type SimEvent } from '@strongfold/sim';
import { powerTotals } from '../state/power.ts';
import type { World } from '../state/world.ts';
import { open, unlockOnGesture, type Desk } from './engine.ts';
import { EFFECTS, render } from './effects.ts';
import { Music, type Mood } from './music.ts';

/** Everything the player hears. It only listens: nothing in the game waits for it. */
export class Sound {
  /** The last time each effect played. */
  private played = new Map<string, number>();
  private music?: Music;
  private desk?: Desk;
  private world?: World;
  /** The sounds worked out so far, by name. */
  private takes = new Map<string, AudioBuffer[]>();

  constructor() {
    unlockOnGesture();
    // Any button, tab or card in the menus and panels clicks.
    window.addEventListener('pointerup', e => {
      if ((e.target as Element).closest?.('button:not(:disabled), label, select')) this.play('click');
    });
    // Its own timer, so the menu has music and a busy frame doesn't make it stutter.
    setInterval(() => this.tick(), 60);
  }

  /** The match to listen to, or undefined on the menu. */
  listen(world?: World) {
    this.world = world;
  }

  play(name: string) {
    const desk = open();
    const recipe = EFFECTS[name];
    if (!desk || !recipe) return;
    const now = desk.context.currentTime;
    if (now - (this.played.get(name) ?? -Infinity) < recipe.gap) return;
    this.played.set(name, now);
    const takes = this.takes.get(name);
    const take = Math.floor(Math.random() * recipe.takes);
    const source = desk.context.createBufferSource();
    source.buffer = takes?.[take] ?? this.make(desk, name, take);
    source.playbackRate.value = 1 + (Math.random() * 2 - 1) * recipe.drift;
    source.connect(desk.effects);
    source.onended = () => source.disconnect();
    source.start();
  }

  private make(desk: Desk, name: string, take: number) {
    const rate = desk.context.sampleRate;
    const data = render(name, rate, take);
    const buffer = desk.context.createBuffer(1, data.length, rate);
    buffer.getChannelData(0).set(data);
    let takes = this.takes.get(name);
    if (!takes) this.takes.set(name, (takes = []));
    return (takes[take] = buffer);
  }

  /** Works out one sound that hasn't been needed yet, so a busy first wave doesn't have to. */
  private prepare(desk: Desk) {
    for (const [name, recipe] of Object.entries(EFFECTS))
      for (let take = 0; take < recipe.takes; take++)
        if (!this.takes.get(name)?.[take]) return void this.make(desk, name, take);
  }

  event(e: SimEvent) {
    switch (e.type) {
      case 'shot':
        return this.play(e.kind);
      case 'phase':
        if (e.phase === 'wave') return this.play('wave');
        if (e.phase === 'won' || e.phase === 'lost') return this.play(e.phase);
        return this.play('cleared');
      case 'rejected':
        return;
      // A rival's loss in versus is theirs to hear.
      case 'leak':
        if (this.world && !this.world.losesLivesAt(e.plot)) return;
        return this.play('leak');
      // A patch of rock, not the end of a wave.
      case 'cleared':
        return this.play('rubble');
      default:
        return this.play(e.type);
    }
  }

  private tick() {
    const desk = open();
    if (!desk) return;
    if (desk !== this.desk) {
      this.desk = desk;
      this.music = new Music(desk);
    }
    this.music!.tick(mood(this.world));
    this.prepare(desk);
  }
}

function mood(w?: World): Mood {
  if (!w?.ready) return { where: 'menu', heat: 0, wave: 0, boss: false, charge: 0, dark: 0, grid: false };
  const { phase, wave } = w.now;
  const over = phase === 'won' || phase === 'lost';
  const def = waveDef(w.content, wave, w.config);
  const last = w.config.endless ? w.content.waves.length : lastWave(w.content, w.config);
  const power = powerTotals(w);
  let towers = 0;
  let dark = 0;
  w.structures.forEach((s, i) => {
    if ((w.seat >= 0 && s.owner !== w.seat) || !w.def(s).attack) return;
    towers++;
    if (w.dark(i)) dark++;
  });
  return {
    where: over ? 'quiet' : phase === 'wave' ? 'wave' : 'build',
    heat: Math.min(1, wave / Math.max(1, last)),
    wave,
    boss: !!def && isBoss(def),
    charge: power.room ? power.stored / power.room : 0,
    dark: phase === 'wave' && towers ? dark / towers : 0,
    grid: !over && power.made > 0,
  };
}
