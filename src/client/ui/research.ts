/** The research map: a toy railway where every unlock is a station. Points are spent to run a line on to the next one. */
import { LINES, open, owns, QUEUE_MOST, researchSeconds, shown, station, STATIONS, UPGRADES, type LineId, type Station } from '../../sim/progress.ts';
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
const W = 1180, H = 642;
const row = (y: number) => 44 + y * 62;
const spot = (s: { x: number; y: number }): [number, number] => [180 + (s.x - 1) * 94, row(s.y)];
const depot = (y: number): [number, number] => [122, row(y)];
/** Where each line sets out from. */
const START: Record<LineId, number> = { engines: 0, speed: 1, accel: 2, load: 3, cards: 4, land: 5, works: 6, stations: 7, decor: 8, industry: 9 };
/** Lines whose stations may wait on somewhere far off the line, which would only be a tangle of track to draw. */
const LOOSE: LineId[] = ['works', 'decor'];
/** The track into a station: along the level, then across on the slant, as a metro map goes. */
function way([ax, ay]: [number, number], [bx, by]: [number, number]) {
  const d = Math.abs(by - ay);
  return d ? `M${ax} ${ay}H${Math.max(ax, bx - d - 14)}L${bx - 14} ${by}H${bx}` : `M${ax} ${ay}H${bx}`;
}
/** Past the end of an upgrade line there's one spot, which shows whichever step is next. */
const further = (s: Station) => s.line in UPGRADES && s.x > UPGRADES[s.line as keyof typeof UPGRADES].levels;
const before = (s: Station, need?: string): [number, number] => (further(s) ? spot({ x: s.x - 1, y: s.y }) : need && !LOOSE.includes(s.line) ? spot(station(need)!) : depot(START[s.line]));
/** How long something takes, as a person would say it. */
export function span_(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds)), m = Math.floor(s / 60);
  return m ? `${m}:${String(s % 60).padStart(2, '0')}` : `${s}s`;
}
const image = (url: string, size: number, x = -size / 2, y = -size / 2) => draw('image', { href: url, x, y, width: size, height: size });

/** A station's own icon: by its name, or by its line for the upgrades. */
const PACK_PICTURES: Record<string, string> = { pack_garden: 'fountain', pack_square: 'clock', pack_evening: 'tent', pack_fair: 'carousel', pack_country: 'well' };
const iconFor = (s: Station) => art(`icon-${s.id}`) ?? art(`icon-${s.line}`) ?? (picture(PACK_PICTURES[s.id] ?? s.id) || picture(s.picture));
type State = 'owned' | 'building' | 'waiting' | 'down' | 'ready' | 'near';
const DISC: Record<State, string> = { owned: 'disc-sage', building: 'disc-mustard', waiting: 'disc-sage', down: 'disc-grey', ready: 'disc-mustard', near: 'disc-cream' };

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
  else if (state === 'waiting') out.push(text('…'));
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

/** Some things aren't thought of until there's a reason to: stations want building once there's something to build with. */
const found = (id: string, has: readonly string[], got: Partial<Record<string, number>>) =>
  id === 'crane' || id === 'machinery' ? !!(got.planks || got.stone) : id === 'grand' || id === 'masterworks' ? !!(got.gold || got.silk || got.crystal) : id === 'pack_square' ? has.includes('waypoint') : true;

