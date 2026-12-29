/** The research map: a toy railway where every unlock is a station. Points are spent to run a line on to the next one. */
import { LINES, open, owns, researchSeconds, shown, station, UPGRADES, type LineId, type Station } from '../../sim/progress.ts';
import type { Game } from '../game.ts';
import { art, prestigeIcon } from './art.ts';
import { bar, button, div, el, fill, pic, span } from './dom.ts';
import { wordsFor } from './editor.ts';
import { picture } from './icons.ts';

const NS = 'http://www.w3.org/2000/svg';
function draw(tag: string, a: Record<string, string | number> = {}, ...kids: (Node | string)[]) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
  e.append(...kids);
  return e;
}
const W = 1180, H = 490;
const spot = (s: { x: number; y: number }): [number, number] => [180 + (s.x - 1) * 94, 50 + s.y * 80];
const depot = (y: number): [number, number] => [122, 50 + y * 80];
/** Where each line sets out from. */
const START: Record<LineId, number> = { engines: 0, speed: 1, accel: 2, load: 3, cards: 4, land: 5 };
/** The track into a station: along the level, then across on the slant, as a metro map goes. */
function way([ax, ay]: [number, number], [bx, by]: [number, number]) {
  const d = Math.abs(by - ay);
  return d ? `M${ax} ${ay}H${Math.max(ax, bx - d - 14)}L${bx - 14} ${by}H${bx}` : `M${ax} ${ay}H${bx}`;
}
/** Past the end of an upgrade line there's one spot, which shows whichever step is next. */
const further = (s: Station) => s.line in UPGRADES && s.x > UPGRADES[s.line as keyof typeof UPGRADES].levels;
const before = (s: Station, need?: string): [number, number] => (further(s) ? spot({ x: s.x - 1, y: s.y }) : need ? spot(station(need)!) : depot(START[s.line]));
/** How long something takes, as a person would say it. */
export function span_(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds)), m = Math.floor(s / 60);
  return m ? `${m}:${String(s % 60).padStart(2, '0')}` : `${s}s`;
}
const image = (url: string, size: number, x = -size / 2, y = -size / 2) => draw('image', { href: url, x, y, width: size, height: size });

/** A station's own icon: by its name, or by its line for the upgrades. */
const iconFor = (s: Station) => art(`icon-${s.id}`) ?? art(`icon-${s.line}`) ?? picture(s.picture);
type State = 'owned' | 'building' | 'down' | 'ready' | 'near';
const DISC: Record<State, string> = { owned: 'disc-sage', building: 'disc-mustard', down: 'disc-grey', ready: 'disc-mustard', near: 'disc-cream' };

/** A station's disc and what's on it. */
function marks(s: Station, state: State, colour: string): Node[] {
  const meet = s.needs.length > 1 ? art('interchange') : undefined, disc = meet ?? art(DISC[state]), out: Node[] = [];
  if (disc) out.push(image(disc, meet ? 42 : 36), draw('circle', { r: meet ? 21 : 18, class: 'rim', stroke: colour }));
  else {
    out.push(draw('circle', { r: 15, class: 'stop', stroke: colour, fill: state === 'owned' ? colour : '' }));
    if (s.needs.length > 1) out.push(draw('circle', { r: 10, class: 'ring', stroke: colour }));
  }
  const text = (t: string) => draw('text', { class: 'mark', y: 5 }, t);
  if (state === 'owned') { const tick = art('tick'); out.push(tick ? image(tick, 22) : text('✓')); }
  else if (state === 'building') { const glass = art('hourglass'); out.push(glass ? image(glass, 22) : draw('path', { class: 'glass', d: 'M-5 -7H5L0 0L5 7H-5L0 0Z' })); }
  else if (state === 'down') out.push(text('?'));
  else { const badge = art('badge'); if (badge) out.push(image(badge, 24)); out.push(text(String(s.cost))); }
  return out;
}

/** The little engine and wagon, standing on the line with its wheels at 0. */
function engine(): SVGElement {
  const loco = art('engine'), wagon = art('wagon');
  if (loco) return draw('g', { class: 'engine' }, ...(wagon ? [image(wagon, 26, -36, -38)] : []), image(loco, 30, -12, -42));
  return draw('g', { class: 'engine' }, draw('rect', { x: -34, y: -26, width: 17, height: 12, rx: 2 }), draw('circle', { cx: -30, cy: -13, r: 3 }), draw('circle', { cx: -21, cy: -13, r: 3 }),
    draw('rect', { x: -15, y: -27, width: 22, height: 13, rx: 2 }), draw('rect', { x: 3, y: -33, width: 9, height: 19, rx: 2 }), draw('rect', { x: -10, y: -34, width: 5, height: 8 }), draw('circle', { cx: -8, cy: -13, r: 4 }), draw('circle', { cx: 6, cy: -13, r: 4 }));
}

