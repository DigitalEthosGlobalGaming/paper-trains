/** The language trains are driven with: reading it, checking it, and turning it into steps. */
import { GOOD_IDS, GOODS, type GoodId } from './data.ts';
import { LOCKS } from './progress.ts';

export type Expr =
  | { t: 'num'; v: number; u: '' | '%' | 's' }
  | { t: 'str'; v: string }
  | { t: 'name'; v: string }
  | { t: 'call'; f: string; args: Expr[] }
  | { t: 'bin'; op: string; a: Expr; b: Expr }
  | { t: 'not'; a: Expr };
export type LineKind =
  | 'blank' | 'comment' | 'loop' | 'if' | 'else' | 'while' | 'when' | 'let' | 'foreach'
  | 'go' | 'through' | 'load' | 'unload' | 'wait' | 'refuel' | 'stop';
export interface Line {
  kind: LineKind;
  indent: number;
  /** The words after `#`, if any. */
  note: string;
  e?: Expr;
  /** `load 'coal'`, or the name in `let` and `foreach`. */
  what?: string;
  /** The places `foreach` goes through. */
  list?: string[];
  /** `wait until`, as opposed to `wait(…)`. */
  until?: boolean;
}
export interface Fault { line: number; msg: string; /** Clears itself when this is unlocked. */ lock?: string }

const BODY = new Set<LineKind>(['loop', 'if', 'else', 'while', 'when', 'foreach']);
export const hasBody = (k: LineKind) => BODY.has(k);
const WORDS = ['foreach', 'as', 'loop', 'if', 'else', 'while', 'when', 'let', 'go', 'through', 'load', 'unload', 'wait', 'refuel', 'stop'];
const READINGS = ['full', 'empty', 'cargo', 'fuel'];
export const FUNCTIONS: Record<string, { args: ('good' | 'near' | 'place')[]; gives: 'place' | 'number' }> = {
  closest: { args: ['near'], gives: 'place' },
  most_waiting: { args: ['good'], gives: 'place' },
  most_wanted: { args: ['good'], gives: 'place' },
  waiting: { args: ['place', 'good'], gives: 'number' },
  wanted: { args: ['place', 'good'], gives: 'number' },
  cargo: { args: ['good'], gives: 'number' },
};
/** Words `closest()` knows that aren't goods. */
export const NEAR = ['fuel', 'depot', 'siding', 'yard'] as const;

const names = new Map<string, GoodId>([['people', 'passengers'], ['iron', 'ore'], ['machines', 'parts']]);
for (const g of GOOD_IDS) { names.set(g, g); names.set(GOODS[g].name.toLowerCase(), g); }
names.set('oil', 'oil');
export const goodNamed = (s: string) => names.get(s.trim().toLowerCase());

function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
export function guess(word: string, from: Iterable<string>) {
  let best = '', least = Math.max(1, Math.floor(word.length / 3)) + 1;
  for (const w of from) {
    const d = distance(word.toLowerCase(), w.toLowerCase());
    if (d < least) [best, least] = [w, d];
  }
  return best ? ` Did you mean "${best}"?` : '';
}

class Bad extends Error {}
const bad = (m: string): never => { throw new Bad(m); };

