/** Shows on a routine's cards or lines how far through one of them a train is, and which questions are true just now. */
export function dress(root: Element, seen?: { line: number; part?: number; truths: [number, boolean][] }) {
  const truths = new Map(seen?.truths);
  for (const e of root.querySelectorAll<HTMLElement>('.card[data-line], .line[data-line]')) {
    const line = Number(e.dataset.line) + 1, yes = truths.get(line), doing = seen?.line === line && seen.part !== undefined;
    e.classList.toggle('doing', doing);
    e.classList.toggle('yes', yes === true);
    e.classList.toggle('no', yes === false);
    if (doing) e.style.setProperty('--part', `${seen!.part! * 100}%`);
  }
}
const unfit = (name: string, n: Need) => (n.refuel ? `${name} has no fuel for this train` : n.load !== undefined && n.unload !== undefined ? `This train can’t both unload and load at ${name}` : `This train can’t ${n.load !== undefined ? 'load' : 'unload'} that at ${name}`);
/** The routine editor: one routine seen as cards or as text. The text is the truth, and cards are a way of writing it. */
import { GOOD_IDS, GOODS, RARE, type GoodId } from '../../sim/data.ts';
import { compile, FUNCTIONS, goodNamed, hasBody, LOCKED_WORDS, readLine, show, writeLine, type Expr, type Line, type LineKind } from '../../sim/routine.ts';
import { button, div, el, fill, pic, span } from './dom.ts';
import { picture } from './icons.ts';

/** What a place has to be able to do to be worth offering. A good of '' means any. */
export interface Need { load?: GoodId | ''; unload?: GoodId | ''; refuel?: boolean }
/** What a condition's card lets it ask: which places fit, and whether "here" means anything. */
interface Asking { need?: Need; here: boolean; unload: boolean }
interface Option { label: string; hint?: string; pic?: string; head?: boolean; do?: () => void }
export interface Hosts {
  has(what: string): boolean;
  /** Everywhere a train could be sent. */
  places(need?: Need): { name: string; kind: string }[];
  /** Waits for a click on something with a name. */
  choose(done: (name: string) => void): void;
  /** `typed` is set while it's being written by hand, a letter at a time. */
  changed(text: string, typed?: boolean): void;
  no(why: string): void;
  /** Sets the train off from a line, counting from 1. */
  runFrom(line: number): void;
}
const FAMILY: Record<string, string> = { go: 'move', through: 'move', refuel: 'move', load: 'cargo', unload: 'cargo', wait: 'wait', stop: 'wait', loop: 'control', if: 'control', else: 'control', while: 'control', foreach: 'control', let: 'control', when: 'when', comment: 'note', blank: 'note' };
const NEW: [LineKind, string, string][] = [
  ['go', 'Go to', "go('')"], ['load', 'Load', 'load until full or 30s'], ['unload', 'Unload', 'unload until empty'], ['wait', 'Wait', 'wait(10s)'], ['refuel', 'Refuel', "refuel('')"],
  ['loop', 'Repeat', 'loop:'], ['if', 'If', 'if full:'], ['else', 'Otherwise', 'else:'], ['when', 'Whenever', 'when fuel < 20%:'], ['through', 'Through', "through('')"], ['while', 'While', 'while not full:'], ['foreach', 'For each', "foreach '' as spot:"], ['let', 'Remember', "let place = closest('coal')"], ['stop', 'Stop', 'stop()'], ['comment', 'Note', '# '],
];
const GROUPS: [string, LineKind[]][] = [['Going places', ['go', 'through', 'refuel']], ['Cargo', ['load', 'unload']], ['Waiting', ['wait', 'stop']], ['Deciding', ['loop', 'if', 'else', 'when', 'while', 'foreach', 'let']], ['Other', ['comment']]];
const HINTS: Partial<Record<LineKind, string>> = {
  go: 'Drive to a station, or anywhere with a name', through: 'Pass a waypoint on the way', refuel: 'Fill up at a fuel stop or storage yard', load: 'Take on what fits its wagons', unload: 'Hand over what this place wants', wait: 'Stay put for a while', stop: 'Halt until you press Go',
  loop: 'Go round the cards inside forever', if: 'Only when something is true', else: 'When the If above isn’t', when: 'Interrupt everything for this', while: 'Go round for as long as it’s true', foreach: 'Once for each place in a list', let: 'Give a place a name for later', comment: 'A reminder for yourself',
};
const WORDS: Partial<Record<LineKind, string>> = { go: 'Go to', through: 'Go through', refuel: 'Refuel at', load: 'Load', unload: 'Unload', wait: 'Wait', stop: 'Stop here', loop: 'Repeat forever', if: 'If', else: 'Otherwise', while: 'While', when: 'Whenever', let: 'Remember', foreach: 'For each' };
/** Every place a routine names to go to, in order. */
export const placesIn = (text: string) => text.split('\n').flatMap(s => { const l = readLine(s); return typeof l !== 'string' && l.kind === 'go' && l.e?.t === 'str' && l.e.v ? [l.e.v] : []; });
/** One line in the words on its card, and which colour the card is. */
export function wordsFor(s: string): { text: string; family: string; indent: number } | undefined {
  const l = readLine(s);
  if (typeof l === 'string') return { text: s.trim(), family: 'torn', indent: 0 };
  if (l.kind === 'blank') return;
  const e = l.e ? show(l.e).replace(/waiting\('?([^',)]*)'?, '(\w+)'\)/g, '$2 at $1').replace(/wanted\('?([^',)]*)'?, '(\w+)'\)/g, 'room for $2 at $1').replace(/closest\('(\w+)'\)/g, 'the closest $1').replace(/most_(waiting|wanted)\('(\w+)'\)/g, 'most $1 $2').replace(/'/g, '') : '';
  if (l.kind === 'foreach') return { text: `For each ${l.list!.join(', ')} as ${l.what}`, family: FAMILY[l.kind], indent: l.indent };
  return { text: l.kind === 'comment' ? l.note : [WORDS[l.kind], l.what && l.kind !== 'let' ? GOODS[l.what as GoodId]?.name.toLowerCase() : l.what, l.kind === 'load' || l.kind === 'unload' || l.until ? 'until' : l.kind === 'let' ? 'as' : '', e].filter(Boolean).join(' '), family: FAMILY[l.kind], indent: l.indent };
}
const parse = (s: string): Expr | undefined => { const l = readLine(`wait until ${s}`); return typeof l === 'string' ? undefined : l.e; };

