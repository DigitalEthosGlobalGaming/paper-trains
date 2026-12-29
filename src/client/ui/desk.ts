/** The big routine editor: the cards to choose from, the routine itself, and the same thing as text, with a lesson the first time. */
import { PIECES } from '../../sim/data.ts';
import type { Game } from '../game.ts';
import { change, setting } from '../settings.ts';
import type { Seen } from '../state/world.ts';
import { doing } from './cards.ts';
import { button, div, el, fill, icon, pic, span } from './dom.ts';
import { Editor, helpForAI, placesIn } from './editor.ts';
import { picture } from './icons.ts';
import { Shelf } from './shelf.ts';

interface Part { title: string; text: string; /** What it's about, as something to look for in the desk. */ on?: string; /** Moves on by itself when this comes true. */ done?(): boolean; /** Can be passed over. */ next?: string; help?: [string, () => void] }

export class Desk {
  readonly root = div('desk');
  private game: Game;
  private id = 0;
  private ed?: Editor;
  /** Routines being written that haven't been sent. */
  private drafts = new Map<number, string>();
  private was = '';
  private bar = div('row desk-acts');
  private state = span('state');
  private face = div('desk-face');
  private lesson = div('lesson');
  private research = div('row');
  private shelf?: Shelf;
  private left = div('tabs');
  private parts: Part[] = [];
  private part = -1;