type Tok = { t: 'num' | 'str' | 'word' | 'op'; v: string; n?: number; u?: '' | '%' | 's' };
function tokens(text: string): Tok[] {
  const out: Tok[] = [];
  const re = /\s*(?:(\d+(?:\.\d+)?)(%|ms|s|m)?(?![\w.])|'([^']*)'|"([^"]*)"|‘([^’]*)’|“([^”]*)”|([A-Za-z_][\w]*)|(==|!=|<=|>=|[<>(),=:\[\]]))/y;
  let i = 0;
  while (i < text.length) {
    if (!text.slice(i).trim()) break;
    re.lastIndex = i;
    const m = re.exec(text);
    if (!m) {
      const rest = text.slice(i).trim();
      if (/^['"‘“]/.test(rest)) bad('this name needs a quote at both ends');
      bad(`I can't read "${rest.split(/\s/)[0]}"`);
    }
    i = re.lastIndex;
    const [, num, unit, a, b, c, d, word, op] = m!;
    if (num !== undefined) out.push({ t: 'num', v: m![0].trim(), n: Number(num) * (unit === 'm' ? 60 : unit === 'ms' ? 0.001 : 1), u: unit === '%' ? '%' : unit ? 's' : '' });
    else if (word !== undefined) out.push({ t: 'word', v: word });
    else if (op !== undefined) out.push({ t: 'op', v: op });
    else out.push({ t: 'str', v: a ?? b ?? c ?? d ?? '' });
  }
  return out;
}

class Reader {
  private i = 0;
  private l: Tok[];
  constructor(l: Tok[]) { this.l = l; }
  peek(v?: string) { const t = this.l[this.i]; return v === undefined ? t : t && t.t !== 'str' && t.v === v ? t : undefined; }
  take(v?: string) { const t = this.peek(v); if (t) this.i++; return t; }
  need(v: string, why: string) { return this.take(v) ?? bad(why); }
  done() { const t = this.peek(); if (t) bad(`I didn't expect "${t.v}" here`); }
  expr(): Expr {
    let a = this.and();
    while (this.take('or')) a = { t: 'bin', op: 'or', a, b: this.and() };
    return a;
  }
  private and(): Expr {
    let a = this.not();
    while (this.take('and')) a = { t: 'bin', op: 'and', a, b: this.not() };
    return a;
  }
  private not(): Expr { return this.take('not') ? { t: 'not', a: this.not() } : this.compare(); }
  private compare(): Expr {
    const a = this.atom();
    for (const op of ['<', '>', '==', '<=', '>=', '!=']) if (this.take(op)) return { t: 'bin', op, a, b: this.atom() };
    if (this.peek('=')) bad('use == to compare');
    return a;
  }
  private atom(): Expr {
    if (this.take('(')) { const e = this.expr(); this.need(')', 'this bracket is never closed'); return e; }
    const t = this.take();
    if (!t) return bad('this line stops too early');
    if (t.t === 'num') return { t: 'num', v: t.n!, u: t.u! };
    if (t.t === 'str') return { t: 'str', v: t.v };
    if (t.t === 'op') return bad(`I didn't expect "${t.v}" here`);
    if (this.take('(')) {
      const f = FUNCTIONS[t.v] ?? bad(`I don't know "${t.v}".${guess(t.v, Object.keys(FUNCTIONS))}`);
      const args: Expr[] = [];
      if (!this.peek(')')) do args.push(this.expr()); while (this.take(','));
      this.need(')', 'this bracket is never closed');
      if (args.length !== f.args.length) bad(`${t.v} needs ${f.args.length === 1 ? 'one thing' : 'two things'} in its brackets`);
      f.args.forEach((want, i) => {
        const x = args[i];
        if (want !== 'place' && x.t === 'str' && !goodNamed(x.v) && !(want === 'near' && (NEAR as readonly string[]).includes(x.v)))
          bad(`I don't know the good "${x.v}".${guess(x.v, [...GOOD_IDS, ...(want === 'near' ? NEAR : [])])}`);
      });
      return { t: 'call', f: t.v, args };
    }
    return { t: 'name', v: t.v };
  }
}

/** Splits off a comment, minding quotes. */
function splitNote(s: string): [string, string] {
  let q = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c;
    else if (c === '#') return [s.slice(0, i), s.slice(i + 1).trim()];
  }
  return [s, ''];
}