export class Research {
  readonly body: HTMLElement;
  private chosen = '';
  private map = div('metro');
  private about = div('station-about');
  private points = div('points big');
  private train = engine();
  private game: Game;
  constructor(game: Game) {
    this.game = game;
    this.body = div('research-map', this.points, this.map, this.about);
    const has = game.world.me.has, ready = shown(has).filter(s => !owns(has, s) && open(has, s)).sort((a, b) => a.cost - b.cost);
    this.chosen = game.world.me.research?.what ?? (ready[0] ?? shown(has)[0]).id;
  }
  private pick(id: string) { this.chosen = id; this.live(); }
  private async buy(s: Station) {
    const { game } = this, r = await game.world.order({ k: 'research', what: s.id });
    if (r.why) return game.no(r.why);
    game.feel.play('done', 'small', undefined, { sound: 'done', mine: true });
    game.desk.refresh();
    this.live();
  }
  live() {
    const w = this.game.world, me = w.me, has = me.has, points = me.points, now = me.research;
    fill(this.points, String(points), () => [prestigeIcon(), span('', String(points)), span('note', 'Prestige')]);
    const state = (s: Station): State => (owns(has, s) ? 'owned' : now?.what === s.id ? 'building' : !open(has, s) ? 'down' : s.cost <= points ? 'ready' : 'near');
    const all = shown(has);
    fill(this.map, `${all.map(s => s.id + state(s))}${this.chosen}`, () => {
      const lines: SVGElement[] = [], stations: SVGElement[] = [];
      for (const s of all) {
        const [x, y] = spot(s), at = state(s), colour = LINES[s.line].colour;
        for (const need of s.needs.length ? s.needs : [undefined]) lines.push(draw('path', { d: way(before(s, need), [x, y]), class: `rail ${at === 'owned' ? 'laid' : ''}`, stroke: colour }));
        const hidden = at === 'down', named = s.line === 'engines' || s.line === 'cards' || s.line === 'land';
        const said = hidden ? 'A station not reached yet' : `${s.name}, ${at === 'owned' ? 'yours' : at === 'building' ? 'being researched' : `${s.cost} Prestige`}`;
        const g = draw('g', { class: `station ${at}${this.chosen === s.id ? ' chosen' : ''}`, transform: `translate(${x} ${y})`, role: 'button', tabindex: 0, 'aria-label': said },
          draw('circle', { r: 22, class: 'halo' }), ...marks(s, at, colour),
          ...(named && !hidden ? [draw('text', { class: 'name', y: 34 }, s.name.split(',')[0])] : []));
        g.addEventListener('click', () => this.pick(s.id));
        g.addEventListener('keydown', e => { const k = (e as KeyboardEvent).key; if (k === 'Enter' || k === ' ') { e.preventDefault(); e.stopPropagation(); this.pick(s.id); (this.map.querySelector('.chosen') as SVGElement | null)?.focus(); } });
        stations.push(g);
      }
      const names = (Object.keys(LINES) as LineId[]).map(l => draw('text', { class: 'line-name', x: 8, y: depot(START[l])[1] + 5, fill: LINES[l].colour }, LINES[l].name));
      return [draw('svg', { viewBox: `0 0 ${W} ${H}` }, ...lines, ...names, ...(Object.keys(LINES) as LineId[]).map(l => draw('circle', { cx: depot(START[l])[0], cy: depot(START[l])[1], r: 7, fill: LINES[l].colour })), ...stations, this.train)];
    });
    // The engine is as far along the line to its station as the research is done.
    const going = now && station(now.what), part = now ? Math.min(1, Math.max(0, (w.now - now.from) / (now.till - now.from))) : 0;
    this.train.style.display = going ? '' : 'none';
    if (going) {
      const path = draw('path', { d: way(before(going, going.needs[0]), spot(going)) }) as SVGPathElement, p = path.getPointAtLength(path.getTotalLength() * part);
      this.train.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
    }
    const s = station(this.chosen) ?? all[0], at = state(s), left = now ? now.till - w.now : 0;
    fill(this.about, `${s.id}${at}${points >= s.cost}${now ? `${now.what}${Math.ceil(left)}` : ''}`, () => {
      if (at === 'down') {
        const lock = art('padlock');
        return [lock && pic(lock, '', 'pic big'), div('words', span('title', 'Further down the line'), span('', `Reach ${s.needs.filter(n => !owns(has, station(n)!)).map(n => (open(has, station(n)!) ? station(n)!.name : 'the stations before it')).join(' and ')} first.`))];
      }
      const look = s.card ? wordsFor(s.card.looks) : undefined;
      const words = div('words', span('title', s.name), span('', s.does), further(s) && span('note', 'This line carries on for ever, in smaller steps.'), look && div(`looks ${look.family}`, look.text),
        at === 'ready' || at === 'near' ? span('note', now ? `${going!.name} is being researched. One thing at a time.` : `Takes ${span_(researchSeconds(s))}.`) : undefined);
      let end: HTMLElement;
      if (at === 'owned') end = span('yours', 'Yours');
      else if (at === 'building') end = div('building', span('', `${span_(left)} to go`), bar(part));
      else { end = button('Unlock for ', () => void this.buy(s), 'btn main', { disabled: at !== 'ready' || !!now }); end.append(prestigeIcon(), String(s.cost)); }
      return [pic(iconFor(s), '', 'pic big'), words, end];
    });
  }
}
