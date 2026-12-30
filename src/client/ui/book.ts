/** The milestones: each one, how far along it is, and what comes next. Each shows what it has given so far. Stickers without a picture are blank. */
import { RARE } from '../../sim/data.ts';
import { earning, FAMILIES, inUnit, MILESTONE, needText, reached, UNLOCKS, type Family, type Milestone, type Tally } from '../../sim/progress.ts';
import { setting } from '../settings.ts';
import type { World } from '../state/world.ts';
import { prestigeIcon } from './art.ts';
import { bar, div, el, fill, span } from './dom.ts';
import { picture } from './icons.ts';

/** Pictures are picked up from the stickers folder by name, such as coal.png, or coal-3.png for one level. */
const ART = import.meta.glob('../stickers/*.{png,webp,svg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const art = new Map(Object.entries(ART).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.')), url]));

export const miles = () => setting<string>('units') === 'miles';
export function sticker(f: Family, level: number) {
  // Signals have no drawn sticker yet, so the signal itself stands in.
  const url = art.get(`${f.id}-${level}`) ?? art.get(f.id) ?? (f.goal === 'signals' ? picture('block') : undefined);
  return div(`sticker${url ? '' : ' blank'}`, url ? el('img', { src: url, alt: '', draggable: false }) : span('', f.name));
}
export function tally(w: World): Tally {
  const me = w.me;
  let trains = 0, decor = 0, signals = 0;
  for (const t of w.trains.values()) if (w.mine(t)) trains++;
  for (const s of w.track.stops.values()) if (w.mine(s) && s.kind === 'decor') decor++;
  for (const s of w.track.signals.values()) if (w.mine(s)) signals++;
  return { got: me.got, trains, earning: earning(me.income), decor, signals, far: me.far };
}
export const title = (m: Milestone) => `${m.family.name}${m.family.steps.length > 1 ? ` ${m.level}` : ''}`;

/** A list of things unlocked, with any Prestige beside the medal. */
function rewards(lead: string, unlocks: string[], points: number, cls: string) {
  const things = unlocks.map(u => UNLOCKS[u] ?? u).join(', ');
  return span(cls, `${lead}${things}${things && points ? ', ' : ''}`, points > 0 && prestigeIcon(), points > 0 && String(points));
}
/** What one milestone gives. */
export const reward = (m: Milestone) => rewards('+ ', m.unlocks, m.points, 'gives');

export function bookPage(w: World): { body: HTMLElement; live(): void } {
  const body = div('stickers');
  const live = () => {
    const me = w.me, t = tally(w), far = miles();
    // A rare good has no milestone to show until it's been carried.
    const rows = FAMILIES.filter(f => !f.good || !RARE.includes(f.good) || !!me.got[f.good]).map(f => {
      const level = f.steps.findIndex((_, i) => !me.done.includes(`${f.id}:${i + 1}`)), done = level < 0;
      const m = MILESTONE[`${f.id}:${done ? f.steps.length : level + 1}`], have = reached(m, t);
      const had = f.steps.map((_, i) => MILESTONE[`${f.id}:${i + 1}`]).filter(x => me.done.includes(x.id));
      return { f, m, have, done, had };
    });
    fill(body, `${far}${rows.map(r => `${r.had.length}:${Math.floor(r.have)}`)}`, () => rows.map(({ f, m, have, done, had }) => {
      const part = Math.min(have, m.need), shown = f.goal === 'distance' ? inUnit(part, far) : part, got = had.length;
      return div(`place${got ? ' got' : ''}`, sticker(f, Math.max(1, got)), span('title', f.name),
        div('pips', ...f.steps.map((_, i) => el('i', { className: i < got ? 'on' : '' }))),
        done ? span('need', 'All done') : span('need', needText(m, far)),
        !done && div('getting', bar(have / m.need), span('have', Math.floor(shown).toLocaleString('en'))),
        !done && reward(m),
        got > 0 && rewards('Received: ', had.flatMap(x => x.unlocks), had.reduce((a, x) => a + x.points, 0), 'received'));
    }));
  };
  return { body, live };
}