/** Reads one line by itself. The block editor shows a line that fails as a torn card. */
export function readLine(raw: string): Line | string {
  const lead = raw.match(/^[ \t]*/)![0].replaceAll('\t', '    ').length;
  const [code, note] = splitNote(raw);
  const base = { indent: lead, note };
  if (!code.trim()) return { ...base, kind: note || raw.includes('#') ? 'comment' : 'blank' };
  try {
    const r = new Reader(tokens(code));
    const first = r.take()!;
    const word = first.v;
    if (first.t !== 'word' || !WORDS.includes(word)) return `I don't know "${first.v}".${guess(first.v, WORDS)}`;
    const kind = word as LineKind;
    const line: Line = { ...base, kind };
    const colon = () => { r.need(':', `"${word}" needs a colon at the end`); r.done(); };
    switch (kind) {
      case 'loop': case 'else': colon(); break;
      case 'if': case 'while': case 'when': line.e = r.expr(); colon(); break;
      case 'let': {
        const n = r.take();
        if (n?.t !== 'word') bad('"let" needs a name, such as let pit = closest(\'coal\')');
        if (READINGS.includes(n!.v) || FUNCTIONS[n!.v] || WORDS.includes(n!.v)) bad(`"${n!.v}" already means something. Pick another name`);
        r.need('=', '"let" needs an = after the name');
        line.what = n!.v;
        line.e = r.expr();
        r.done();
        break;
      }
      case 'foreach': {
        const one = () => { const p = r.take(); if (p?.t !== 'str') bad('"foreach" needs places in quotes, such as foreach \'coal\' as spot:'); return p!.v; };
        const list: string[] = [];
        if (r.take('[')) {
          do list.push(one()); while (r.take(','));
          r.need(']', 'this list is never closed with ]');
        } else list.push(one());
        r.need('as', '"foreach" needs "as" and a name, such as foreach \'coal\' as spot:');
        const n = r.take();
        if (n?.t !== 'word') bad('"as" needs a name after it, such as spot');
        if (READINGS.includes(n!.v) || FUNCTIONS[n!.v] || WORDS.includes(n!.v)) bad(`"${n!.v}" already means something. Pick another name`);
        line.list = list;
        line.what = n!.v;
        colon();
        break;
      }
      case 'go': case 'through': case 'refuel':
        r.need('(', `"${word}" needs a place in brackets`);
        if (r.peek(')')) bad(`"${word}" needs a place in brackets`);
        line.e = r.expr();
        r.need(')', 'this bracket is never closed');
        r.done();
        if (line.e.t === 'num' || line.e.t === 'bin' || line.e.t === 'not' || (line.e.t === 'call' && FUNCTIONS[line.e.f].gives !== 'place')) bad(`"${word}" needs a place`);
        break;
      case 'load': case 'unload': {
        const p = r.peek();
        if (p?.t === 'str') {
          r.take();
          line.what = goodNamed(p.v) ?? bad(`I don't know the good "${p.v}".${guess(p.v, GOOD_IDS)}`);
        }
        if (r.take('until')) line.e = r.expr();
        else if (r.peek()) bad(`"${word}" can be followed by "until"`);
        else line.e = { t: 'name', v: kind === 'load' ? 'full' : 'empty' };
        r.done();
        break;
      }
      case 'wait':
        if (r.take('until')) { line.until = true; line.e = r.expr(); }
        else {
          r.need('(', '"wait" needs a time, such as wait(30s)');
          line.e = r.expr();
          r.need(')', 'this bracket is never closed');
          if (line.e.t !== 'num') bad('"wait" needs a time, such as wait(30s)');
          if (line.e.t === 'num' && line.e.u !== 's') bad('add s or m to the time, such as 30s');
        }
        r.done();
        break;
      case 'stop': r.need('(', '"stop" needs brackets: stop()'); r.need(')', '"stop" takes nothing in its brackets'); r.done(); break;
    }
    return line;
  } catch (e) {
    if (e instanceof Bad) return e.message;
    throw e;
  }
}

export type Step =
  | { op: 'go' | 'through' | 'refuel'; e: Expr; line: number }
  | { op: 'load' | 'unload'; good?: GoodId; e: Expr; line: number }
  | { op: 'wait'; e: Expr; until: boolean; line: number }
  | { op: 'let'; name: string; e: Expr; line: number }
  /** Takes the next place into `name` and runs what follows, or carries on at `to` when there are none left. */
  | { op: 'each'; name: string; list: string[]; to: number; line: number }
  /** Carries on at `to` when the condition is false. */
  | { op: 'test'; e: Expr; to: number; line: number }
  | { op: 'jump'; to: number; line: number }
  | { op: 'stop' | 'back'; line: number };