export class Editor {
  readonly root = div('editor');
  text = '';
  /** The line the train is on, counting from 1, and a line that went wrong. */
  line = 0;
  fault?: { line: number; msg: string };
  view: 'cards' | 'text' = 'cards';
  private host: Hosts;
  private area = el('textarea', { spellcheck: false, className: 'code', 'aria-label': 'Routine as text' });
  private gutter = div('gutter');
  private cards = div('cards');
  private tray = div('new-cards');
  /** The two sides, which the desk adds to. */
  readonly pieces = div('pieces', this.tray);
  readonly side = div('side-text');
  private why = div('why');
  private chosen = -1;
  private popup?: HTMLElement;
  private past: string[] = [];
  private tabs: HTMLElement;

  constructor(host: Hosts) {
    this.host = host;
    const tab = (v: 'cards' | 'text', t: string) => button(t, () => this.show(v), 'tab', { 'data-view': v });
    this.tabs = div('tabs', tab('cards', 'Cards'), tab('text', 'Text'));
    this.side.append(el('h3', {}, 'The same routine as text'), div('text', this.gutter, this.area));
    this.root.append(this.tabs, this.pieces, div('middle', this.cards, this.why), this.side);
    const typed = () => this.put(this.area.value, false);
    this.area.oninput = typed;
    this.area.onkeydown = e => {
      e.stopPropagation();
      if (e.key === 'Tab') { e.preventDefault(); this.shift(e.shiftKey); typed(); }
      if (e.key === 'Enter') { const at = this.area.selectionStart, line = this.area.value.slice(0, at).split('\n').at(-1)!, pad = line.match(/^ */)![0] + (/:\s*(#.*)?$/.test(line) ? '    ' : ''); if (pad) { e.preventDefault(); this.area.setRangeText('\n' + pad, at, this.area.selectionEnd, 'end'); typed(); } }
    };
    this.area.onscroll = () => { this.gutter.style.transform = `translateY(${-this.area.scrollTop}px)`; };
    this.show('cards');
  }
  /** Moves the chosen lines in or out by a step. With nothing chosen, Tab puts the space in where the cursor is. */
  private shift(out: boolean) {
    const a = this.area, v = a.value, { selectionStart: s, selectionEnd: e } = a;
    if (!out && s === e) return a.setRangeText('    ', s, e, 'end');
    const from = v.lastIndexOf('\n', s - 1) + 1, last = v.indexOf('\n', e > s && v[e - 1] === '\n' ? e - 1 : e), to = last < 0 ? v.length : last;
    const was = v.slice(from, to).split('\n'), now = was.map(l => (out ? l.replace(/^( {1,4}|\t)/, '') : l && `    ${l}`)), text = now.join('\n');
    a.setRangeText(text, from, to, 'end');
    a.setSelectionRange(Math.max(from, s + now[0].length - was[0].length), Math.max(from, e + text.length - (to - from)));
  }
  show(v: 'cards' | 'text') { this.view = v; this.root.dataset.view = v; for (const b of this.tabs.querySelectorAll<HTMLElement>('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === v)); this.draw(); }
  /** Shows a routine from outside, such as when another train is chosen. */
  set(text: string) { this.text = text; this.past = []; this.chosen = -1; this.area.value = text; this.draw(); }
  private put(text: string, card = true) { if (text === this.text) return; this.past.push(this.text); if (this.past.length > 100) this.past.shift(); this.text = text; if (card || this.area.value !== text) this.area.value = text; this.draw(); this.host.changed(text, !card); }
  /** Swaps the whole routine for another, in a way that can be undone. */
  replace(text: string) { this.chosen = -1; this.put(text); }
  /** What each line does. */
  get kinds() { return this.lines.flatMap(s => { const l = readLine(s); return typeof l === 'string' ? [] : [l.kind]; }); }
  undo() { const t = this.past.pop(); if (t === undefined) return; this.text = t; this.area.value = t; this.draw(); this.host.changed(t); }
  get faults() { return this.text.trim() ? compile(this.text, { has: k => this.host.has(k) }).faults : []; }
  private held?: string;
  /** Says that what's written isn't what the train is doing yet, and why. */
  hold(why?: string) { if (why === this.held) return; this.held = why; this.report(this.faults); }
  mark(line: number, fault?: { line: number; msg: string }) {
    if (line === this.line && fault?.msg === this.fault?.msg && fault?.line === this.fault?.line) return;
    this.line = line;
    this.fault = fault;
    // The cards stay as they are, so that whatever is being typed or dragged isn't lost as the train moves on.
    const faults = this.faults;
    this.report(faults);
    for (const c of this.cards.querySelectorAll<HTMLElement>('.card[data-line]')) {
      const n = Number(c.dataset.line) + 1, wrong = faults.find(f => f.line === n) ?? (fault?.line === n ? fault : undefined);
      c.classList.toggle('here', line === n);
      c.classList.toggle('wrong', !!wrong);
      c.title = wrong?.msg ?? '';
    }
  }

  private get lines() { return this.text.split('\n'); }
  /** What's wrong, if anything, and the line numbers beside the text. */
  private report(faults: { line: number; msg: string }[]) {
    const bad = this.fault ?? faults[0];
    const says = this.held ?? (bad && `Line ${bad.line}: ${bad.msg}`);
    fill(this.why, says ?? '', () => (says ? [span('bad', says)] : []));
    {
      const wrong = new Set(faults.map(f => f.line));
      if (this.fault) wrong.add(this.fault.line);
      // A line number chooses its line, and the chosen one turns into a button that runs from it.
      fill(this.gutter, this.lines.length + ':' + this.line + ':' + this.chosen + ':' + [...wrong], () => this.lines.map((_, i) => {
        const picked = this.chosen === i, d = div(`${wrong.has(i + 1) ? 'wrong' : ''} ${this.line === i + 1 ? 'here' : ''} ${picked ? 'picked' : ''}`, picked ? '▶' : String(i + 1));
        d.title = picked ? 'Run from here' : `Line ${i + 1}`;
        d.onclick = () => { if (picked) this.host.runFrom(i + 1); else { this.chosen = i; this.draw(); } };
        return d;
      }));
    }
  }
  private draw() {
    const faults = this.faults;
    this.report(faults);
    const open = NEW.filter(([kind, , text]) => !this.lockOf(text) && (kind !== 'refuel' || this.host.has('fuel')));
    fill(this.tray, open.map(o => o[0]).join(), () => GROUPS.flatMap(([title, kinds]) => {
      const l = open.filter(o => kinds.includes(o[0]));
      return l.length ? [el('h3', {}, title), ...l.map(([kind, name, text]) => { const b = button('', () => this.add(text), `new ${FAMILY[kind]}`, { title: 'Click to add it, or drag it into place', 'data-new': kind }); b.append(span('word', name), el('small', {}, HINTS[kind] ?? '')); this.dragging(b, () => [text], -1); return b; })] : [];
    }));
    this.stack(faults);
  }
  private lockOf(text: string) { const w = text.match(/\w+/)?.[0] ?? '', k = LOCKED_WORDS[w]; return !!k && !this.host.has(k); }

  // ---- Cards
  private seen?: Parameters<typeof dress>[1];
  /** How the train is getting on with the routine shown, if it's the one it's running. */
  watch(seen?: Parameters<typeof dress>[1]) { this.seen = seen; dress(this.cards, seen); }
  private stack(faults: { line: number; msg: string }[]) {
    const raw = this.lines, top = this.cards.scrollTop, root = div('stack');
    const nest: { indent: number; into: HTMLElement }[] = [{ indent: -1, into: root }];
    root.append(this.gap(0, 0));
    raw.forEach((s, i) => {
      const l = readLine(s), indent = s.match(/^ */)![0].length;
      if (typeof l !== 'string' && l.kind === 'blank') return;
      while (nest.length > 1 && indent <= nest.at(-1)!.indent) nest.pop();
      const into = nest.at(-1)!.into, wrong = faults.find(f => f.line === i + 1) ?? (this.fault?.line === i + 1 ? this.fault : undefined);
      const card = this.card(l, s, i, !!wrong);
      if (wrong) card.title = wrong.msg;
      if (typeof l !== 'string' && hasBody(l.kind)) {
        const inner = div('inner'), wrap = div(`fold ${FAMILY[l.kind]}`, card, inner);
        inner.append(this.gap(i + 1, indent + 4));
        into.append(wrap, this.gap(this.endOf(i), indent));
        nest.push({ indent, into: inner });
      } else into.append(card, this.gap(i + 1, indent));
    });
    if (!root.querySelector('.card')) root.append(div('empty', 'Click a card on the left, or drag it here.'));
    this.cards.replaceChildren(root);
    this.cards.scrollTop = top;
    dress(this.cards, this.seen);
  }
  /** Where the lines under a line stop. */
  private endOf(i: number) {
    const raw = this.lines, at = raw[i].match(/^ */)![0].length;
    let j = i + 1, end = j;
    while (j < raw.length) { if (raw[j].trim()) { if (raw[j].match(/^ */)![0].length <= at) break; end = j + 1; } j++; }
    return end;
  }
  private gap(line: number, indent: number) { const g = div('gap'); g.dataset.line = String(line); g.dataset.indent = String(indent); return g; }
  private card(l: Line | string, raw: string, i: number, wrong: boolean) {
    const kind = typeof l === 'string' ? 'torn' : FAMILY[l.kind], c = div(`card ${kind}${wrong ? ' wrong' : ''}${this.line === i + 1 ? ' here' : ''}${this.chosen === i ? ' chosen' : ''}`);
    c.dataset.line = String(i);
    c.onclick = e => { if ((e.target as Element).closest('button, input')) return; this.chosen = this.chosen === i ? -1 : i; this.draw(); };
    if (typeof l === 'string') { const f = el('input', { value: raw.trim(), className: 'raw', 'aria-label': 'This line as text' }); f.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') f.blur(); }; f.onchange = () => this.line_(i, raw.match(/^ */)![0] + f.value); c.append(f); }
    else if (l.kind === 'comment') { const f = el('input', { value: l.note, className: 'raw', placeholder: 'A note to yourself', 'aria-label': 'Note' }); f.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') f.blur(); }; f.onchange = () => this.line_(i, ' '.repeat(l.indent) + '# ' + f.value); c.append(f); }
    else {
      const set = (e: Expr) => this.line_(i, writeLine({ ...l, e }));
      c.append(span('word', WORDS[l.kind] ?? l.kind));
      if (l.kind === 'foreach') this.list(c, l, i);
      if (l.kind === 'let') { const f = el('input', { value: l.what, className: 'raw name', 'aria-label': 'Name to remember it by' }); f.onkeydown = e => e.stopPropagation(); f.onchange = () => this.line_(i, writeLine({ ...l, what: f.value.replace(/\W/g, '') || 'place' })); c.append(f, span('word', 'as')); }
      if (l.kind === 'load' || l.kind === 'unload') { c.append(this.good(l.what as GoodId | undefined, 'anything', g => this.line_(i, writeLine({ ...l, what: g }))), span('word', 'until')); }
      // Waiting is for a length of time or until something happens, and this is where that's chosen.
      if (l.kind === 'wait') c.append(this.slot(l.until ? 'until' : 'for', at => this.pick(at, [
        { label: 'for', hint: 'A number of seconds', do: () => { if (l.until) this.line_(i, writeLine({ ...l, until: false, e: { t: 'num', v: 30, u: 's' } })); } },
        { label: 'until', hint: 'Something happens, such as being full', do: () => { if (!l.until) this.line_(i, writeLine({ ...l, until: true, e: { t: 'name', v: 'full' } })); } },
      ])));
      const need: Need | undefined = l.kind === 'refuel' ? { refuel: true } : l.kind === 'go' ? this.after(i) : l.kind === 'load' ? { load: (l.what ?? '') as GoodId | '' } : l.kind === 'unload' ? { unload: (l.what ?? '') as GoodId | '' } : undefined;
      if (l.e) c.append(['go', 'through', 'refuel', 'let'].includes(l.kind) ? this.place(l.e, set, need) : l.kind === 'wait' && !l.until ? this.number(l.e as Expr & { t: 'num' }, 's', set) : this.conditions(l.e, set, { need, here: ['load', 'unload', 'wait'].includes(l.kind), unload: l.kind === 'unload' }));
      if (l.note) c.append(span('sticky', l.note));
    }
    if (this.chosen === i && typeof l !== 'string' && l.kind !== 'comment') c.append(button('▶ Run from here', () => this.host.runFrom(i + 1), 'btn small main from'));
    c.append(button('×', () => this.cut(i), 'bin', { title: 'Take this card out' }));
    this.dragging(c, () => this.lines.slice(i, this.endOf(i)), i);
    return c;
  }
  /** What a train will do where the "go to" on a line takes it: the loading and unloading before it goes anywhere else. */
  private after(i: number): Need | undefined {
    const at = this.lines[i].match(/^ */)![0].length, need: Need = {};
    for (const s of this.lines.slice(i + 1)) {
      const l = readLine(s);
      if (typeof l === 'string' || l.kind === 'blank' || l.kind === 'comment') continue;
      if (l.kind === 'go' || l.indent < at) break;
      if (l.kind === 'load' || l.kind === 'unload') need[l.kind] ??= (l.what ?? '') as GoodId | '';
    }
    return need.load !== undefined || need.unload !== undefined ? need : undefined;
  }
  /** The places a "for each" card goes through, and what it calls the one it's on. */
  private list(c: HTMLElement, l: Line, i: number) {
    const all = l.list!, write = (list: string[], what = l.what) => this.line_(i, writeLine({ ...l, list, what }));
    const options = (done: (name: string) => void) => [
      { label: 'Point at it on the table', do: () => this.host.choose(done) },
      { label: 'By name', head: true }, ...this.host.places().map(p => ({ label: p.name, pic: picture(p.kind), do: () => done(p.name) })),
    ];
    all.forEach((v, n) => {
      const put = (x: string) => write(all.map((y, m) => (m === n ? x : y)));
      c.append(this.slot(v || 'choose a place', at => this.pick(at, [...options(put), ...(all.length > 1 ? [{ label: 'Take this one off the list', do: () => write(all.filter((_, m) => m !== n)) }] : [])]), '', !v));
    });
    if (all.every(v => v)) c.append(this.slot('+', at => this.pick(at, options(x => write([...all, x])))));
    const f = el('input', { value: l.what, className: 'raw name', 'aria-label': 'Name for the one it’s on' });
    f.onkeydown = e => e.stopPropagation();
    f.onchange = () => write(all, f.value.replace(/\W/g, '') || 'spot');
    c.append(span('word', 'as'), f);
  }
  /** Names a routine gives to places. */
  private get named() { return [...new Set(this.lines.flatMap(s => { const l = readLine(s); return typeof l !== 'string' && (l.kind === 'let' || l.kind === 'foreach') ? [l.what!] : []; }))]; }
  private line_(i: number, s: string) { const l = this.lines; l[i] = s; this.put(l.join('\n')); }
  private cut(i: number) { const l = this.lines; l.splice(i, this.endOf(i) - i); this.chosen = -1; this.put(l.join('\n')); }
  private add(text: string) {
    const l = this.lines, sel = this.chosen >= 0 && this.chosen < l.length ? this.chosen : -1;
    let at = l.length, pad = 0;
    while (at > 0 && !l[at - 1].trim()) at--;
    if (sel >= 0) { const s = l[sel], r = readLine(s); pad = s.match(/^ */)![0].length; if (typeof r !== 'string' && hasBody(r.kind)) { at = sel + 1; pad += 4; } else at = sel + 1; }
    else if (at > 0 && !/^(when|loop)/.test(text)) { const s = l[at - 1], r = readLine(s); pad = s.match(/^ */)![0].length + (typeof r !== 'string' && hasBody(r.kind) ? 4 : 0); }
    if (/^when/.test(text)) { at = 0; pad = 0; }
    this.insert(at, pad, [text]);
    this.chosen = at;
    this.draw();
    if (/''/.test(text)) this.cards.querySelector<HTMLElement>(`.card[data-line="${at}"] .slot`)?.click();
  }
  private insert(at: number, indent: number, add: string[]) {
    const l = this.text.trim() ? this.lines : [], first = add[0].match(/^ */)![0].length;
    l.splice(Math.min(at, l.length), 0, ...add.map(s => ' '.repeat(Math.max(0, indent + s.match(/^ */)![0].length - first)) + s.trimStart()));
    this.put(l.join('\n'));
  }
  /** Lets a card be picked up and put down between others. */
  private dragging(e: HTMLElement, take: () => string[], from: number) {
    e.onpointerdown = down => {
      if (down.button || (down.target as Element).closest('input, .slot, .bin')) return;
      let copy: HTMLElement | undefined, aim: HTMLElement | undefined;
      const move = (m: PointerEvent) => {
        if (!copy) { if (Math.hypot(m.clientX - down.clientX, m.clientY - down.clientY) < 6) return; copy = e.cloneNode(true) as HTMLElement; copy.classList.add('lifted'); document.body.append(copy); this.root.classList.add('dropping'); }
        copy.style.left = `${m.clientX + 6}px`; copy.style.top = `${m.clientY - 14}px`;
        let least = 60;
        const was = aim;
        aim = undefined;
        for (const g of this.cards.querySelectorAll<HTMLElement>('.gap')) {
          const n = Number(g.dataset.line);
          if (from >= 0 && n > from && n < this.endOf(from)) continue;
          const r = g.getBoundingClientRect(), d = Math.abs(m.clientY - (r.top + r.height / 2)) + Math.max(0, r.left - m.clientX) * 0.6 + Math.max(0, m.clientX - r.right);
          if (d < least || (d === least && m.clientX > r.left)) { least = d; aim = g; }
        }
        if (was !== aim) { was?.classList.remove('aim'); aim?.classList.add('aim'); }
      };
      const stop = () => {
        removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', stop);
        copy?.remove(); this.root.classList.remove('dropping'); aim?.classList.remove('aim');
      };
      const up = () => {
        const g = aim, held = !!copy;
        stop();
        if (!held) return;
        // A press that dragged something shouldn't also click it.
        addEventListener('click', c => { c.stopPropagation(); }, { capture: true, once: true });
        setTimeout(() => document.body.click(), 0);
        if (!g) return;
        const add = take(), n = Number(g.dataset.line), pad = Number(g.dataset.indent);
        if (from >= 0) { const l = this.lines, end = this.endOf(from); if (n === from && pad === l[from].match(/^ */)![0].length) return; l.splice(from, end - from); const at = n > from ? n - (end - from) : n, first = add[0].match(/^ */)![0].length; l.splice(at, 0, ...add.map(s => ' '.repeat(Math.max(0, pad + s.match(/^ */)![0].length - first)) + s.trimStart())); this.put(l.join('\n')); }
        else this.insert(n, pad, add);
      };
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', stop);
    };
  }

  // ---- Slots
  private slot(label: string, open: (b: HTMLElement) => void, picture_ = '', empty = false) { const b = button('', () => open(b), `slot${empty ? ' none' : ''}`); if (picture_) b.append(pic(picture_)); b.append(label); return b; }
  private menu(at: HTMLElement, ...kids: (Node | string)[]) {
    this.close();
    const p = div('picker', ...kids), r = at.getBoundingClientRect();
    document.body.append(p);
    const h = p.offsetHeight, w = p.offsetWidth;
    p.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left))}px`; p.style.top = `${r.bottom + h + 8 < innerHeight ? r.bottom + 4 : Math.max(8, r.top - h - 4)}px`;
    this.popup = p;
    const away = (e: Event) => { if (!p.contains(e.target as Node)) this.close(); };
    this.away = away;
    setTimeout(() => { if (this.popup === p) addEventListener('pointerdown', away, true); });
    return p;
  }
  private away?: (e: Event) => void;
  close() { const was = !!this.popup; this.popup?.remove(); this.popup = undefined; if (this.away) removeEventListener('pointerdown', this.away, true); this.away = undefined; return was; }
  pick(at: HTMLElement, l: Option[]) {
    this.menu(at, ...l.map(o => { if (o.head) return div('head', o.label); const b = button('', () => { this.close(); o.do?.(); }, 'option'); if (o.pic) b.append(pic(o.pic)); b.append(o.label); if (o.hint) { b.classList.add('told'); b.append(el('small', {}, o.hint)); } return b; }));
  }
  private good(g: GoodId | undefined, none: string, set: (g?: GoodId) => void) {
    return this.slot(g ? GOODS[g].name.toLowerCase() : none, b => this.pick(b, [...(none ? [{ label: none, do: () => set(undefined) }] : []), ...GOOD_IDS.filter(x => !RARE.includes(x) || this.host.has(`good:${x}`)).map(x => ({ label: GOODS[x].name, pic: picture(x), do: () => set(x) }))]), g ? picture(g) : '');
  }
  private place(e: Expr, set: (e: Expr) => void, need?: Need, here = false): HTMLElement {
    const label = e.t === 'str' ? e.v || 'choose a place' : e.t === 'call' ? `${{ closest: 'the closest', most_waiting: 'most waiting:', most_wanted: 'most wanted:' }[e.f] ?? e.f}` : show(e);
    const b = this.slot(label, at => {
      const best = ([['closest', 'the closest…', 'coal'], ['most_waiting', 'most waiting of…', 'passengers'], ['most_wanted', 'most wanted of…', 'passengers']] as const).filter(([f]) => this.host.has(LOCKED_WORDS[f]));
      const fn = (f: string, arg: string): Expr => ({ t: 'call', f, args: [{ t: 'str', v: arg }] });
      this.pick(at, [
        ...(this.named.length ? [{ label: 'Remembered', head: true }, ...this.named.map(v => ({ label: v, do: () => set({ t: 'name', v }) }))] : []),
        ...(here && !this.named.includes('here') ? [{ label: 'here', hint: 'Wherever the train is', do: () => set({ t: 'name', v: 'here' }) }] : []),
        { label: 'Point at it on the table', do: () => this.host.choose(n => { if (need && !this.host.places(need).some(p => p.name === n)) return this.host.no(unfit(n, need)); set({ t: 'str', v: n }); }) },
        { label: 'By name', head: true }, ...this.host.places(need).map(p => ({ label: p.name, pic: picture(p.kind), do: () => set({ t: 'str', v: p.name }) })),
        ...(need && !this.host.places(need).length ? [{ label: need.refuel ? 'Nowhere yet. Build a fuel stop first.' : 'Nowhere can do that yet', head: true }] : []),
        ...(best.length ? [{ label: 'Wherever is best', head: true }] : []), ...best.map(([f, label, g]) => ({ label, do: () => set(fn(f, g)) })),
      ]);
    }, '', e.t === 'str' && !e.v);
    if (e.t !== 'call') return b;
    const arg = e.args[0], v = arg?.t === 'str' ? arg.v : '', g = goodNamed(v), near = FUNCTIONS[e.f].args[0] === 'near';
    const name = { fuel: 'fuel stop', depot: 'depot', siding: 'siding', yard: 'yard' } as Record<string, string>;
    return span('pair', b, this.slot(g ? GOODS[g].name.toLowerCase() : name[v] ?? v, at => this.pick(at, [...(near ? Object.entries(name).map(([k, n]) => ({ label: n, do: () => set({ ...e, args: [{ t: 'str', v: k }] }) })) : []), ...GOOD_IDS.map(x => ({ label: GOODS[x].name, pic: picture(x), do: () => set({ ...e, args: [{ t: 'str', v: x }] }) }))]), g ? picture(g) : ''));
  }
  private number(e: Expr & { t: 'num' }, u: '' | '%' | 's', set: (e: Expr) => void) {
    const f = el('input', { type: 'number', min: '0', value: String(e.v), className: 'number', 'aria-label': u === 's' ? 'Seconds' : u === '%' ? 'Percent' : 'Amount' });
    f.onkeydown = k => { k.stopPropagation(); if (k.key === 'Enter') f.blur(); };
    f.onchange = () => set({ t: 'num', v: Math.max(0, Number(f.value) || 0), u });
    return span('pair', f, u === 's' ? 'seconds' : u);
  }
  /** A whole condition: its parts, and a way to add another. */
  private conditions(e: Expr, set: (e: Expr) => void, on: Asking): HTMLElement {
    const add = this.slot('+ or / and', at => this.pick(at, (['or', 'and'] as const).map(op => ({ label: op, hint: op === 'or' ? 'Either one will do' : 'Both must be true', do: () => this.kinds_(at, on, y => set({ t: 'bin', op, a: e, b: y })) }))));
    add.classList.add('add');
    return span('condition', this.condition(e, set, on, false), add);
  }
  /** Everything a condition can be about. Picking one swaps what the condition asks. */
  private kinds_(at: HTMLElement, on: Asking, set: (e: Expr) => void, more: Option[] = []) {
    const place = on.here ? 'here' : "''";
    const all: [string, string, string?][] = [
      ['full', 'full', 'No room left aboard'],
      ['empty', 'empty', on.unload ? 'Nothing left aboard. Unloading also ends when nobody wants more' : 'Nothing aboard'],
      ['30s', 'some time has passed'],
      ['cargo > 50%', 'how full the train is'],
      ["cargo('coal') > 10", 'how much of a good is aboard'],
      ['fuel < 20%', 'how much fuel is left'],
      [`waiting(${place}, 'coal') > 20`, 'how much a place has'],
      [`wanted(${place}, 'coal') > 20`, 'how much room a place has'],
    ];
    this.pick(at, [...all.map(([text, label, hint]) => ({ label, hint, do: () => { const y = parse(text); if (y) set(y); } })), ...more]);
  }
  /** One condition as a row of small pieces, the first saying what it's about. Anything trickier is left as text. */
  private condition(e: Expr, set: (e: Expr) => void, on: Asking, part: boolean): HTMLElement {
    if (e.t === 'bin' && (e.op === 'or' || e.op === 'and')) {
      const op = e.op, join = this.slot(op, at => this.pick(at, (['or', 'and'] as const).map(o => ({ label: o, hint: o === 'or' ? 'Either one will do' : 'Both must be true', do: () => set({ ...e, op: o }) }))));
      return span('condition', this.condition(e.a, a => set({ ...e, a }), on, true), join, this.condition(e.b, b => set({ ...e, b }), on, true), button('×', () => set(e.a), 'bin small', { title: 'Take the last part out' }));
    }
    const out = span(part ? 'condition term' : 'condition');
    const not = e.t === 'not' ? e : undefined, x = not ? not.a : e, wrap = (y: Expr) => set(not ? { ...not, a: y } : y);
    const kind = (label: string) => this.slot(label, at => this.kinds_(at, on, wrap, [{ label: 'Or the opposite', head: true }, { label: not ? 'take away “not”' : 'not…', do: () => set(not ? x : { t: 'not', a: x }) }]));
    if (not) out.append(span('word', 'not'));
    if (x.t === 'num' && x.u === 's') out.append(kind('time'), this.number(x, 's', wrap));
    else if (x.t === 'name' && (x.v === 'full' || x.v === 'empty')) out.append(kind(x.v));
    else if (x.t === 'bin' && ['<', '>', '<=', '>=', '==', '!='].includes(x.op) && x.b.t === 'num' && (x.a.t === 'name' || x.a.t === 'call')) {
      const a = x.a, words: Record<string, string> = { fuel: 'fuel', cargo: a.t === 'call' ? 'aboard' : 'how full', waiting: 'stock at', wanted: 'room at' }, k = a.t === 'call' ? a.f : a.v;
      out.append(kind(words[k] ?? k));
      if (a.t === 'call') a.args.forEach((arg, i) => { const swap = (y: Expr) => wrap({ ...x, a: { ...a, args: a.args.map((z, j) => (j === i ? y : z)) } }); if (FUNCTIONS[a.f].args[i] === 'place') out.append(this.place(arg, swap, on.need, on.here)); else out.append(this.good(arg.t === 'str' ? goodNamed(arg.v) : undefined, '', g => swap({ t: 'str', v: g ?? 'coal' }))); });
      const signs: Record<string, string> = { '<': 'below', '>': 'above', '<=': 'at most', '>=': 'at least', '==': 'exactly', '!=': 'not' }, order = ['<', '>', '==', '<=', '>='];
      out.append(this.slot(signs[x.op], b => this.pick(b, order.map(o => ({ label: signs[o], do: () => wrap({ ...x, op: o }) })))), this.number(x.b, (x.b.u || (k === 'fuel' || (k === 'cargo' && a.t === 'name') ? '%' : '')) as '', y => wrap({ ...x, b: y })));
    } else {
      const f = el('input', { value: show(x), className: 'raw', 'aria-label': 'Condition as text' });
      f.onkeydown = k => { k.stopPropagation(); if (k.key === 'Enter') f.blur(); };
      f.onchange = () => { const y = parse(f.value); if (y) wrap(y); else f.classList.add('wrong'); };
      out.append(f, kind('something else'));
    }
    return out;
  }
}

/** Everything an AI needs to write a routine that works in this world. */
export function helpForAI(places: { name: string; kind: string }[], has: (k: string) => boolean): string {
  const only = (k: string, s: string) => (has(k) ? `\n${s}` : '');
  return `Write a routine for a train in the game Paper Trains. Answer with the routine only, as plain text.

A routine runs from top to bottom, and each action finishes before the next starts. Indent with 4 spaces. # starts a comment.
A routine without "loop:" repeats from the top. Deliveries pay more the further and faster they go.
Passengers only get off in a different town from where they got on, and never at a storage yard. Trains can't reverse, but finding a way round is the game's job, not the routine's.

Actions
  go(place)                 drive there
  load until CONDITION      take on cargo that fits the wagons. load 'coal' until ... takes only coal
  unload until CONDITION    deliver. Ends by itself if the town wants no more
  wait(30s)                 stay put. Also: wait until CONDITION
  refuel(place)             go to a fuel stop, or a storage yard holding your fuel, and fill the tank${only('waypoint', `  through(waypoint)         go by way of a waypoint without stopping`)}
  stop()                    halt until the player starts it again

Places
  'Name'                    one of the names below, in quotes${only('closest', `  closest('coal')           the nearest that makes, wants or holds it. Also 'fuel', 'depot', 'siding', 'yard'`)}${only('most', `  most_waiting('coal')      the station with the most of it waiting`)}${only('most', `  most_wanted('coal')       the station with the emptiest shelf for it`)}

Conditions
  full, empty, 30s, 2m, cargo > 50%, cargo('coal') > 10, fuel < 20%, waiting(place, 'coal') > 20, wanted(place, 'coal') > 20
  Join them with and, or, not, <, >, ==, <=, >=
  Inside load, unload or wait, here is the station the train is at, as in waiting(here, 'coal') < 1

Control
  loop:                     repeat what's indented under it forever${only('if', `  if CONDITION: / else:`)}${only('while', `  while CONDITION:`)}${only('let', `  let name = 'Thistleford'    gives a place a name`)}${only('each', `  foreach 'Name' as spot:    once for each place with that name. Also foreach ['A', 'B'] as spot:\n                            then use it: go(spot), waiting(spot, 'coal')`)}${only('when', `  when CONDITION:           at the top level only. Interrupts the train when the condition becomes true, then it carries on`)}

Goods: ${GOOD_IDS.join(', ')}
Places in this world: ${places.map(p => `'${p.name}'`).join(', ')}

Example
${has('when') && has('closest') ? "when fuel < 20%:\n    refuel(closest('fuel'))\n\n" : ''}loop:
    go('${places[0]?.name ?? 'Thistleford'}')
    load until full or 30s
    go('${places[1]?.name ?? 'Cindermoor'}')
    unload until empty

What I want this train to do: `;
}
