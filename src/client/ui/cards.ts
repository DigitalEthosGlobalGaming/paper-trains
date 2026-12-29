/** The card on the right, about whatever is chosen: a train, a depot, a building, a town or a sheet. */
import { BUILDINGS, ENGINE_IDS, ENGINES, FUEL_STOP, GOODS, LIVERIES, LOCKS, MAX_WAGONS, PAY, WAGON_IDS, WAGONS, YARD, goodsFor, type EngineId, type GoodId, type WagonId } from '../../sim/data.ts';
import { cell } from '../../sim/grid.ts';
import type { Town } from '../../sim/sim.ts';
import type { Stop } from '../../sim/track.ts';
import type { Game } from '../game.ts';
import type { Seen, World } from '../state/world.ts';
import { bar, button, div, el, fill, icon, money, pic, span } from './dom.ts';
import { Editor, helpForAI } from './editor.ts';
import { picture } from './icons.ts';

export interface Chosen { k: 'train' | 'stop' | 'town' | 'sheet'; id: number | string }
export const inTrouble = (t: Seen) => !!t.flag;
/** What a train is up to, in a few words. */
export function doing(w: World, t: Seen): string {
  if (t.flag) return t.flag.jam ? 'Stuck in a ring' : `Line ${t.flag.line} needs a look`;
  const at = t.here ? w.track.stops.get(t.here)?.name : '';
  if (t.stored) return t.on ? 'Leaving the depot' : at ? `In ${at}` : 'In a depot';
  if (!t.on) return 'Stopped';
  return { moving: 'On its way', signal: 'Waiting at a signal', loading: `Loading at ${at || 'a stop'}`, unloading: `Unloading at ${at || 'a stop'}`, waiting: at ? `Waiting at ${at}` : 'Waiting', refuelling: 'Filling up', thinking: 'Thinking', stopped: 'Stopped', stored: 'In a depot', flagged: 'Needs a look' }[t.state];
}
const holds = (w: WagonId) => goodsFor(w).map(g => GOODS[g].name.toLowerCase()).join(', ');

export class Cards {
  readonly root = div('side');
  private game: Game;
  private live?: () => void;
  private editor?: Editor;
  /** Routines being written that haven't been sent. */
  private drafts = new Map<number, string>();
  private order = { engine: 'steam1' as EngineId, cars: ['coach', 'coach'] as WagonId[], count: 1, like: 0 };
  constructor(game: Game) { this.game = game; this.root.hidden = true; }
  dispose() { this.editor?.close(); }

