/** The sticker book: every milestone, how far along it is, and what comes next. Stickers without a picture are blank. */
import { earning, FAMILIES, inUnit, MILESTONE, needText, reached, rewardText, type Family, type Milestone, type Tally } from '../../sim/progress.ts';
import { setting } from '../settings.ts';
import type { World } from '../state/world.ts';
import { bar, div, el, fill, span } from './dom.ts';

/** Pictures are picked up from the stickers folder by name, such as coal.png, or coal-3.png for one level. */
const ART = import.meta.glob('../stickers/*.{png,webp,svg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const art = new Map(Object.entries(ART).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.')), url]));

export const miles = () => setting<string>('units') === 'miles';
export function sticker(f: Family, level: number) {
  const url = art.get(`${f.id}-${level}`) ?? art.get(f.id);
  return div(`sticker${url ? '' : ' blank'}`, url ? el('img', { src: url, alt: '', draggable: false }) : span('', f.name));
}
export function tally(w: World): Tally {
  const me = w.me;
  let trains = 0, decor = 0;
  for (const t of w.trains.values()) if (w.mine(t)) trains++;
  for (const s of w.track.stops.values()) if (w.mine(s) && s.kind === 'decor') decor++;
  return { got: me.got, trains, earning: earning(me.income), decor, far: me.far };
}
export const title = (m: Milestone) => `${m.family.name}${m.family.steps.length > 1 ? ` ${m.level}` : ''}`;

export function bookPage(w: World): { body: HTMLElement; live(): void } {
  const body = div('stickers');
  const live = () => {
    const me = w.me, t = tally(w), far = miles();
    const rows = FAMILIES.map(f => {
      const level = f.steps.findIndex((_, i) => !me.done.includes(`${f.id}:${i + 1}`)), done = level < 0;
      const m = MILESTONE[`${f.id}:${done ? f.steps.length : level + 1}`], have = reached(m, t);
      return { f, m, have, done, got: f.steps.filter((_, i) => me.done.includes(`${f.id}:${i + 1}`)).length };
    });
    fill(body, `${far}${rows.map(r => `${r.got}:${Math.floor(r.have)}`)}`, () => rows.map(({ f, m, have, done, got }) => {
      const part = Math.min(have, m.need), shown = f.goal === 'distance' ? inUnit(part, far) : part;
      return div(`place${got ? ' got' : ''}`, sticker(f, Math.max(1, got)), span('title', f.name),
        div('pips', ...f.steps.map((_, i) => el('i', { className: i < got ? 'on' : '' }))),
        done ? span('need', 'All done') : span('need', needText(m, far)),
        !done && div('getting', bar(have / m.need), span('have', Math.floor(shown).toLocaleString('en'))),
        !done && span('gives', `+ ${rewardText(m)}`));
    }));
  };
  return { body, live };
}
