/**
 * The cheat card, behind the ` key. Money and unlocks go through the world like anything else a player does. The time and
 * weather are only what's drawn, so they change on this screen and nobody else's.
 */
import type { Game } from '../game.ts';
import type { Weather } from '../render/sky.ts';
import { button, div, el, icon } from './dom.ts';

const TIMES: [string, number?][] = [['Auto'], ['Morning', 0.14], ['Noon', 0.35], ['Evening', 0.65], ['Night', 0.83]];
const WEATHERS: [string, Weather?][] = [['Auto'], ['Clear', 'clear'], ['Cloudy', 'cloudy'], ['Rain', 'rain'], ['Mist', 'mist']];

export class Debug {
  readonly root = div('debug paper-card');
  private game: Game;
  constructor(game: Game) { this.game = game; this.root.hidden = true; }
  get shown() { return !this.root.hidden; }
  toggle() {
    const { game } = this;
    if (this.shown) return this.close();
    // Your own world is yours to meddle with. A shared one has to have been started with cheats on.
    if (!game.host.local && !game.world.cheats) return game.no('Cheats are off on this server');
    this.root.hidden = false;
    this.draw();
  }
  close() { this.root.hidden = true; }
  private draw() {
    const { world: w, scene } = this.game, force = scene.force;
    const cheat = (c: { money?: number; unlock?: boolean; points?: number; hurry?: boolean }) => () => void w.order({ k: 'cheat', ...c }).then(r => { if (r.why) this.game.no(r.why); });
    const pick = <T,>(label: string, list: [string, T?][], now: T | undefined, set: (v?: T) => void) => div('pick', el('b', {}, label), ...list.map(([name, v]) => button(name, () => { set(v); this.draw(); }, `btn small${now === v ? ' main' : ' light'}`, { 'aria-pressed': String(now === v) })));
    const slider = el('input', { type: 'range', min: '0', max: '1', step: '0.005', value: String(force.time ?? scene.sky.time), title: 'Time of day' });
    slider.oninput = () => { force.time = Number(slider.value); };
    slider.onchange = () => this.draw();
    this.root.replaceChildren(
      div('head', el('h3', {}, 'Cheats'), button('', () => this.close(), icon('close'), { title: 'Close', 'aria-label': 'Close' })),
      div('pick', button('+100,000 coins', cheat({ money: 100000 }), 'btn small'), button('+50 Prestige', cheat({ points: 50 }), 'btn small'), button('Finish research', cheat({ hurry: true }), 'btn small'), button('Unlock everything', cheat({ unlock: true }), 'btn small')),
      pick('Time', TIMES, force.time, v => { force.time = v; }),
      slider,
      pick('Weather', WEATHERS, force.weather, v => { force.weather = v; }),
    );
  }
}
