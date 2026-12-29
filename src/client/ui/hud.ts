/** Everything around the edge of the screen: money and warnings, the building tray, lists, books and settings. */
import { TERRAIN, BUILDINGS, DECOR, DECOR_IDS, ENGINE_IDS, ENGINES, GOOD_IDS, GOODS, LIVERIES, WAGON_IDS, WAGONS, type BuildingId } from '../../sim/data.ts';
import { open, owns, rewardText, STATIONS, type Milestone } from '../../sim/progress.ts';
import { prestigeIcon } from './art.ts';
import { bookPage, reward, sticker, title } from './book.ts';
import { Research } from './research.ts';
import type { Game } from '../game.ts';
import { ACTIONS, bind, change, keyName, keyOf, onSetting, setting, SETTINGS, unbindAll, type Setting, GRAPHICS, graphics, tune } from '../settings.ts';
import type { Seen } from '../state/world.ts';
import { RELEASES, VERSION } from '../releases.ts';
import { bar, button, div, el, fill, icon, money, pic, span } from './dom.ts';
import { picture } from './icons.ts';
import { BUILT, KINDS, SHAPES, type Tool } from './tools.ts';
import { codeIn } from '../../net/code.ts';
import { doing, inTrouble } from './cards.ts';
import { invitePage } from './invite.ts';

type Filter = 'all' | 'waiting' | 'flagged' | 'fuel' | 'losing';
const FILTERS: [Filter, string][] = [['all', 'All'], ['waiting', 'Waiting'], ['flagged', 'Flagged'], ['fuel', 'Low fuel'], ['losing', 'Losing money']];
const TRAY: [Tool, string, string][] = [['track', 'Track', 'track'], ['signals', 'Signals', 'signals'], ['structures', 'Structures', 'structure'], ['wires', 'Wires', 'wire'], ['copy', 'Copy', 'copy'], ['decor', 'Decorate', 'flowers'], ['land', 'Ground', 'land'], ['remove', 'Remove', '']];

/** The version in the bottom left corner. Clicking it opens what's new. */
export const versionTag = (act: () => void) => button(`Version ${VERSION}`, act, 'version', { title: 'What’s new' });
export const newsPage = () => div('news', ...RELEASES.map(r => el('section', {}, el('h3', {}, r.name), div('dated', `Version ${r.version}, ${r.date}`), el('ul', {}, ...r.notes.map(n => el('li', {}, n))))));

export class Hud {
  readonly root = div('hud');
  readonly left = div('top-left');
  private purse = span('sum'); private points = span('points'); private rate = span('rate'); private warnings = div('warnings');
  private tray = div('tray'); private options = div('options');
  private toasts = div('toasts'); private saying = div('saying'); private log = div('log'); private big = div('big');
  private speed = div('speed');
  private stage = div('stage-cards');
  private shown = 0; private bump = 0;
  private sheet?: { name: string; e: HTMLElement; live?(): void };
  private filter: Filter = 'all';
  private picked = new Set<number>();
  private giving?: string;
  private input = el('input', { maxLength: 400, placeholder: 'Say something', 'aria-label': 'Chat' });
  private game: Game;
  /** Something is covering the game. */
  blocked = false;
  binding = false;
  private find!: HTMLElement;

  constructor(game: Game) {
    this.game = game;
    this.saying.hidden = this.stage.hidden = true;
    const top = (name: string, label: string, act: () => void, image: Node) => { const b = button('', act, 'btn light top', { title: label, 'aria-label': label }); b.append(image, span('', name)); return b; };
    const right = div('top-right',
      top('Trains', 'Train list', () => game.act('trains'), pic(picture('steam1'))), top('Charts', 'Charts', () => game.act('charts'), bars()), top('Research', 'Research map', () => game.act('research'), svg('M4 6h6l5 6h5M4 18h6l5-6M4 6v.1M4 18v.1M20 12v.1')), (this.find = top('Milestones', 'Milestones', () => game.act('book'), svg('M12 3l2.7 5.9 6.3.7-4.7 4.3 1.3 6.3L12 17l-5.6 3.2 1.3-6.3L3 9.600l6.300-.7z'))), top('Menu', 'Menu', () => this.menu(), svg('M4 6h16M4 12h16M4 18h16')));
    this.left.append(div('purse', pic(picture('coin')), this.purse, this.rate, this.points), this.warnings);
    for (const [t, name, image] of TRAY) {
      const b = button('', () => game.act(t), `slot-btn${t === 'remove' ? ' brick' : ''}`, { 'data-tool': t, title: name });
      b.append(image ? pic(picture(image)) : el('i', { className: icon('close') }), span('name', name), span('key', ''));
      this.tray.append(b);
    }
    const undo = button('', () => void game.undo(), 'slot-btn', { title: 'Undo (Ctrl+Z)' });
    undo.append(svg('M9 5 4 10l5 5M4 10h9a5 5 0 0 1 0 10h-3'), span('name', 'Undo'));
    this.tray.append(undo);
    const form = el('form', { className: 'say', onsubmit: (e: Event) => { e.preventDefault(); const t = this.input.value.trim(); if (t) game.world.say({ k: 'chat', text: t }); this.input.value = ''; this.input.blur(); } }, this.input);
    this.input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') this.input.blur(); };
    const talk = this.talk = div('talk', this.log, form);
    talk.hidden = !game.mates;
    this.root.append(this.left, right, talk, div('bottom', this.options, this.tray), versionTag(() => this.news()), this.saying, this.toasts, this.speed, this.big, this.stage);
    onSetting(() => { this.root.style.setProperty('zoom', String(setting('uiScale') / 100)); for (const b of this.tray.querySelectorAll<HTMLElement>('[data-tool]')) b.querySelector('.key')!.textContent = keyName(keyOf(b.dataset.tool!)); });
    this.shown = game.world.money;
    this.refresh();
  }

