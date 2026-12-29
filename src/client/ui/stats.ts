/** How it's going: what the table makes, uses, delivers and earns, good by good and over time. */
import { GOOD_IDS, GOODS, type GoodId } from '../../sim/data.ts';
import { COST, key, series, type Measure, type Series, type SpanId } from '../../sim/history.ts';
import type { World } from '../state/world.ts';
import { button, div, el, fill, money, pic, span } from './dom.ts';
import { picture } from './icons.ts';

/** What was last looked at, so that the card opens the same way. */
const at = { tab: 'goods' as 'goods' | 'money', span: '10m' as SpanId, by: 'made' as Measure, picked: new Map<Measure, GoodId[]>() };
const SPANS: [SpanId, string][] = [['10m', '10 minutes'], ['1h', '1 hour'], ['10h', '10 hours'], ['all', 'All']];
const MEASURES: [Measure, string, string][] = [['made', 'Made', 'made by towns'], ['used', 'Used', 'used by towns'], ['sent', 'Delivered', 'delivered by train'], ['pay', 'Earned', 'earned']];
/** Lines take these in turn. Checked to stay apart for people who see colour differently. */
const LINES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'];
const sum = (s: Series, k: string) => s.cols[k]?.reduce((a, b) => a + b, 0) ?? 0;
const num = (n: number) => (n > 0 && n < 10 ? String(Math.round(n * 10) / 10) : money(n));

export function statsPage(w: World): { body: HTMLElement; live(): void } {
  const tabs = div('chips'), spans = div('chips'), ways = div('chips'), graph = div('graph'), legend = div('legend'), under = div('under');
  const body = div('stats', div('stats-top', tabs, spans), ways, graph, legend, under);
  const chip = (text: string, on: boolean, act: () => void) => button(text, () => { act(); live(); }, 'chip', { 'aria-pressed': String(on) });
  const live = () => {
    const s = series(w.past, at.span), by = at.by;
    fill(tabs, at.tab, () => [chip('Goods', at.tab === 'goods', () => { at.tab = 'goods'; }), chip('Money', at.tab === 'money', () => { at.tab = 'money'; })]);
    fill(spans, at.span, () => SPANS.map(([id, name]) => chip(name, at.span === id, () => { at.span = id; })));
    ways.hidden = at.tab !== 'goods';
    fill(ways, by, () => MEASURES.map(([id, name]) => chip(name, by === id, () => { at.by = id; })));
    const goods = GOOD_IDS.filter(g => MEASURES.some(([m]) => sum(s, key(m, g)))).sort((a, b) => sum(s, key(by, b)) - sum(s, key(by, a)));
    // Until the player picks, the biggest few are drawn. What's picked keeps its place, and so its colour.
    const picked = at.picked.get(by) ?? goods.filter(g => sum(s, key(by, g))).slice(0, 5);
    const lines = at.tab === 'money'
      ? [{ name: 'Earned', colour: LINES[0], values: s.each.map((_, i) => GOOD_IDS.reduce((a, g) => a + (s.cols[key('pay', g)]?.[i] ?? 0), 0)) }, { name: 'Running costs', colour: LINES[1], values: s.each.map((_, i) => s.cols[COST]?.[i] ?? 0) }]
      : picked.map((g, n) => (g ? { name: GOODS[g].name, colour: LINES[n], values: s.cols[key(by, g)] ?? s.each.map(() => 0) } : undefined)).filter(x => !!x);
    const stamp = `${w.past.count}|${at.tab}|${at.span}|${by}|${picked}`;
    fill(graph, stamp, () => [s.each.length ? plot(lines, s.each, at.tab === 'money' ? 'money a minute' : `${MEASURES.find(m => m[0] === by)![2]} a minute`) : span('empty', 'The first figures come in after a minute.')]);
    fill(legend, stamp, () => lines.map(l => { const e = span('key', l.name); e.style.setProperty('--line', l.colour); return e; }));
    fill(under, stamp, () => {
      if (at.tab === 'money') {
        const earned = GOOD_IDS.reduce((a, g) => a + sum(s, key('pay', g)), 0), cost = sum(s, COST);
        return [div('tiles', ...([['Earned', earned], ['Running costs', cost], ['Left over', earned - cost]] as const).map(([name, n]) => div(`sum${n < -0.5 ? ' bad' : ''}`, span('', name), el('b', {}, money(n)))))];
      }
      if (!goods.length) return [];
      const most = new Map(MEASURES.map(([m]) => [m, Math.max(1e-9, ...goods.map(g => sum(s, key(m, g))))]));
      const toggle = (g: GoodId) => {
        const next: GoodId[] = [...picked], i = next.indexOf(g);
        // A line taken away leaves a gap, so the others don't change colour.
        if (i >= 0) delete next[i]; else { let n = 0; while (n < LINES.length && next[n]) n++; if (n === LINES.length) n = 0; next[n] = g; }
        at.picked.set(by, next); live();
      };
      return [el('table', { className: 'train-table goods-table' },
        el('thead', {}, el('tr', {}, el('th', {}, button('Good', () => {}, 'link', { disabled: true })), ...MEASURES.map(([m, name]) => el('th', { className: 'number-cell' }, button(name, () => { at.by = m; live(); }, 'link', { 'aria-pressed': String(m === by), title: `Draw and sort by what was ${name.toLowerCase()}` }))))),
        el('tbody', {}, ...goods.map(g => {
          const n = picked.indexOf(g), row = el('tr', { className: n >= 0 ? 'picked' : '', title: n >= 0 ? 'Take its line off the graph' : 'Draw it on the graph', onclick: () => toggle(g) },
            el('td', {}, div('who-cell', el('i', { className: 'swatch' }), pic(picture(g)), GOODS[g].name)),
            ...MEASURES.map(([m]) => { const v = sum(s, key(m, g)), c = el('td', { className: 'number-cell' }, v ? num(v) : '–'); c.style.setProperty('--part', `${(v / most.get(m)!) * 100}%`); return c; }));
          if (n >= 0) row.style.setProperty('--line', LINES[n]);
          return row;
        })))];
    });
  };
  return { body, live };
}

