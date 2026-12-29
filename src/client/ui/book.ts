/** The milestones: each one, how far along it is, and what comes next. Reached ones wait here to be claimed. Stickers without a picture are blank. */
import { earning, FAMILIES, inUnit, MILESTONE, needText, reached, UNLOCKS, type Family, type Milestone, type Tally } from '../../sim/progress.ts';
import { setting } from '../settings.ts';
import type { World } from '../state/world.ts';
import { prestigeIcon } from './art.ts';
import { bar, button, div, el, fill, span } from './dom.ts';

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

/** What claiming a milestone gives: the things it unlocks, and its Prestige beside the medal. */
export function reward(m: Milestone) {
  const things = m.unlocks.map(u => UNLOCKS[u] ?? u).join(', ');
  return span('gives', things ? `+ ${things}, ` : '+ ', prestigeIcon(), String(m.points));
}

export function bookPage(w: World, claim: (id?: string, from?: Element) => void): { body: HTMLElement; live(): void } {
  const body = div('stickers');
  const claimer = (label: string, id: string | undefined, cls: string): HTMLElement => {
    const b: HTMLElement = button(label, () => claim(id, b), cls);
    return b;
  };
  const live = () => {
    const me = w.me, t = tally(w), far = miles();
    const rows = FAMILIES.map(f => {
      const level = f.steps.findIndex((_, i) => !me.done.includes(`${f.id}:${i + 1}`)), done = level < 0;
      const m = MILESTONE[`${f.id}:${done ? f.steps.length : level + 1}`], have = reached(m, t), waiting = !done && me.waiting.includes(m.id);
      return { f, m, have, done, waiting, got: f.steps.filter((_, i) => me.done.includes(`${f.id}:${i + 1}`)).length };
    }).sort((a, b) => Number(b.waiting) - Number(a.waiting));
    fill(body, `${far}${me.waiting.length}${rows.map(r => `${r.f.id}${r.got}:${Math.floor(r.have)}${r.waiting}`)}`, () => [
      me.waiting.length > 1 && claimer(`Claim all ${me.waiting.length}`, undefined, 'btn main claim-all'),
      ...rows.map(({ f, m, have, done, waiting, got }) => {
        const part = Math.min(have, m.need), shown = f.goal === 'distance' ? inUnit(part, far) : part;
        return div(`place${waiting ? ' waiting' : got ? ' got' : ''}`, sticker(f, waiting ? m.level : Math.max(1, got)), span('title', f.name),
          div('pips', ...f.steps.map((_, i) => el('i', { className: i < got ? 'on' : '' }))),
          done ? span('need', 'All done') : span('need', needText(m, far)),
          !done && !waiting && div('getting', bar(have / m.need), span('have', Math.floor(shown).toLocaleString('en'))),
          !done && reward(m),
          waiting && claimer('Claim', m.id, 'btn main small'));
      }),
    ]);
  };
  return { body, live };
}