  constructor(game: Game) { this.game = game; this.root.hidden = true; this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', 'Routine'); }
  get open_() { return !!this.ed; }
  get shown() { return !!this.ed && !this.root.hidden; }
  draft(id: number) { const t = this.game.world.trains.get(id), d = this.drafts.get(id); return t && d !== undefined && d !== t.routine ? d : undefined; }
  private get train(): Seen | undefined { return this.game.world.trains.get(this.id); }

  open(id: number) {
    this.close(true);
    const { game } = this, w = game.world, t = w.trains.get(id);
    if (!t) return;
    this.id = id; this.was = t.routine;
    const ed = (this.ed = new Editor({
      has: k => w.has(k), places: () => game.places(), choose: f => this.point(f),
      changed: s => { const now = this.train; if (now && s === now.routine) this.drafts.delete(id); else this.drafts.set(id, s); this.refresh(); },
    }));
    ed.set(this.drafts.get(id) ?? t.routine);
    ed.side.append(div('row', button('Help for an AI', async () => { try { await navigator.clipboard.writeText(helpForAI(game.places(), k => w.has(k))); game.toast('Copied. Paste it to an AI, then paste its answer over the text'); } catch { game.no('The browser wouldn’t let it be copied'); } }, 'link', { title: 'Copies everything an AI needs to write a routine for this world' }), button('Show me how this works', () => this.teach(), 'link')));
    ed.pieces.append(this.research);
    const shelf = (this.shelf = new Shelf({
      text: () => ed.text, name: () => this.train?.name ?? 'Routine', no: s => game.no(s),
      use: s => { ed.replace(s); game.feel.play('done', 'tiny', undefined, { sound: 'done' }); },
      gone: (name, undo) => game.hud.toast(`Threw out ${name}`, false, undo, 'Undo'),
    }));
    this.left = div('tabs', ...([['cards', 'Cards'], ['library', 'Library']] as const).map(([k, name]) => button(name, () => this.side(k), 'tab', { 'data-side': k })));
    ed.pieces.prepend(this.left); ed.pieces.append(shelf.root);
    this.side('cards');
    this.root.replaceChildren(div('paper-card desk-card', div('head', this.face, this.state, this.bar, button('', () => this.close(), icon('close'), { title: 'Close', 'aria-label': 'Close' })), ed.root), this.lesson);
    this.root.hidden = false;
    this.lesson.hidden = true; this.part = -1;
    game.root.classList.add('at-desk');
    game.tools.pick('look');
    game.feel.play('open', 'tiny', undefined, { sound: 'open' });
    if (!setting<boolean>('taught')) this.teach();
    this.refresh();
  }
  /** What's down the left: cards to add, or routines that were kept. */
  private side(k: 'cards' | 'library') {
    this.ed!.pieces.dataset.side = k;
    for (const b of this.left.querySelectorAll<HTMLElement>('[data-side]')) b.setAttribute('aria-pressed', String(b.dataset.side === k));
    if (k === 'library') this.shelf!.draw();
  }
  /** Takes another train's routine as a start for this one. */
  private copy(at: HTMLElement, from: Seen[]) { this.ed!.pick(at, from.map(t => ({ label: t.name, pic: picture(t.engine), do: () => { this.ed!.replace(t.routine); this.game.feel.play('done', 'tiny', undefined, { sound: 'done' }); } }))); }
  close(quiet = false) {
    if (!this.ed) return false;
    if (this.ed.close() && !quiet) return true;
    this.ed = undefined;
    this.root.hidden = true;
    this.game.root.classList.remove('at-desk');
    return true;
  }
  /** Steps aside so that something on the table can be clicked. */
  private point(f: (name: string) => void) { this.root.hidden = true; this.game.root.classList.remove('at-desk'); this.game.point(f, () => { if (this.ed) { this.root.hidden = false; this.game.root.classList.add('at-desk'); this.refresh(); } }); }

  private async give() {
    const ed = this.ed!, { game, id } = this, text = ed.text, bad = ed.faults[0];
    if (bad) { game.no(`Line ${bad.line}: ${bad.msg}`); return false; }
    const r = await game.world.order({ k: 'routine', trains: [id], text });
    if (r.why) { game.no(r.why); return false; }
    this.was = text; this.drafts.delete(id);
    this.refresh();
    return true;
  }
  private async go() {
    const { game, id } = this, t = this.train, ed = this.ed;
    if (!t || !ed) return;
    if (!ed.text.trim()) return game.no('Give it a routine first');
    if (this.draft(id) !== undefined && !(await this.give())) return;
    const r = await game.world.order({ k: 'run', trains: [id], on: true, restart: !!t.flag });
    if (r.why) game.no(r.why); else game.feel.play('done', 'tiny', undefined, { sound: 'done' });
    this.refresh();
  }
  /** The two-stop routine: point at one station, then the other. */
  private between() {
    this.point(a => { this.game.toast(`From ${a}. Now click where it should go`); this.point(b => {
      if (a === b) return this.game.no('Choose two different places');
      this.ed?.replace(both(a, b));
      this.game.feel.play('done', 'tiny', undefined, { sound: 'done' });
    }); });
  }

  /** The train whose routine is open. */
  get watching() { return this.ed && !this.root.hidden ? this.id : 0; }
  refresh() {
    const { ed, game } = this, t = this.train, w = game.world;
    if (!ed) return;
    if (!t) { this.close(true); return; }
    if (t.routine !== this.was) { if (!this.drafts.has(t.id)) ed.set(t.routine); this.was = t.routine; }
    const draft = this.draft(t.id) !== undefined, empty = !ed.text.trim(), says = t.flag ? t.flag.msg : doing(w, t);
    ed.watch(!draft && w.watched?.train === t.id ? w.watched : undefined);
    ed.mark(t.on && !draft ? t.line : 0, t.flag && !draft && t.flag.line ? { line: t.flag.line, msg: t.flag.msg } : undefined);
    fill(this.face, t.name + t.engine, () => [pic(picture(t.engine), '', 'pic big'), el('h2', {}, `${t.name}’s routine`)]);
    fill(this.state, says + !!t.flag, () => [span(t.flag ? 'bad' : '', says.replace(/^./, c => c.toUpperCase()))]);
    const others = [...w.trains.values()].filter(o => w.mine(o) && o.id !== t.id && o.routine.trim()).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
    fill(this.bar, `${draft}${empty}${t.on}${!!t.flag}${w.has('copy')}${others.map(o => o.id + o.name)}`, () => [
      button('Undo', () => ed.undo(), 'link'),
      draft && t.routine.trim() && button('Put it back', () => { this.drafts.delete(t.id); ed.set(t.routine); this.refresh(); }, 'link', { title: 'Go back to the routine it’s using now' }),
      empty && button('Fill it in for two stations', () => this.between(), 'btn light small'),
      others.length > 0 && button('Copy from…', e => this.copy(e.currentTarget as HTMLElement, others.map(o => w.trains.get(o.id)!).filter(o => o)), 'btn light small'),
      !empty && w.has('copy') && button('Give to others', () => game.hud.trains('all', ed.text), 'btn light small'),
      draft && t.on && !t.flag && button('Use this routine', () => void this.give(), 'btn main small use'),
      t.on && !t.flag ? button('Stop', () => void game.world.order({ k: 'run', trains: [t.id], on: false }), `btn small ${icon('pause')}`) : button('Go', () => void this.go(), `btn main small go ${icon('play')}`),
    ]);
    const ready = PIECES.filter(p => game.canResearch(p.id)).length, left = PIECES.filter(p => !w.has(p.id)).length;
    fill(this.research, `${ready},${left}`, () => [left > 0 && button(ready ? `Research: ${ready} new` : 'Research more cards', () => game.hud.research(), ready ? 'btn main small' : 'link')]);
    this.follow();
  }

  // ---- The lesson
  private teach() {
    this.side('cards');
    const { game } = this, ed = this.ed!, w = game.world, towns = [...w.towns.values()].sort((x, y) => x.id - y.id), a = towns.find(t => t.name === 'Thistleford')?.name ?? towns[0].name, b = towns.find(t => t.name === 'Cindermoor')?.name ?? towns[1]?.name ?? a;
    const kinds = () => ed.kinds, count = (k: string) => kinds().filter(x => x === k).length, goes = () => placesIn(ed.text);
    const end: Part = { title: 'That’s all there is to it', text: 'Drag cards to move them, and press × to take one out. New cards come from Research as you deliver more.', on: '.pieces .row', next: 'Done' };
    this.parts = ed.text.trim() ? [
      { title: 'This is its routine', text: 'The train does each card from top to bottom, then starts again. The one with the paper clip is what it’s doing now.', on: '.cards', next: 'Next' },
      { title: 'Cards to add', text: 'Click one to add it under the card you’ve chosen, or drag it to where you want it.', on: '.pieces', next: 'Next' },
      { title: 'The same thing, written down', text: 'This always matches the cards. Type here if you’d rather, or paste in a routine from somewhere else.', on: '.side-text', next: 'Next' },
      { title: 'Nothing changes until you say so', text: 'The train keeps to its old routine while you work. Press “Use this routine” when you’re happy.', on: '.desk-acts', next: 'Next' },
      end,
    ] : [
      { title: 'Tell your train what to do', text: 'A routine is a stack of cards. The train does each one from top to bottom, then starts again. Let’s make one.', on: '.cards', next: 'Let’s go' },
      { title: 'Where should it go first?', text: `Click “Go to”, then choose ${a} from the list.`, on: "[data-new='go']", done: () => goes().length > 0 },
      { title: 'Let people on', text: 'Click “Load”. It waits until the train’s full, or until 30 seconds have gone by.', on: "[data-new='load']", done: () => count('load') > 0 },
      { title: 'Then where?', text: `Add another “Go to”, and choose ${b}.`, on: "[data-new='go']", done: () => new Set(goes()).size > 1 },
      { title: 'Let people off', text: 'Click “Unload”. This is where you get paid.', on: "[data-new='unload']", done: () => count('unload') > 0 },
      { title: 'Don’t come home empty', text: `People in ${b} want to go to ${a} too. Add “Load” at the bottom. Then click the first “Go to” card, and add “Unload” under it.`, on: '.cards', done: () => count('load') > 1 && count('unload') > 1, next: 'Leave it', help: ['Do it for me', () => ed.replace(both(goes()[0] ?? a, goes().find(x => x !== goes()[0]) ?? b))] },
      { title: 'Off it goes', text: 'Press Go. The train carries on by itself, even while you do something else.', on: '.go', done: () => !!this.train?.on },
      end,
    ];
    this.turn(0);
  }
  private turn(n: number) {
    this.part = n < this.parts.length ? n : -1;
    if (n >= this.parts.length) change('taught', true);
    this.lesson.dataset.key = '';
    this.follow();
  }
  private follow() {
    const p = this.parts[this.part];
    this.lesson.hidden = !p;
    if (p?.done?.()) { this.game.feel.play('done', 'tiny', undefined, { sound: 'done' }); this.turn(this.part + 1); return; }
    // An empty slot comes first, wherever the lesson has got to.
    const want = p && (p.on?.startsWith('[') ? this.root.querySelector('.cards .slot.none') : undefined) || (p?.on ? this.root.querySelector(p.on) : undefined);
    for (const e of this.root.querySelectorAll('.glow')) if (e !== want) e.classList.remove('glow');
    if (!p) return;
    want?.classList.add('glow');
    fill(this.lesson, `${this.part}${p.title}`, () => [span('title', p.title), span('text', p.text), div('row', span('count', `${this.part + 1} of ${this.parts.length}`), this.part < this.parts.length - 1 && button('Skip the lesson', () => this.turn(this.parts.length), 'link'), p.help && button(p.help[0], p.help[1], 'btn main small'), p.next && button(p.next, () => this.turn(this.part + 1), `btn small ${p.help ? 'light' : 'main'}`))]);
  }
}
const both = (a: string, b: string) => `loop:\n    go('${a}')\n    unload until empty\n    load until full or 30s\n    go('${b}')\n    unload until empty\n    load until full or 30s`;