const NS = 'http://www.w3.org/2000/svg';
const make = (k: string, a: Record<string, string | number>, text?: string) => { const e = document.createElementNS(NS, k); for (const [n, v] of Object.entries(a)) e.setAttribute(n, String(v)); if (text !== undefined) e.textContent = text; return e; };
const ago = (mins: number) => (mins <= 0 ? 'now' : mins < 120 ? `${Math.round(mins)} min ago` : `${Math.round(mins / 6) / 10} hours ago`);
/** Lines over time, each point an average for every minute it covers. Pointing at the graph reads them off. */
function plot(lines: { name: string; colour: string; values: number[] }[], each: number[], what: string): Node {
  const W = 1000, H = 230, left = 56, top = 20, bottom = H - 22;
  const rates = lines.map(l => l.values.map((v, i) => v / each[i]));
  const high = Math.max(1, ...rates.flat()), step = 10 ** Math.floor(Math.log10(high)), most = Math.ceil(high / step) * step;
  const whole = each.reduce((a, b) => a + b, 0), after = each.map((_, i) => each.slice(i + 1).reduce((a, b) => a + b, 0));
  const x = (mins: number) => W - 8 - (mins / Math.max(1, whole - each.at(-1)!)) * (W - left - 8), y = (v: number) => bottom - (v / most) * (bottom - top);
  const s = make('svg', { viewBox: `0 0 ${W} ${H}`, class: 'lines', role: 'img', 'aria-label': what });
  for (const f of [0, 0.5, 1]) s.append(make('line', { x1: left, x2: W, y1: y(most * f), y2: y(most * f), class: f ? 'grid' : 'zero' }), make('text', { x: left - 8, y: y(most * f) + 4, 'text-anchor': 'end' }, num(most * f)));
  s.append(make('text', { x: left, y: 11 }, what), make('text', { x: left, y: H - 5 }, ago(after[0] ?? 0)), make('text', { x: W - 4, y: H - 5, 'text-anchor': 'end' }, 'now'));
  rates.forEach((r, n) => {
    const d = r.map((v, i) => `${i ? 'L' : 'M'}${x(after[i]).toFixed(1)} ${y(v).toFixed(1)}`).join('');
    s.append(make('path', { d: r.length > 1 ? d : `${d}h-6`, stroke: lines[n].colour, class: 'line' }));
  });
  const rule = make('line', { y1: top, y2: bottom, class: 'rule', visibility: 'hidden' }), box = div('readout'), wrap = div('plot', box);
  s.append(rule);
  wrap.prepend(s as unknown as Node);
  box.hidden = true;
  s.addEventListener('pointermove', e => {
    const r = (s as SVGSVGElement).getBoundingClientRect(), px = ((e as PointerEvent).clientX - r.left) * (W / r.width);
    const i = after.reduce((best, m, j) => (Math.abs(x(m) - px) < Math.abs(x(after[best]) - px) ? j : best), 0);
    rule.setAttribute('x1', String(x(after[i]))); rule.setAttribute('x2', String(x(after[i]))); rule.setAttribute('visibility', 'visible');
    box.hidden = false;
    box.style.left = `${(x(after[i]) / W) * 100}%`; box.classList.toggle('flip', x(after[i]) > W * 0.65);
    box.replaceChildren(el('b', {}, ago(after[i])), ...lines.map((l, n) => { const k = span('key', `${l.name} ${num(rates[n][i])}`); k.style.setProperty('--line', l.colour); return k; }));
  });
  s.addEventListener('pointerleave', () => { rule.setAttribute('visibility', 'hidden'); box.hidden = true; });
  return wrap;
}