export class Research {
  readonly body: HTMLElement;
  private chosen = '';
  private map = div('metro');
  private about = div('station-about');
  private points = div('points big');
  private queue = div('research-queue');
  private train = engine();
  private game: Game;
  constructor(game: Game) {
    this.game = game;
    this.body = div('research-map', this.points, this.queue, this.map, this.about);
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
  private async drop(id: string) {
    const r = await this.game.world.order({ k: 'unqueue', what: id });
    if (r.why) this.game.no(r.why);
    this.live();
  }
  live() {
    const w = this.game.world, me = w.me, has = me.has, points = me.points, now = me.research;
    fill(this.points, String(points), () => [prestigeIcon(), span('', String(points)), span('note', 'Prestige')]);
    const queue = me.queue ?? [], coming = [...has, ...[now?.what, ...queue].flatMap(id => (id ? station(id)!.gives : []))];
    const state = (s: Station): State => (owns(has, s) ? 'owned' : now?.what === s.id ? 'building' : queue.includes(s.id) ? 'waiting' : !open(coming, s) ? 'down' : s.cost <= points ? 'ready' : 'near');
    const full = !!now && queue.length >= QUEUE_MOST;
    fill(this.queue, queue.join(), () => (queue.length ? [span('note', 'Next'), ...queue.map((id, i) => { const b = button(`${i + 1}. ${station(id)!.name} ✕`, () => void this.drop(id), 'btn small'); b.title = 'Take it out of the queue and get the Prestige back'; return b; })] : []));
    const all = shown(coming).filter(s => owns(coming, s) || (open(coming, s) && found(s.id, has, me.got)));
    fill(this.map, `${all.map(s => s.id + state(s))}${this.chosen}`, () => {
      const lines: SVGElement[] = [], stations: SVGElement[] = [];
      for (const s of all) {
        const [x, y] = spot(s), at = state(s), colour = LINES[s.line].colour;
        // A short end of track hints that the line goes on.
        if (at !== 'owned' && !(s.line in UPGRADES) && STATIONS.some(n => n.line === s.line && n.needs.includes(s.id))) lines.push(draw('path', { d: `M${x} ${y}h46`, class: 'rail', stroke: colour }));
        const drawn = s.needs.filter(n => LOOSE.includes(s.line) || all.some(x => x.id === n));
        for (const need of drawn.length ? drawn : [undefined]) lines.push(draw('path', { d: way(before(s, need), [x, y]), class: `rail ${at === 'owned' ? 'laid' : ''}`, stroke: colour }));
        const hidden = at === 'down', named = !(s.line in UPGRADES);
        const said = hidden ? 'A station not reached yet' : `${s.name}, ${at === 'owned' ? 'yours' : at === 'building' ? 'being researched' : at === 'waiting' ? 'in the queue' : `${s.cost} Prestige`}`;
        const g = draw('g', { class: `station ${at}${this.chosen === s.id ? ' chosen' : ''}`, transform: `translate(${x} ${y})`, role: 'button', tabindex: 0, 'aria-label': said },
          draw('circle', { r: 22, class: 'halo' }), ...marks(s, at, colour),
          ...(named && !hidden ? [draw('text', { class: 'name', y: 34 }, s.name.split(',')[0].replace(/ pack$| and While$/, ''))] : []));
        g.addEventListener('click', () => this.pick(s.id));
        g.addEventListener('keydown', e => { const k = (e as KeyboardEvent).key; if (k === 'Enter' || k === ' ') { e.preventDefault(); e.stopPropagation(); this.pick(s.id); (this.map.querySelector('.chosen') as SVGElement | null)?.focus(); } });
        stations.push(g);
      }
      const lineIds = (Object.keys(LINES) as LineId[]).filter(l => all.some(s => s.line === l));
      const names = lineIds.map(l => draw('text', { class: 'line-name', x: 8, y: depot(START[l])[1] + 5, fill: LINES[l].colour }, LINES[l].name));
      return [draw('svg', { viewBox: `0 0 ${W} ${H}` }, ...lines, ...names, ...lineIds.map(l => draw('circle', { cx: depot(START[l])[0], cy: depot(START[l])[1], r: 7, fill: LINES[l].colour })), ...stations, this.train)];
    });
    // The engine is as far along the line to its station as the research is done.
    const going = now && station(now.what), part = now ? Math.min(1, Math.max(0, (w.now - now.from) / (now.till - now.from))) : 0;
    this.train.style.display = going ? '' : 'none';
    if (going) {
      const path = draw('path', { d: way(before(going, going.needs[0]), spot(going)) }) as SVGPathElement, p = path.getPointAtLength(path.getTotalLength() * part);
      this.train.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
    }
    const s = all.find(x => x.id === this.chosen) ?? all[0], at = state(s), left = now ? now.till - w.now : 0;
    fill(this.about, `${s.id}${at}${points >= s.cost}${queue.join()}${now ? `${now.what}${Math.ceil(left)}` : ''}`, () => {
      if (at === 'down') {
        const lock = art('padlock');
        return [lock && pic(lock, '', 'pic big'), div('words', span('title', 'Further down the line'), span('', `Reach ${s.needs.filter(n => !owns(coming, station(n)!)).map(n => (open(coming, station(n)!) ? station(n)!.name : 'the stations before it')).join(' and ')} first.`))];
      }
      const look = s.card ? wordsFor(s.card.looks) : undefined;
      const words = div('words', span('title', s.name), span('', s.does), further(s) && span('note', 'This line carries on for ever, in smaller steps.'), look && div(`looks ${look.family}`, look.text),
        at === 'ready' || at === 'near' || at === 'waiting' ? span('note', `Takes ${span_(researchSeconds(s))}.${now && at !== 'waiting' ? (full ? ' The queue is full.' : ` It waits its turn after ${station(queue.at(-1) ?? now.what)!.name}.`) : ''}`) : undefined);
      let end: HTMLElement;
      if (at === 'owned') end = span('yours', 'Yours');
      else if (at === 'building') end = div('building', span('', `${span_(left)} to go`), bar(part));
      else if (at === 'waiting') end = button('Take out of the queue', () => void this.drop(s.id), 'btn');
      else { end = button(now ? 'Queue for ' : 'Unlock for ', () => void this.buy(s), 'btn main', { disabled: at !== 'ready' || full }); end.append(prestigeIcon(), String(s.cost)); }
      return [pic(iconFor(s), '', 'pic big'), words, end];
    });
  }
}