export interface Program {
  steps: Step[];
  whens: { e: Expr; at: number; line: number }[];
  /** Fuel levels something asks about, in percent. */
  marks: number[];
}

export const LOCKED_WORDS: Record<string, string> = {
  if: 'if', else: 'if', while: 'while', when: 'when', let: 'let', through: 'waypoint', closest: 'closest', most_waiting: 'most', most_wanted: 'most', foreach: 'each',
};

/** Reads a whole routine. `has` is what the player has unlocked, or nothing to skip that check. */
export function compile(text: string, has?: { has(k: string): boolean }): { program?: Program; faults: Fault[] } {
  const raw = text.replaceAll('\r', '').split('\n');
  const faults: Fault[] = [];
  const steps: Step[] = [];
  const whens: Program['whens'] = [];
  const marks = new Set<number>();
  const known = new Set<string>();
  const lines: { l: Line; no: number }[] = [];
  raw.forEach((s, i) => {
    const l = readLine(s);
    if (typeof l === 'string') faults.push({ line: i + 1, msg: l });
    else if (l.kind !== 'blank' && l.kind !== 'comment') lines.push({ l, no: i + 1 });
  });
  const lock = (word: string, line: number) => {
    const k = LOCKED_WORDS[word];
    if (k && has && !has.has(k)) {
      faults.push({ line, lock: k, msg: `"${word}" is still locked. ${LOCKS[k]} to use it.` });
    }
  };
  const check = (e: Expr, line: number) => {
    if (e.t === 'name' && e.v !== 'here' && !READINGS.includes(e.v) && !known.has(e.v))
      faults.push({ line, msg: `I don't know "${e.v}".${guess(e.v, [...READINGS, ...known, ...Object.keys(FUNCTIONS)])}` });
    if (e.t === 'call') { lock(e.f, line); e.args.forEach(a => check(a, line)); }
    if (e.t === 'not') check(e.a, line);
    if (e.t === 'bin') {
      check(e.a, line);
      check(e.b, line);
      for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) if (a.t === 'name' && a.v === 'fuel' && b.t === 'num') marks.add(b.v);
    }
  };
  let i = 0;
  const jump = (at: number, to: number) => { (steps[at] as { to: number }).to = to; };
  const body = (parent: { l: Line; no: number }, inner: () => void) => {
    if (i >= lines.length || lines[i].l.indent <= parent.l.indent) faults.push({ line: parent.no, msg: `"${parent.l.kind}" has nothing indented under it.` });
    else inner();
  };
  const group = (indent: number, top: boolean) => {
    while (i < lines.length) {
      const { l, no } = lines[i];
      if (l.indent < indent) return;
      if (l.indent > indent) { faults.push({ line: no, msg: 'This line is indented too far.' }); i++; continue; }
      i++;
      if (l.kind !== 'else') lock(l.kind, no);
      if (l.e) check(l.e, no);
      const inside = () => group(lines[i].l.indent, false);
      switch (l.kind) {
        case 'loop': { const at = steps.length; body({ l, no }, inside); steps.push({ op: 'jump', to: at, line: no }); break; }
        case 'while': {
          const at = steps.length;
          steps.push({ op: 'test', e: l.e!, to: 0, line: no });
          body({ l, no }, inside);
          steps.push({ op: 'jump', to: at, line: no });
          jump(at, steps.length);
          break;
        }
        case 'foreach': {
          const at = steps.length;
          steps.push({ op: 'each', name: l.what!, list: l.list!, to: 0, line: no });
          known.add(l.what!);
          body({ l, no }, inside);
          steps.push({ op: 'jump', to: at, line: no });
          jump(at, steps.length);
          break;
        }
        case 'if': {
          const at = steps.length;
          steps.push({ op: 'test', e: l.e!, to: 0, line: no });
          body({ l, no }, inside);
          const next = lines[i];
          if (next?.l.kind === 'else' && next.l.indent === indent) {
            const over = steps.length;
            steps.push({ op: 'jump', to: 0, line: next.no });
            jump(at, steps.length);
            i++;
            body(next, inside);
            jump(over, steps.length);
          } else jump(at, steps.length);
          break;
        }
        case 'else': faults.push({ line: no, msg: '"else" needs an "if" just before it.' }); if (i < lines.length && lines[i].l.indent > indent) inside(); break;
        case 'when': {
          if (!top) faults.push({ line: no, msg: '"when" can\'t go inside another block.' });
          const over = steps.length;
          steps.push({ op: 'jump', to: 0, line: no });
          whens.push({ e: l.e!, at: steps.length, line: no });
          body({ l, no }, inside);
          steps.push({ op: 'back', line: no });
          jump(over, steps.length);
          break;
        }
        case 'let': known.add(l.what!); steps.push({ op: 'let', name: l.what!, e: l.e!, line: no }); break;
        case 'go': case 'through': case 'refuel': steps.push({ op: l.kind, e: l.e!, line: no }); break;
        case 'load': case 'unload': steps.push({ op: l.kind, e: l.e!, good: l.what as GoodId | undefined, line: no }); break;
        case 'wait': steps.push({ op: 'wait', e: l.e!, until: !!l.until, line: no }); break;
        case 'stop': steps.push({ op: 'stop', line: no }); break;
      }
    }
  };
  if (lines.length) group(lines[0].l.indent, true);
  if (!faults.length && !steps.some(s => s.op !== 'jump' && s.op !== 'back')) faults.push({ line: 1, msg: 'This routine has no steps yet.' });
  if (faults.length) return { faults: faults.sort((a, b) => a.line - b.line) };
  steps.push({ op: 'jump', to: 0, line: raw.length });
  return { program: { steps, whens, marks: [...marks].filter(m => m > 0 && m < 100).sort((a, b) => b - a) }, faults };
}