  show(c?: Chosen) {
    this.editor?.close(); this.editor = undefined; this.live = undefined;
    this.root.hidden = !c;
    if (!c) { this.root.replaceChildren(); return; }
    const w = this.game.world, s = c.k === 'stop' ? w.track.stops.get(c.id as number) : undefined;
    const body = c.k === 'train' ? this.train(w.trains.get(c.id as number)) : c.k === 'town' ? this.town(w.towns.get(c.id as number)) : c.k === 'sheet' ? this.sheet(String(c.id)) : s?.kind === 'depot' ? this.depot(s) : s && this.stop(s);
    if (!body) { this.root.hidden = true; return; }
    this.root.replaceChildren(body);
    body.animate?.([{ transform: 'translateX(40px) rotate(1.4deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 190, easing: 'cubic-bezier(.2,1.3,.5,1)' });
    this.refresh();
  }
  refresh() { this.live?.(); }
  private frame(title: string | HTMLElement, image: string, ...body: (Node | false | undefined)[]) {
    return div('paper-card side-card', div('head', pic(image, '', 'pic big'), typeof title === 'string' ? el('h2', {}, title) : title, button('', () => this.game.choose(), icon('close'), { title: 'Close', 'aria-label': 'Close' })), ...body);
  }
  private title(name: string, save: (n: string) => Promise<{ why?: string }>) {
    const f = el('input', { className: 'title-input', value: name, maxLength: 24, 'aria-label': 'Name', title: 'Click to change its name' });
    f.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') f.blur(); };
    f.onchange = async () => { const r = await save(f.value); if (r.why) { this.game.no(r.why); f.value = name; } else name = f.value; };
    return f;
  }
  private async do(c: Parameters<World['order']>[0]) { const r = await this.game.world.order(c); if (r.why) this.game.no(r.why); return r; }

  // ---- Trains
  private train(t?: Seen) {
    if (!t) return;
    const { game } = this, w = game.world, mine = w.mine(t), id = t.id;
    const state = div('state'), strip = div('strip'), gauge = el('div', { className: 'fuel', title: 'How many squares it can go before it needs fuel' }), sums = div('sums'), acts = div('row'), send = div('row send'), home = div('home');
    const owner = w.players.get(t.owner);
    if (!mine) {
      this.live = () => { const n = w.trains.get(id); if (n) this.vitals(n, state, strip, gauge, sums); };
      return this.frame(t.name, picture(t.engine), div('note', `${owner?.name ?? 'Someone'}’s train`), state, strip, div('pair', gauge, sums));
    }
    const ed = (this.editor = new Editor({ has: k => w.has(k), places: () => game.places(), choose: f => game.point(f), changed: s => { const now = w.trains.get(id); if (now && s === now.routine) this.drafts.delete(id); else this.drafts.set(id, s); this.live?.(); } }));
    ed.set(this.drafts.get(id) ?? t.routine);
    ed.root.firstElementChild!.lastElementChild!.before(button('Help for an AI', async () => { try { await navigator.clipboard.writeText(helpForAI(game.places(), k => w.has(k))); game.toast('Copied. Paste it to an AI, then paste its answer in the Text view'); } catch { game.no('The browser wouldn’t let it be copied'); } }, 'link', { title: 'Copies everything an AI needs to write a routine for this world' }));
    let was = t.routine;
    const give = async () => {
      const text = ed.text, bad = ed.faults[0];
      if (bad) { game.no(`Line ${bad.line}: ${bad.msg}`); return false; }
      const r = await this.do({ k: 'routine', trains: [id], text });
      if (r.why) return false;
      was = text; this.drafts.delete(id);
      return true;
    };
    const change = (kind: 'edit' | 'none') => kind === 'edit' && home.toggleAttribute('hidden');
    home.hidden = true;
    this.live = () => {
      const n = w.trains.get(id);
      if (!n) return;
      this.vitals(n, state, strip, gauge, sums);
      if (n.routine !== was) { if (!this.drafts.has(id)) ed.set(n.routine); was = n.routine; }
      const draft = this.drafts.has(id) && this.drafts.get(id) !== n.routine;
      ed.mark(n.on && !draft ? n.line : 0, n.flag && !draft && n.flag.line ? { line: n.flag.line, msg: n.flag.msg } : undefined);
      const following = !!game.scene.view.follow;
      fill(acts, `${n.on}${n.stored}${following}${!!n.flag}`, () => [
        n.on && !n.flag ? button('Stop', () => void this.do({ k: 'run', trains: [id], on: false }), `btn ${icon('pause')}`) : button('Go', async () => { if (this.drafts.has(id) && !(await give())) return; if (!ed.text.trim()) return game.no('Give it a routine first'); void this.do({ k: 'run', trains: [id], on: true, restart: !!n.flag }); }, `btn main ${icon('play')}`),
        button(following ? 'Let go' : 'Follow', () => { game.follow(id); this.live?.(); }, `btn light ${icon('camera')}`),
        n.stored ? button('Wagons', () => change('edit'), 'btn light') : button('Lift out', () => void this.do({ k: 'lift', train: id }), 'btn light', { title: `Puts it back in the nearest depot, for ${PAY.rescue}` }),
        n.stored && button('Sell', async () => { await this.do({ k: 'sell', train: id }); }, 'btn warn', { title: `Gives back ${money((ENGINES[n.engine].cost + n.cars.reduce((a, c) => a + WAGONS[c.kind].cost, 0)) * PAY.refund)}` }),
      ]);
      if (n.stored && !home.hidden) this.wagons(home, n); else if (!n.stored) home.hidden = true;
      fill(send, `${draft}${!ed.text.trim()}${w.has('copy')}`, () => [
        draft && button('Use this routine', () => void give(), 'btn main small'), draft && button('Put it back', () => { this.drafts.delete(id); ed.set(w.trains.get(id)!.routine); this.live?.(); }, 'link'),
        !ed.text.trim() && button('Back and forth…', () => this.shuttle(ed), 'btn main small'),
        !!ed.text.trim() && button('Give to others…', () => (w.has('copy') ? game.hud.trains('all', ed.text) : game.no(game.lockText('copy'))), `link${w.has('copy') ? '' : ' locked'}`),
      ]);
    };
    return this.frame(this.title(t.name, name => w.order({ k: 'rename', what: 'train', id, name })), picture(t.engine), state, strip, div('pair', gauge, sums), acts, home, ed.root, send);
  }
  /** The two-stop routine: point at one station, then the other. */
  private shuttle(ed: Editor) {
    const { game } = this, chosen = game.chosen;
    game.point(a => { game.toast(`From ${a}. Now click where it should go`); game.point(b => {
      if (a === b) return game.no('Choose two different places');
      const full = `loop:\n    go('${a}')\n    unload until empty\n    load until full or 30s\n    go('${b}')\n    unload until empty\n    load until full or 30s`;
      if (game.chosen === chosen) { ed.set(''); ed.text = full; this.drafts.set(chosen!.id as number, full); game.choose(chosen); game.feel.play('done', 'tiny', undefined, { sound: 'done' }); }
    }); });
  }
  private vitals(t: Seen, state: HTMLElement, strip: HTMLElement, gauge: HTMLElement, sums: HTMLElement) {
    const { game } = this, w = game.world, e = ENGINES[t.engine], s = game.scene.trains.drawn.get(t.id)?.s ?? t.motion.s, f = w.fuelOf(t, s);
    fill(state, `${doing(w, t)}${t.flag?.msg}`, () => [span(t.flag ? 'bad' : '', t.flag ? t.flag.msg.replace(/^./, c => c.toUpperCase()) : doing(w, t))]);
    fill(strip, t.cars.map(c => `${c.kind}${c.good}${c.n}`).join(), () => [pic(picture(t.engine), e.name, 'pic engine'), ...t.cars.map(c => { const b = div('car', pic(picture(c.kind), WAGONS[c.kind].name), c.good && c.n > 0 ? pic(picture(c.good), GOODS[c.good].name, 'pic load') : undefined, span('n', `${c.n}/${WAGONS[c.kind].holds}`)); b.title = `${WAGONS[c.kind].name}: ${c.n ? `${c.n} ${GOODS[c.good!].name.toLowerCase()}` : `empty, takes ${holds(c.kind)}`}`; return b; })]);
    if (e.fuel === 'wire') fill(gauge, 'wire', () => [span('', 'Runs on wires')]);
    else { const lots = Math.round(f * 60); fill(gauge, `${lots}`, () => [pic(picture(`${e.fuel}stop`)), bar(f, f < 0.15 ? 'low' : ''), span('n', f <= 0 ? 'Empty' : String(Math.round(f * e.range)))]); }
    fill(sums, `${t.made},${t.spent},${t.recent}`, () => [span('', 'Made ', el('b', {}, money(t.made))), span('', 'Cost ', el('b', {}, money(t.spent))), span(t.recent < 0 ? 'bad' : '', 'Lately ', el('b', {}, `${t.recent >= 0 ? '+' : ''}${money(t.recent)}`))]);
  }
  /** Adding and taking off wagons in the depot. */
  private wagons(root: HTMLElement, t: Seen) {
    const kinds = t.cars.map(c => c.kind);
    fill(root, kinds.join(), () => [
      div('strip edit', ...kinds.map((k, i) => { const b = button('', () => void this.do({ k: 'edit', train: t.id, cars: kinds.filter((_, j) => j !== i) }), 'car', { title: `Take off the ${WAGONS[k].name.toLowerCase()}` }); b.append(pic(picture(k)), span('n', '×')); return b; })),
      div('shelf', ...WAGON_IDS.map(k => { const b = button('', () => (kinds.length < MAX_WAGONS ? void this.do({ k: 'edit', train: t.id, cars: [...kinds, k] }) : this.game.no('That’s as long as trains get')), 'slot-btn', { title: `${WAGONS[k].name}: ${holds(k)}` }); b.append(pic(picture(k)), span('name', WAGONS[k].name), span('cost', String(WAGONS[k].cost))); return b; })),
    ]);
  }

  // ---- Depots
  private depot(s: Stop) {
    const { game } = this, w = game.world, mine = s.owner === w.you, o = this.order, inside = div('rows short');
    if (!mine) return this.frame(s.name, picture('depot'), div('note', `${w.players.get(s.owner)?.name ?? 'Someone'}’s depot`));
    const engines = div('shelf'), strip = div('strip edit'), shelf = div('shelf'), foot = div('row'), about = div('note');
    const like = el('select', { 'aria-label': 'Routine to start with', onchange: () => { o.like = Number(like.value); } });
    const again = () => { this.live?.(); };
    this.live = () => {
      const mineT = [...w.trains.values()].filter(t => w.mine(t)), e = ENGINES[o.engine], cost = (e.cost + o.cars.reduce((a, c) => a + WAGONS[c].cost, 0)) * o.count, stored = mineT.filter(t => t.stored && t.here === s.id);
      if (!mineT.some(t => t.id === o.like)) o.like = 0;
      fill(engines, `${o.engine}${w.me.has.length}`, () => ENGINE_IDS.map(id => { const lock = !game.unlocked(id), b = button('', () => { if (lock) return game.no(game.lockText(id)); o.engine = id; again(); }, `slot-btn${lock ? ' locked' : ''}`, { 'aria-pressed': String(o.engine === id), title: lock ? game.lockText(id) : ENGINES[id].name }); b.append(pic(picture(id)), span('name', ENGINES[id].name), lock ? el('i', { className: `lock ${icon('lock')}` }) : span('cost', String(ENGINES[id].cost))); return b; }));
      fill(strip, `${o.engine}${o.cars}`, () => [pic(picture(o.engine), '', 'pic engine'), ...o.cars.map((k, i) => { const b = button('', () => { o.cars.splice(i, 1); again(); }, 'car', { title: `Take off the ${WAGONS[k].name.toLowerCase()}` }); b.append(pic(picture(k)), span('n', '×')); return b; }), !o.cars.length && span('empty', 'Click wagons to add them')]);
      fill(shelf, 'x', () => WAGON_IDS.map(k => { const b = button('', () => { if (o.cars.length >= MAX_WAGONS) return game.no('That’s as long as trains get'); o.cars.push(k); again(); }, 'slot-btn', { title: `${WAGONS[k].name}: ${holds(k)}` }); b.append(pic(picture(k)), span('name', WAGONS[k].name), span('cost', String(WAGONS[k].cost))); return b; }));
      fill(about, `${o.engine}${o.cars.length > e.pulls}`, () => [`Speed ${e.speed}, pulls ${e.pulls} wagons, ${e.fuel === 'wire' ? 'needs wires' : `goes ${money(e.range)} squares on a tank`}, costs ${e.upkeep} a minute.`, o.cars.length > e.pulls && span('bad', ' That’s more than it can pull, so it’ll be slow.')]);
      fill(like, `${o.like}${mineT.map(t => t.name)}`, () => [el('option', { value: '0' }, 'No routine yet'), ...mineT.filter(t => t.routine.trim()).map(t => el('option', { value: String(t.id), selected: t.id === o.like }, `Same as ${t.name}`))]);
      fill(foot, `${cost > w.money}${cost}${o.count}`, () => [button('−', () => { o.count = Math.max(1, o.count - 1); again(); }, 'btn small light', { title: 'Fewer' }), span('n', `${o.count}`), button('+', () => { o.count = Math.min(10, o.count + 1); again(); }, 'btn small light', { title: 'More' }), button(`Buy for ${money(cost)}`, async () => {
        const from = w.trains.get(o.like), r = await this.do({ k: 'buy', depot: s.id, engine: o.engine, cars: [...o.cars], count: o.count, routine: from?.routine, on: !!from });
        if (r.why) return;
        game.feel.play('buy', 'medium', game.scene.trains.middle(r.id!) ?? undefined, { sound: 'build', mine: true, colours: [LIVERIES[w.livery(w.you)] as `#${string}`, 'navy', 'liner'] });
        setTimeout(() => { if (o.count === 1 && !from && w.trains.has(r.id!)) game.choose({ k: 'train', id: r.id! }); }, 120);
      }, 'btn main', { disabled: cost > w.money, title: cost > w.money ? 'Not enough money' : '' })]);
      fill(inside, stored.map(t => t.id + t.name + t.on).join(), () => stored.map(t => { const b = button('', () => game.choose({ k: 'train', id: t.id }), 'row'); b.append(pic(picture(t.engine)), span('name', t.name), span('state', t.on ? 'Leaving' : 'Parked')); return b; }));
    };
    return this.frame(this.title(s.name, name => w.order({ k: 'rename', what: 'stop', id: s.id, name })), picture('depot'), el('h3', {}, 'Engine'), engines, el('h3', {}, 'Wagons'), strip, shelf, about, div('row', like), foot, inside);
  }

  // ---- Everything else
  private stop(s: Stop) {
    const { game } = this, w = game.world, mine = s.owner === w.you, held = div('held'), names: Record<string, string> = { siding: 'Trains can wait here, out of the way. Send one with go.', waypoint: 'Send trains by way of here with through.', substation: 'Powers wires within 40 squares.', yard: 'Trains unload here, and others load it again later. Goods still count their whole trip.', fuel: `Fills up trains. Bring it ${s.fuel} to keep it stocked.` };
    this.live = () => {
      const n = w.track.stops.get(s.id);
      if (!n) return;
      if (n.kind === 'fuel') fill(held, String(n.held), () => [pic(picture(n.fuel ?? 'coal')), bar((n.held ?? 0) / FUEL_STOP.holds, (n.held ?? 0) < 12 ? 'low' : ''), span('n', `${Math.round(n.held ?? 0)} / ${FUEL_STOP.holds}`)]);
      if (n.kind === 'yard') { const sum = new Map<string, number>(); for (const l of n.lots ?? []) sum.set(l.good, (sum.get(l.good) ?? 0) + l.n); fill(held, JSON.stringify([...sum]), () => (sum.size ? [...[...sum].map(([g, c]) => span('n', pic(picture(g)), `${Math.round(c)}`)), span('', `of ${YARD.holds}`)] : [span('', 'Nothing in it yet')])); }
    };
    const save = (name: string) => w.order({ k: 'rename', what: 'stop', id: s.id, name });
    return this.frame(mine && s.kind !== 'substation' ? this.title(s.name, save) : s.name, picture(s.kind === 'fuel' ? `${s.fuel}stop` : s.kind), !mine && div('note', `${w.players.get(s.owner)?.name ?? 'Someone'} built this`), held, div('note', names[s.kind] ?? ''), mine && div('row', button('Remove', () => { void game.build({ k: 'remove', edges: [], signals: [], stops: [s.id] }); game.choose(); }, 'btn warn small')));
  }
  private town(t?: Town) {
    if (!t) return;
    const w = this.game.world, wants = div('goods'), has = div('goods'), work = div('works');
    this.live = () => {
      const n = w.towns.get(t.id)!, row = (what: 'shelf' | 'wait') => (Object.keys(n[what]) as GoodId[]).map(g => ({ g, ...w.flow(n, what, g) }));
      const a = row('shelf'), b = row('wait');
      fill(wants, a.map(x => x.g + Math.floor(x.n)).join(), () => a.map(x => div('good', pic(picture(x.g)), span('name', GOODS[x.g].name), bar(x.cap ? x.n / x.cap : 1, x.n / x.cap > 0.88 ? 'full' : ''), span('n', x.cap - x.n < 1 ? 'Full' : `room for ${Math.floor(x.cap - x.n)}`))));
      fill(has, b.map(x => x.g + Math.floor(x.n)).join(), () => b.map(x => div('good', pic(picture(x.g)), span('name', GOODS[x.g].name), bar(x.cap ? x.n / x.cap : 0), span('n', `${Math.floor(x.n)} waiting`))));
      fill(work, n.runs.join(), () => n.buildings.filter((x, i) => n.buildings.findIndex(y => y.id === x.id) === i).map(x => { const d = BUILDINGS[x.id], i = n.buildings.indexOf(x), needs = d.inputs.filter(q => q[2] === 'needs').map(q => GOODS[q[0]].name.toLowerCase()), more = d.inputs.filter(q => q[2] === 'boost').map(q => GOODS[q[0]].name.toLowerCase()); return div(`work${n.runs[i] === false ? ' still' : ''}`, pic(picture(x.id)), span('name', d.name), span('', [needs.length && `${n.runs[i] === false ? 'Stopped, needs' : 'Uses'} ${needs.join(' and ')}`, d.outputs.length && `makes ${d.outputs.map(q => GOODS[q[0]].name.toLowerCase()).join(', ')}`, more.length && `faster with ${more.join(', ')}`].filter(Boolean).join('. ').replace(/(^|\. )[a-z]/g, c => c.toUpperCase()))); }));
    };
    return this.frame(t.name, picture(t.buildings.find(b => b.id !== 'houses')?.id ?? 'houses'), el('h3', {}, 'Wants'), wants, el('h3', {}, 'Has'), has, el('h3', {}, 'Buildings'), work);
  }
  private sheet(k: string) {
    const { game } = this, w = game.world, [sx, sy] = k.split(',').map(Number), body = div('goods'), acts = div('row'), gates = [...w.track.stops.values()].filter(s => s.kind === 'gate' && s.of === cell(sx, sy));
    const first = w.sheets.get(k);
    if (!first || first.open) return;
    this.live = () => {
      const s = w.sheets.get(k)!, left = s.price - s.paid;
      fill(body, `${s.paid}${s.price}${JSON.stringify(s.got)}`, () => [div('good', pic(picture('coin')), span('name', 'Money'), bar(s.paid / s.price), span('n', `${money(s.paid)} / ${money(s.price)}`)), ...s.order.map(([g, n]) => div('good', pic(picture(g)), span('name', GOODS[g].name), bar((s.got[g] ?? 0) / n), span('n', `${Math.min(n, Math.floor(s.got[g] ?? 0))} / ${n}`)))]);
      const give = (n: number, text: string) => button(text, async () => { const r = await this.do({ k: 'give', sx, sy, money: n }); if (!r.why) game.feel.play('give', 'small', undefined, { sound: 'stamp', mine: true }); }, 'btn main small', { disabled: w.money < 1 });
      fill(acts, `${left}${Math.min(left, Math.floor(w.money / 20))}`, () => (left <= 0 ? [span('', 'Paid for. It still needs its goods.')] : [left > 100 && w.money >= 100 && give(100, 'Give 100'), give(left, w.money >= left ? `Give ${money(left)}` : `Give all ${money(w.money)}`)]));
    };
    return this.frame('Face down', picture(first.hint), div('note', `Turn this sheet over to find new towns. There’s a ${BUILDINGS[first.hint].name.toLowerCase()} on the other side.`), body, acts, gates.length > 0 && div('note', `Bring the goods to ${gates.map(g => g.name).join(' or ')}, on the edge of the sheet: go('${gates[0].name}')`));
  }
}
export { LOCKS };