  // ---- Words
  toast(text: string, bad = false, act?: () => void, label = 'Show me') {
    const same = [...this.toasts.children].find(e => e.firstChild?.textContent === text) as HTMLElement | undefined;
    if (same) { same.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], 140); return; }
    const e = div(`toast${bad ? ' bad' : ''}`, span('', text), act && button(label, () => { act(); e.remove(); }, 'btn small light'));
    e.setAttribute('role', 'status');
    this.toasts.append(e);
    while (this.toasts.children.length > 4) this.toasts.firstChild!.remove();
    setTimeout(() => { e.classList.add('gone'); setTimeout(() => e.remove(), 300); }, act ? 9000 : 3600);
  }
  /** Something that stays until it's over. */
  say(text?: string) { this.saying.hidden = !text; this.saying.textContent = text ?? ''; }
  chat(who: number, text: string) {
    const p = this.game.world.players.get(who), e = div('line', span('who', p?.name ?? 'Someone'), text);
    e.style.setProperty('--livery', LIVERIES[p?.livery ?? 0]);
    this.log.append(e); this.log.scrollTop = 1e6;
    while (this.log.children.length > 60) this.log.firstChild!.remove();
    setTimeout(() => e.classList.add('old'), 12000);
  }
  type() { this.input.focus(); }
  ribbon(name: string, makes: BuildingId[]) {
    const e = div('ribbon', div('band', name), makes.length > 0 && div('makes', ...makes.map(b => span('n', pic(picture(b)), BUILDINGS[b].name))));
    this.big.append(e);
    setTimeout(() => e.classList.add('gone'), 3600); setTimeout(() => e.remove(), 4200);
  }
  /** A milestone has been reached: its sticker is unwrapped, with a button to claim it. One at a time. */
  sticker(m: Milestone) {
    this.waitingStickers.push(m);
    if (this.waitingStickers.length === 1) this.unwrap();
  }
  private waitingStickers: Milestone[] = [];
  private unwrap() {
    const m = this.waitingStickers[0];
    if (!m) return;
    const next = () => { this.waitingStickers.shift(); this.unwrap(); };
    // It may have been claimed from the list while others were being shown.
    if (!this.game.world.me.waiting.includes(m.id)) return next();
    let gone = false;
    const leave = () => {
      if (gone) return;
      gone = true;
      e.classList.add('gone');
      setTimeout(() => { e.remove(); next(); }, 700);
    };
    const e = div('unwrap', div('wrapped', sticker(m.family, m.level), div('wrapper')), div('what', span('title', title(m)), reward(m), button('Claim', () => { this.claim(m.id, e.querySelector('.btn')); leave(); }, 'btn main')));
    this.big.append(e);
    this.game.feel.play('sticker', 'large', undefined, { sound: 'sticker', mine: true });
    // With more behind it, each is shown for less long. Unclaimed ones stay on the Milestones button.
    setTimeout(leave, this.waitingStickers.length > 1 ? 3600 : 7000);
  }
  private claim(id?: string, from?: Element | null) {
    // Taken before anything is redrawn, so the confetti comes from the button that was pressed.
    const r = from?.getBoundingClientRect(), burst = { x: r ? r.x + r.width / 2 : innerWidth / 2, y: r ? r.y + r.height / 2 : innerHeight / 3 };
    void this.game.world.order({ k: 'claim', id }).then(r => {
      if (r.why) return this.game.no(r.why);
      this.game.feel.play('claim', 'medium', undefined, { sound: 'done', mine: false, burst });
      this.game.desk.refresh();
      this.sheet?.live?.();
    });
  }
  earned(sum: number) { this.bump = Math.min(1, this.bump + 0.25 + sum / 400); }
  roll(dt: number) {
    const m = this.game.world.money;
    this.shown += (m - this.shown) * Math.min(1, dt * 9);
    if (Math.abs(m - this.shown) < 0.6) this.shown = m;
    const t = money(this.shown);
    if (this.purse.textContent !== t) this.purse.textContent = t;
    this.bump = Math.max(0, this.bump - dt * 3.5);
    this.purse.style.scale = String(1 + this.bump * 0.09);
  }

  // ---- What changes by itself
  refresh() {
    const { world: w, tools: t } = this.game, me = w.me;
    if (!me) return;
    this.talk.hidden = !this.game.mates;
    const income = me.income.slice(-4, -1), mean = income.length ? income.reduce((a, b) => a + b, 0) / income.length : 0;
    this.rate.textContent = income.length ? `${mean >= 0 ? '+' : ''}${money(mean)} a minute` : '';
    let low = 0, flagged = 0;
    for (const x of w.trains.values()) if (w.mine(x)) { if (this.passes(x, 'fuel')) low++; if (x.flag) flagged++; }
    fill(this.warnings, `${low},${flagged}`, () => [low > 0 && this.warn(picture('coalstop'), `${low} low on fuel`, 'fuel'), flagged > 0 && this.warn(picture('flag'), `${flagged} flagged`, 'flagged')]);
    for (const b of this.tray.querySelectorAll<HTMLElement>('[data-tool]')) {
      const id = b.dataset.tool as Tool, on = t.tool === id || (id === 'copy' && t.tool === 'paste'), lock = (id === 'land' && !w.has('terraform') && 'terraform') || (id === 'wires' && !w.has('wire') && 'wire') || (id === 'signals' && !w.has('block') && 'block') || '';
      b.setAttribute('aria-pressed', String(on)); b.classList.toggle('locked', !!lock);
      b.title = lock ? this.game.lockText(lock) : b.querySelector('.name')!.textContent!;
    }
    const ready = me.waiting.length;
    this.find.classList.toggle('ready', ready > 0); this.find.dataset.n = String(ready || '');
    fill(this.points, String(me.points), () => [prestigeIcon(), String(me.points)]);
    this.points.title = 'Prestige';
    this.choices();
    this.speed.hidden = !setting<boolean>('fps');
    if (!this.speed.hidden) this.speed.textContent = `${Math.round(1000 / this.game.scene.ms)} fps${w.trip && !this.game.host.local ? `, ${Math.round(w.trip)} ms ping` : ''}`;
    if (this.frame++ % 3 === 0) this.sheet?.live?.();
  }
  private frame = 0;
  private warn(image: string, text: string, f: Filter) { const b = button('', () => this.trains(f), 'warning'); b.append(pic(image), text); return b; }
  /** The small tray over the big one: which signal, which building, how high. */
  private choices() {
    const { tools: t, world: w } = this.game, k = (id: string) => keyName(keyOf(id));
    const key = `${t.tool},${t.how},${t.kind},${t.built},${t.decor},${t.up},${w.me.has.length},${k('raise')},${k('lower')},`;
    this.options.hidden = t.tool === 'look';
    const slot = (image: string, name: string, cost: string, on: boolean, lock: string, act: () => void) => { const b = button('', () => { if (lock) this.game.no(lock); else { act(); this.refresh(); } }, `slot-btn${lock ? ' locked' : ''}`, { 'aria-pressed': String(on), title: lock || name }); b.append(pic(picture(image)), span('name', name), lock ? el('i', { className: `lock ${icon('lock')}` }) : span('cost', cost)); return b; };
    fill(this.options, key, () => {
      if (t.tool === 'signals') return [...KINDS.map(([id, name]) => slot(id, name.replace(' signal', ''), String({ block: 15, chain: 25, priority: 35 }[id]), t.kind === id, w.has(id) ? '' : this.game.lockText(id), () => { t.kind = id; t.stale_(); })), span('tip', TIPS[t.kind])];
      if (t.tool === 'structures') return [...BUILT.map(([, , name, image, lock], i) => slot(image, name, String([100, 120, 120, 20, 150, 10, 500][i]), t.built === i, this.game.unlocked(lock) ? '' : this.game.lockText(lock), () => { t.next(i - t.built); })), span('tip', WHAT[t.built])];
      if (t.tool === 'decor') return DECOR_IDS.map((id, i) => slot(id, DECOR[id].name, String(DECOR[id].cost), t.decor === i, '', () => { t.next(i - t.decor); }));
      if (t.tool === 'track' || t.tool === 'wires') return [button('−', () => { t.raise(-1); this.refresh(); }, 'btn small light', { title: `Lower (${k('lower')})` }), span('high', t.up ? `${t.up} up` : 'On the ground'), button('+', () => { t.raise(1); this.refresh(); }, 'btn small light', { title: `Higher (${k('raise')})` }), span('tip', t.tool === 'wires' ? 'Drag along track to wire it. A substation must be near.' : 'Drag to lay. Raise it 3 to pass over other track.')];
      if (t.tool === 'land') return [...SHAPES.map(([how, name, image]) => slot(image, name, String(TERRAIN.step), t.how === how, w.has('terraform') ? '' : this.game.lockText('terraform'), () => { t.how = how; t.stale_(); })), span('tip', t.how === 'level' ? 'Drag from the height you want.' : 'Click or drag. Each square costs this much a step.')];
      if (t.tool === 'copy') return [span('tip', 'Drag over track to copy it with its signals.')];
      if (t.tool === 'paste') return [span('tip', 'Click to lay it down.')];
      if (t.tool === 'remove') return [span('tip', 'Click one thing, or drag over many. You get most of the money back.')];
      return [];
    });
  }

  // ---- Cards in the middle
  close() { if (this.blocked) return true; if (!this.sheet) return false; this.sheet.e.remove(); this.sheet = undefined; this.giving = undefined; this.stage.hidden = true; if (this.game.host.local) this.game.world.say({ k: 'pause', on: false }); return true; }
  private talk!: HTMLElement;
  private put(name: string, title: string, body: Node[], live?: () => void, cls = '') {
    const again = this.sheet?.name === name;
    this.close();
    if (again) return;
    const e = div(`paper-card ${cls}`, div('head', el('h2', {}, title), button('', () => this.close(), icon('close'), { title: 'Close', 'aria-label': 'Close' })), ...body);
    e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', title);
    this.stage.hidden = false; this.stage.replaceChildren(e);
    this.sheet = { name, e, live };
    this.game.feel.play('open', 'tiny', undefined, { sound: 'open' });
    live?.();
  }
  private passes(t: Seen, f: Filter) {
    const w = this.game.world, e = ENGINES[t.engine];
    if (f === 'waiting') return t.on && (t.state === 'signal' || t.state === 'waiting');
    if (f === 'flagged') return !!t.flag;
    if (f === 'fuel') return !t.stored && e.fuel !== 'wire' && w.fuelOf(t, w.now < t.motion.t ? t.motion.s : this.game.scene.trains.drawn.get(t.id)?.s ?? t.motion.s) < 0.15;
    if (f === 'losing') return t.on && t.recent < 0;
    return true;
  }
  /** How the list of trains is put in order, and which words and kinds it's narrowed to. */
  private order: { by: string; down: boolean } = { by: 'name', down: false };
  private words = ''; private engine = ''; private wagon = '';
  /** Every train the player has. With a routine to give, it picks who gets it. */
  trains(filter: Filter = 'all', giving?: string) {
    if (this.sheet?.name === 'trains' && (filter !== 'all' || giving)) this.close();
    this.filter = filter; this.picked.clear(); this.words = this.engine = this.wagon = '';
    const { game } = this, w = game.world, live = () => this.sheet?.live?.();
    const fuel = (t: Seen) => (ENGINES[t.engine].fuel === 'wire' ? 1 : w.fuelOf(t, game.scene.trains.drawn.get(t.id)?.s ?? t.motion.s));
    const COLUMNS: { id: string; name: string; number?: boolean; of(t: Seen): string | number }[] = [
      { id: 'name', name: 'Train', of: t => t.name }, { id: 'doing', name: 'Doing', of: t => `${t.flag ? 0 : 1}${doing(w, t)}` }, { id: 'load', name: 'Wagons', number: true, of: t => t.cars.length },
      { id: 'fuel', name: 'Fuel', number: true, of: fuel }, { id: 'recent', name: 'Lately', number: true, of: t => t.recent }, { id: 'made', name: 'Profit', number: true, of: t => t.made - t.spent },
    ];
    const search = el('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search trains', oninput: () => { this.words = search.value; live(); } });
    search.onkeydown = e => { if (e.key !== 'Escape') e.stopPropagation(); };
    const choose = (label: string, l: [string, string][], set: (v: string) => void) => { const s = el('select', { 'aria-label': label, onchange: () => { set(s.value); live(); } }, el('option', { value: '' }, label), ...l.map(([v, n]) => el('option', { value: v }, n))); return s; };
    const tabs = div('chips'), body = el('tbody'), none = div('empty'), foot = div('foot'), rows = new Map<number, { row: HTMLElement; tick: HTMLInputElement; cells: HTMLElement[] }>();
    const all = el('input', { type: 'checkbox', 'aria-label': 'Choose all', onchange: () => { for (const t of shown) if (all.checked) this.picked.add(t.id); else this.picked.delete(t.id); live(); } });
    const heads = COLUMNS.map(c => { const th = el('th', { scope: 'col', className: c.number ? 'number-cell' : '' }, button(c.name, () => { this.order = { by: c.id, down: this.order.by === c.id ? !this.order.down : !!c.number }; live(); }, 'sort')); return th; });
    const table = el('table', { className: 'train-table' }, el('thead', {}, el('tr', {}, el('th', { className: 'tick-cell' }, all), ...heads)), body);
    let shown: Seen[] = [];
    const make = (t: Seen) => {
      const id = t.id, tick = el('input', { type: 'checkbox', 'aria-label': `Choose ${t.name}`, onchange: () => { if (tick.checked) this.picked.add(id); else this.picked.delete(id); live(); } });
      const cells = COLUMNS.map(c => el('td', { className: `${c.id}-cell${c.number ? ' number-cell' : ''}` })), row = el('tr', {}, el('td', { className: 'tick-cell' }, el('label', {}, tick)), ...cells);
      row.onclick = e => { if ((e.target as Element).closest('.tick-cell')) return; if (giving !== undefined) { tick.click(); return; } this.close(); game.choose({ k: 'train', id }); game.flyTo({ k: 'train', id }); };
      return { row, tick, cells };
    };
    this.put('trains', giving === undefined ? 'Your trains' : 'Who gets this routine?', [
      div('finder', search, choose('Any engine', ENGINE_IDS.map(e => [e, ENGINES[e].name]), v => { this.engine = v; }), choose('Any wagon', WAGON_IDS.map(k => [k, WAGONS[k].name]), v => { this.wagon = v; }), tabs), div('table-box', table, none), foot], () => {
      const l = [...w.trains.values()].filter(t => w.mine(t)), words = this.words.trim().toLowerCase().split(/\s+/).filter(Boolean);
      for (const id of this.picked) if (!w.trains.has(id)) this.picked.delete(id);
      const found = l.filter(t => (!this.engine || t.engine === this.engine) && (!this.wagon || t.cars.some(c => c.kind === this.wagon)) && words.every(q => `${t.name} ${doing(w, t)} ${t.routine} ${ENGINES[t.engine].name} ${t.cars.map(c => `${WAGONS[c.kind].name} ${c.n && c.good ? GOODS[c.good].name : ''}`).join(' ')}`.toLowerCase().includes(q)));
      fill(tabs, `${this.filter}:${FILTERS.map(([f]) => found.filter(t => this.passes(t, f)).length)}`, () => FILTERS.map(([f, name]) => button(`${name} ${found.filter(t => this.passes(t, f)).length}`, () => { this.filter = f; live(); }, 'chip', { 'aria-pressed': String(this.filter === f) })));
      const by = COLUMNS.find(c => c.id === this.order.by)!, sign = this.order.down ? -1 : 1, name = (a: Seen, b: Seen) => a.name.localeCompare(b.name, 'en', { numeric: true }) || a.id - b.id;
      const keys = new Map(found.map(t => [t.id, by.of(t)]));
      shown = found.filter(t => this.passes(t, this.filter)).sort((a, b) => { const x = keys.get(a.id)!, y = keys.get(b.id)!; return (typeof x === 'number' ? x - (y as number) : x.localeCompare(y as string, 'en', { numeric: true })) * sign || name(a, b); });
      heads.forEach((h, i) => h.setAttribute('aria-sort', COLUMNS[i].id === by.id ? (this.order.down ? 'descending' : 'ascending') : 'none'));
      const show = shown.slice(0, 300), list = show.map(t => {
        let r = rows.get(t.id);
        if (!r) rows.set(t.id, (r = make(t)));
        const [a, b, c, d, e, f] = r.cells, says = t.flag ? t.flag.msg.replace(/^./, x => x.toUpperCase()) : doing(w, t), left = fuel(t), profit = t.made - t.spent;
        r.tick.checked = this.picked.has(t.id); r.row.classList.toggle('picked', r.tick.checked);
        fill(a, t.name + t.engine, () => [div('who-cell', pic(picture(t.engine)), span('name', t.name))]);
        fill(b, says, () => [span(inTrouble(t) ? 'bad' : '', says)]);
        fill(c, t.cars.map(x => `${x.kind}${x.good}${x.n > 0}`).join(), () => [div('cars', ...t.cars.map(x => { const p = pic(picture(x.n > 0 && x.good ? x.good : x.kind)); p.title = x.n > 0 && x.good ? GOODS[x.good].name : `${WAGONS[x.kind].name}, empty`; return p; }))]);
        fill(d, ENGINES[t.engine].fuel === 'wire' ? 'wire' : `${Math.round(left * 20)}`, () => (ENGINES[t.engine].fuel === 'wire' ? ['Wires'] : [bar(left, left < 0.15 ? 'low' : '')]));
        fill(e, `${Math.round(t.recent)}`, () => [span(t.recent < 0 ? 'bad' : '', `${t.recent >= 0 ? '+' : ''}${money(t.recent)}`)]);
        fill(f, `${Math.round(profit)}`, () => [span(profit < 0 ? 'bad' : '', money(profit))]);
        return r.row;
      });
      // Rows only move when the order changes, so that one can be clicked while its numbers tick over.
      const key = show.map(t => t.id).join();
      if (body.dataset.key !== key) { body.dataset.key = key; body.replaceChildren(...list); }
      fill(none, `${l.length > 0}${shown.length}`, () => (!shown.length ? [l.length ? 'None like that' : 'No trains yet'] : shown.length > show.length ? [`And ${shown.length - show.length} more`] : []));
      const n = this.picked.size, inView = shown.filter(t => this.picked.has(t.id)).length;
      all.checked = shown.length > 0 && inView === shown.length; all.indeterminate = inView > 0 && inView < shown.length;
      fill(foot, `${n},${shown.length},${l.length}`, () => {
        const ids = () => [...this.picked], says = span('fill', n ? `${n} chosen` : `${shown.length} of ${l.length}`);
        if (giving !== undefined) return [says, button(`Give it to ${n}`, async () => { const r = await w.order({ k: 'routine', trains: ids(), text: giving }); if (r.why) game.no(r.why); else this.toast(`${n} ${n === 1 ? 'train has' : 'trains have'} a new routine`); this.close(); }, 'btn main', { disabled: !n })];
        const run = (on: boolean) => async () => { const r = await w.order({ k: 'run', trains: ids(), on }); if (r.why) game.no(r.why); };
        return [says, button('Go', run(true), 'btn small main', { disabled: !n }), button('Stop', run(false), 'btn small', { disabled: !n })];
      });
    }, 'broad');
    if (giving === undefined) search.focus();
  }
  charts() {
    const a = div('chart'), b = div('chart'), table = div('totals');
    this.put('charts', 'How it’s going', [el('h3', {}, 'Money made each minute'), a, el('h3', {}, 'Goods delivered each minute'), b, el('h3', {}, 'Delivered so far'), table], () => {
      const me = this.game.world.me;
      fill(a, me.income.join(), () => [chart(me.income.slice(-30), '')]);
      fill(b, me.moved.join(), () => [chart(me.moved.slice(-30), 'delivered')]);
      const got = GOOD_IDS.filter(g => me.got[g]);
      fill(table, JSON.stringify(me.got), () => got.length ? got.map(g => span('n', pic(picture(g)), `${GOODS[g].name} `, el('b', {}, money(me.got[g]!)))) : [span('', 'Nothing yet.')]);
    });
  }
  book() {
    const page = bookPage(this.game.world, (id, from) => this.claim(id, from));
    this.put('book', 'Milestones', [page.body], page.live, 'broad');
  }
  research() {
    const map = new Research(this.game);
    this.put('research', 'Research', [map.body], () => map.live(), 'broad');
  }

  // ---- Menu and settings
  menu() {
    const { game } = this, h = game.host, w = game.world;
    const people = div('people', ...[...w.players.values()].map(p => { const e = span(`person${p.online ? '' : ' away'}`, p.name + (p.online ? '' : ' (away)')); e.style.setProperty('--livery', LIVERIES[p.livery]); return e; }));
    this.put('menu', w.name, [
      h.local ? undefined : el('h3', {}, 'On this table'), h.local ? undefined : people, h.address ? div('note', `Friends can join ${codeIn(h.address) ? 'with the code' : 'at'} ${h.address}`) : undefined,
      div('stack-buttons', button('Carry on', () => this.close(), 'btn main'),
        h.local ? button('Save now', async () => { this.toast((await h.save()) ? 'Saved' : 'This browser won’t keep saves. Use Save to a file'); }, 'btn') : undefined,
        h.local ? button('Save to a file', () => h.export(), 'btn') : undefined,
        h.share ? button('Invite friends', () => this.invite(), 'btn') : undefined,
        button('Settings', () => { this.settings(); }, 'btn'),
        button(h.local ? 'Save and leave' : 'Leave', () => h.leave(), 'btn warn')),
      div('note', h.local && [...w.players.values()].filter(p => p.online).length < 2 ? 'The world stands still while this card is open.' : 'The world carries on without you.'),
    ].filter(x => x !== undefined) as Node[], undefined, 'narrow');
    // With friends in the world it carries on, whatever the host has open.
    if (this.sheet && h.local) w.say({ k: 'pause', on: true });
  }
  invite() {
    if (!this.game.host.share) return;
    this.close();
    const page = invitePage(this.game, this.game.host.share);
    this.put('invite', 'Invite friends', page.body, page.live, 'narrow');
  }
  news() { this.close(); this.put('news', 'What’s new', [newsPage()]); }
  settings() { this.close(); this.put('settings', 'Settings', [settingsPage(this)], undefined, 'wide'); }
  /** Covers the game with a message, such as while finding the server again. */
  cover(text?: string, ...more: Node[]) { this.blocked = !!text; this.stage.hidden = !text; this.sheet = undefined; this.stage.replaceChildren(...(text ? [div('paper-card narrow', el('h2', {}, text), ...more)] : [])); }
}
const TIPS: Record<string, string> = { block: 'Splits the line, so one train waits here until the stretch ahead is clear.', chain: 'Only lets a train past if it can get out at the next signal too. Use it before junctions.', priority: 'Trains here go first where lines meet.' };
const WHAT = ['Put trains together, and take them apart.', 'Fills steam engines. Bring coal to keep it stocked.', 'Fills diesel engines. Bring diesel to keep it stocked.', 'A named place for a train to wait out of the way.', 'Keeps goods until another train takes them.', 'A named place to send trains by way of.', 'Powers wires nearby.'];
const NS = 'http://www.w3.org/2000/svg';
const make = (k: string, a: Record<string, string | number>, ...kids: Node[]) => { const e = document.createElementNS(NS, k); for (const [n, v] of Object.entries(a)) e.setAttribute(n, String(v)); e.append(...kids); return e; };
const svg = (d: string) => make('svg', { viewBox: '0 0 24 24', class: 'drawn' }, make('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
const bars = () => svg('M5 20V12M12 20V4M19 20v-6');
/** One bar a minute, newest on the right. The bar for this minute is still growing, so it's paler. */
function chart(l: number[], unit: string): Node {
  const W = 520, H = 120, pad = 44, most = Math.max(10, ...l), least = Math.min(0, ...l), nice = (v: number) => { const p = 10 ** Math.floor(Math.log10(v)); return Math.ceil(v / p) * p; }, top = nice(most), low = least < 0 ? -nice(-least) : 0;
  const y = (v: number) => 8 + (1 - (v - low) / (top - low)) * (H - 16), step = (W - pad) / 30, wide = Math.min(12, step - 2);
  const s = make('svg', { viewBox: `0 0 ${W} ${H + 16}`, class: 'bars', role: 'img', 'aria-label': `${l.length} minutes, now ${Math.round(l.at(-1) ?? 0)}` });
  for (const v of [top, (top + low) / 2, 0, ...(y(low) - y(0) > 12 ? [low] : [])]) { s.append(make('line', { x1: pad, x2: W, y1: y(v), y2: y(v), class: v === 0 ? 'zero' : 'grid' })); const t = make('text', { x: pad - 6, y: y(v) + 4, 'text-anchor': 'end' }); t.textContent = money(v); s.append(t); }
  const tip = make('text', { class: 'value', 'text-anchor': 'middle' });
  l.forEach((v, i) => {
    const x = W - (l.length - i) * step + (step - wide) / 2, a = y(Math.max(0, v)), b = y(Math.min(0, v)), h = Math.max(1.5, b - a), r = Math.min(4, h);
    const d = v >= 0 ? `M${x} ${b}V${a + r}q0 ${-r} ${r} ${-r}h${wide - 2 * r}q${r} 0 ${r} ${r}V${b}z` : `M${x} ${a}V${b - r}q0 ${r} ${r} ${r}h${wide - 2 * r}q${r} 0 ${r} ${-r}V${a}z`;
    const ago = l.length - 1 - i, m = make('path', { d, class: `bar${v < 0 ? ' down' : ''}${ago ? '' : ' now'}` }), hit = make('rect', { x: x - 1, y: 0, width: step, height: H, fill: 'transparent' });
    const on = () => { tip.textContent = `${money(v)}${unit ? ` ${unit}` : ''}, ${ago ? `${ago} min ago` : 'this minute'}`; tip.setAttribute('x', String(Math.max(pad + 70, Math.min(W - 70, x)))); tip.setAttribute('y', String(H + 12)); m.classList.add('on'); };
    hit.addEventListener('pointerenter', on); hit.addEventListener('pointerleave', () => { m.classList.remove('on'); tip.textContent = ''; });
    s.append(m, hit);
  });
  s.append(tip);
  return s;
}
const KEY_GROUPS = (id: string) => (['left', 'right', 'up', 'down', 'turnLeft', 'turnRight', 'home'].includes(id) ? 'Camera' : ['trains', 'charts', 'book', 'research', 'busy', 'ping', 'chat'].includes(id) ? 'Cards and company' : 'Building');
/** The settings card, which the main menu shows too. */
export function settingsPage(hud?: { binding: boolean }): HTMLElement {
  const root = div('settings'), tabs = div('chips'), body = div('fields');
  let page: string = 'Sound';
  /** The rows, with a heading wherever the group changes. */
  const grouped = <T>(l: T[], of: (t: T) => string, row: (t: T) => Node) => l.flatMap((t, i) => [...(i && of(l[i - 1]) === of(t) ? [] : [el('h3', { className: 'group' }, of(t))]), row(t)]);
  const field = (s: Setting) => {
    const id = `set-${s.id}`, out = el('output', {}, s.kind === 'range' ? `${GRAPHICS.some(k => k === s.id) ? graphics()[s.id as 'res'] : setting(s.id)}${s.unit ?? ''}` : '');
    // Some follow the overall quality until one of them is changed.
    const tuned = GRAPHICS.find(k => k === s.id), now = <V>(): V => (tuned ? (graphics()[tuned] as V) : setting<V>(s.id));
    const set = (v: unknown) => { if (tuned) tune(tuned, v); else change(s.id, v); if (tuned || s.id === 'graphics') { const top = body.scrollTop; draw(); body.scrollTop = top; } };
    const input = s.kind === 'toggle' ? el('input', { id, type: 'checkbox', checked: now<boolean>(), onchange: (e: Event) => set((e.target as HTMLInputElement).checked) })
      : s.kind === 'range' ? el('input', { id, type: 'range', min: String(s.min), max: String(s.max), step: String(s.step), value: String(now()), oninput: (e: Event) => { const v = Number((e.target as HTMLInputElement).value); if (tuned) tune(tuned, v); else change(s.id, v); out.textContent = `${v}${s.unit ?? ''}`; }, onchange: (e: Event) => { if (tuned) set(Number((e.target as HTMLInputElement).value)); } })
      : el('select', { id, onchange: (e: Event) => set((e.target as HTMLSelectElement).value) }, ...s.options.map(([v, t]) => el('option', { value: v, selected: v === now<string>() }, t)));
    return div(`field ${s.kind}`, el('label', { htmlFor: id }, s.label, s.note && el('small', {}, s.note)), input, s.kind === 'range' && out);
  };
  const draw = () => {
    root.dataset.page = page;
    tabs.replaceChildren(...['Sound', 'Picture', 'Graphics', 'Comfort', 'Playing', 'Keys'].map(p => button(p, () => { page = p; draw(); }, 'chip', { 'aria-pressed': String(page === p) })));
    if (page !== 'Keys') return body.replaceChildren(...grouped(SETTINGS.filter(s => s.page === page), s => s.group, field));
    body.replaceChildren(...grouped(ACTIONS, ([id]) => KEY_GROUPS(id), ([id, label]) => {
      const b = button(keyName(keyOf(id)), () => {
        b.textContent = 'Press a key'; if (hud) hud.binding = true;
        const f = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); removeEventListener('keydown', f, true); if (e.code !== 'Escape') bind(id, e.code); setTimeout(() => { if (hud) hud.binding = false; }); draw(); };
        addEventListener('keydown', f, true);
      }, 'key-btn', { 'aria-label': `Key for ${label}` });
      return div('field key', span('', label), b);
    }), button('Put every key back', () => { unbindAll(); draw(); }, 'link'), div('note', 'Drag to move the table, right drag to turn it, and use the wheel to come closer.'));
  };
  draw();
  root.append(tabs, body);
  return root;
}
