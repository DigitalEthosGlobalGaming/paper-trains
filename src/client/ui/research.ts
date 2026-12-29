/** The research map: a toy railway where every unlock is a station. Points are spent to run a line on to the next one. */
import { LINES, open, owns, STATION, STATIONS, type LineId, type Station } from '../../sim/progress.ts';
import type { Game } from '../game.ts';
import { button, div, el, fill, pic, span } from './dom.ts';
import { wordsFor } from './editor.ts';
import { picture } from './icons.ts';

const NS = 'http://www.w3.org/2000/svg';
function draw(tag: string, a: Record<string, string | number> = {}, ...kids: (Node | string)[]) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
  e.append(...kids);
  return e;
}
const W = 1010, H = 410;
const spot = (s: { x: number; y: number }): [number, number] => [120 + (s.x - 1) * 94, 50 + s.y * 80];
const depot = (y: number): [number, number] => [34, 50 + y * 80];
/** Where each line sets out from. */
const START: Record<LineId, number> = { engines: 0, speed: 1, accel: 2, load: 3, cards: 4 };
/** The track into a station: along the level, then across on the slant, as a metro map goes. */
function way([ax, ay]: [number, number], [bx, by]: [number, number]) {
  const d = Math.abs(by - ay);
  return d ? `M${ax} ${ay}H${Math.max(ax, bx - d - 14)}L${bx - 14} ${by}H${bx}` : `M${ax} ${ay}H${bx}`;
}
const before = (s: Station, need?: string): [number, number] => (need ? spot(STATION[need]) : depot(START[s.line]));

export class Research {
  readonly body: HTMLElement;
  private chosen = '';
  private map = div('metro');
  private about = div('station-about');
  private points = div('points big');
  /** The line the little train was last sent down, and where it's got to. */
  private at?: [number, number];
  private path?: string;
  private game: Game;
  constructor(game: Game) {
    this.game = game;
    this.body = div('research-map', this.points, this.map, this.about);
    const has = game.world.me.has, ready = STATIONS.filter(s => !owns(has, s) && open(has, s)).sort((a, b) => a.cost - b.cost);
    this.chosen = (ready[0] ?? STATIONS[0]).id;
  }
  private pick(id: string) { this.chosen = id; this.live(); }
  private async buy(s: Station) {
    const { game } = this, r = await game.world.order({ k: 'research', what: s.id });
    if (r.why) return game.no(r.why);
    this.path = way(before(s, s.needs[0]), spot(s));
    this.at = spot(s);
    game.feel.play('sticker', 'small', undefined, { sound: 'done', mine: true });
    game.desk.refresh();
    this.live();
  }
  live() {
    const w = this.game.world, me = w.me, has = me.has, points = me.points;
    fill(this.points, String(points), () => [el('i', { className: 'point' }), span('', String(points)), span('note', points === 1 ? 'research point' : 'research points')]);
    const state = (s: Station) => (owns(has, s) ? 'owned' : !open(has, s) ? 'down' : s.cost <= points ? 'ready' : 'near');
    fill(this.map, `${STATIONS.map(state)}${this.chosen}`, () => {
      const lines: SVGElement[] = [], stations: SVGElement[] = [];
      for (const s of STATIONS) {
        const [x, y] = spot(s), now = state(s), colour = LINES[s.line].colour;
        for (const need of s.needs.length ? s.needs : [undefined]) lines.push(draw('path', { d: way(before(s, need), [x, y]), class: `rail ${now === 'owned' ? 'laid' : ''}`, stroke: colour }));
        const hidden = now === 'down', named = s.line === 'engines' || s.line === 'cards';
        const g = draw('g', { class: `station ${now}${this.chosen === s.id ? ' chosen' : ''}`, transform: `translate(${x} ${y})`, role: 'button', tabindex: 0, 'aria-label': hidden ? 'A station not reached yet' : `${s.name}, ${now === 'owned' ? 'yours' : `${s.cost} points`}` },
          draw('circle', { r: 21, class: 'halo' }),
          draw('circle', { r: 15, class: 'stop', stroke: colour, fill: now === 'owned' ? colour : '' }),
          draw('text', { class: 'mark', y: 5 }, hidden ? '?' : now === 'owned' ? '✓' : String(s.cost)),
          ...(named && !hidden ? [draw('text', { class: 'name', y: 34 }, s.name.split(',')[0])] : []));
        g.addEventListener('click', () => this.pick(s.id));
        g.addEventListener('keydown', e => { const k = (e as KeyboardEvent).key; if (k === 'Enter' || k === ' ') { e.preventDefault(); e.stopPropagation(); this.pick(s.id); (this.map.querySelector('.chosen') as SVGElement | null)?.focus(); } });
        stations.push(g);
      }
      const names = (Object.keys(LINES) as LineId[]).map(l => draw('text', { class: 'line-name', x: 12, y: depot(START[l])[1] - 20, fill: LINES[l].colour }, LINES[l].name));
      const train = draw('g', { class: 'engine' }, draw('rect', { x: -15, y: -27, width: 22, height: 13, rx: 2 }), draw('rect', { x: 3, y: -33, width: 9, height: 19, rx: 2 }), draw('rect', { x: -10, y: -34, width: 5, height: 8 }), draw('circle', { cx: -8, cy: -13, r: 4 }), draw('circle', { cx: 6, cy: -13, r: 4 }));
      if (this.path) {
        train.style.offsetPath = `path('${this.path}')`; train.style.offsetRotate = '0deg';
        train.animate([{ offsetDistance: '0%' }, { offsetDistance: '100%' }], { duration: 900, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'forwards' });
        this.path = undefined;
      } else if (this.at) train.setAttribute('transform', `translate(${this.at})`);
      else train.style.display = 'none';
      return [draw('svg', { viewBox: `0 0 ${W} ${H}` }, ...lines, ...names, ...(Object.keys(LINES) as LineId[]).map(l => draw('circle', { cx: depot(START[l])[0], cy: depot(START[l])[1], r: 7, fill: LINES[l].colour })), ...stations, train)];
    });
    const s = STATION[this.chosen], now = state(s);
    fill(this.about, `${s.id}${now}${points >= s.cost}`, () => {
      if (now === 'down') return [div('words', span('title', 'Further down the line'), span('', `Reach ${s.needs.filter(n => !owns(has, STATION[n])).map(n => (open(has, STATION[n]) ? STATION[n].name : 'the stations before it')).join(' and ')} first.`))];
      const look = s.card ? wordsFor(s.card.looks) : undefined;
      return [pic(picture(s.picture), '', 'pic big'), div('words', span('title', s.name), span('', s.does), look && div(`looks ${look.family}`, look.text)),
        now === 'owned' ? span('yours', 'Yours') : button(`Unlock for ${s.cost}`, () => void this.buy(s), 'btn main', { disabled: now !== 'ready' })];
    });
  }
}