/** Whether a condition can come true just by waiting. */
export const hasTime = (e: Expr): boolean =>
  e.t === 'num' ? e.u === 's' : e.t === 'bin' ? (e.op === 'or' && (hasTime(e.a) || hasTime(e.b))) : false;

/** Writes a piece of a line back out, for the block editor. */
export function show(e: Expr): string {
  switch (e.t) {
    case 'num': return e.u === 's' ? (e.v >= 60 && e.v % 60 === 0 ? `${e.v / 60}m` : `${e.v}s`) : `${e.v}${e.u}`;
    case 'str': return e.v.includes("'") ? `"${e.v}"` : `'${e.v}'`;
    case 'name': return e.v;
    case 'call': return `${e.f}(${e.args.map(show).join(', ')})`;
    case 'not': return `not ${e.a.t === 'bin' ? `(${show(e.a)})` : show(e.a)}`;
    case 'bin': {
      const wrap = (x: Expr) => (x.t === 'bin' && (e.op === 'and' ? x.op === 'or' : e.op !== 'or') && ['and', 'or'].includes(x.op) ? `(${show(x)})` : show(x));
      return `${wrap(e.a)} ${e.op} ${wrap(e.b)}`;
    }
  }
}
export function writeLine(l: Line): string {
  const pad = ' '.repeat(l.indent), note = l.note ? `# ${l.note}` : '';
  const e = l.e ? show(l.e) : '';
  const code: Record<LineKind, () => string> = {
    blank: () => '', comment: () => '',
    foreach: () => { const all = (l.list ?? []).map(v => show({ t: 'str', v })); return `foreach ${all.length === 1 ? all[0] : `[${all.join(', ')}]`} as ${l.what}:`; }, loop: () => 'loop:', else: () => 'else:', if: () => `if ${e}:`, while: () => `while ${e}:`,
    when: () => `when ${e}:`, let: () => `let ${l.what} = ${e}`, go: () => `go(${e})`, through: () => `through(${e})`, refuel: () => `refuel(${e})`,
    load: () => `load ${l.what ? `'${l.what}' ` : ''}until ${e}`, unload: () => `unload ${l.what ? `'${l.what}' ` : ''}until ${e}`,
    wait: () => (l.until ? `wait until ${e}` : `wait(${e})`), stop: () => 'stop()',
  };
  const c = code[l.kind]();
  return c || note ? pad + [c, note].filter(Boolean).join('  ') : '';
}
