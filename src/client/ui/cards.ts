/** The card on the right, about whatever is chosen: a train, a depot, a building, a town or a sheet. */
import { GROWTH } from '../../sim/data.ts';
import { added, growMinutes, growNeed, houses, isCity, stage } from '../../sim/growth.ts';
import { BUILDINGS, DECOR, ENGINE_IDS, ENGINES, FUEL_STOP, GOODS, LIVERIES, MAX_WAGONS, PAY, WAGON_IDS, WAGONS, YARD, goodsFor, type EngineId, type GoodId, type WagonId } from '../../sim/data.ts';
import { cell } from '../../sim/grid.ts';
import { billText, boost, inUnit, SQUARE_KM, STATION_UPGRADES, type StationUpgrade } from '../../sim/progress.ts';
import { miles } from './book.ts';
import { isFree, type Town } from '../../sim/sim.ts';
import { canRemove, TOWN_OWNED, type Stop } from '../../sim/track.ts';
import type { Game } from '../game.ts';
import type { Seen, World } from '../state/world.ts';
import { bar, button, div, el, fill, icon, money, pic, span } from './dom.ts';
import { dress, wordsFor } from './editor.ts';
import { picture } from './icons.ts';

export interface Chosen { k: 'train' | 'stop' | 'town' | 'sheet'; id: number | string }
export const inTrouble = (t: Seen) => !!t.flag;
/** A number of squares, as a distance. */
const far = (squares: number) => `${Math.round(inUnit(squares * SQUARE_KM, miles())).toLocaleString('en')} ${miles() ? 'mi' : 'km'}`;
/** What a train is up to, in a few words. */
export function doing(w: World, t: Seen): string {
  if (t.flag) return t.flag.jam ? 'Stuck in a ring' : `Line ${t.flag.line} needs a look`;
  const at = t.here ? w.track.stops.get(t.here)?.name : '';
  if (t.stored) return t.on ? 'Leaving the depot' : at ? `In ${at}` : 'In a depot';
  if (!t.on) return w.moving(t) ? 'Stopping' : 'Stopped';
  if (t.full && t.state !== 'moving') return `Waiting for a free ${t.full}`;
  const ahead = t.state === 'signal' && t.behind && w.trains.get(t.behind)?.name;
  if (ahead) { const home = t.path.n.length && t.motion.x < 1 ? w.track.stopAt.get(t.path.n[0])?.find(s => s.kind === 'depot') : undefined; return `${home ? `In ${home.name}, waiting` : 'Waiting'} for ${ahead} to clear the track`; }
  return { moving: 'On its way', signal: 'Waiting at a signal', loading: `Loading at ${at || 'a stop'}`, unloading: `Unloading at ${at || 'a stop'}`, waiting: at ? `Waiting at ${at}` : 'Waiting', refuelling: 'Filling up', thinking: 'Thinking', stopped: 'Stopped', stored: 'In a depot', flagged: 'Needs a look' }[t.state];
}
/** The one line that says how a train is getting on, with a spot of colour for going, waiting or wrong. */
export function status(w: World, t: Seen, at: HTMLElement) {
  const text = t.flag ? t.flag.msg.replace(/^./, c => c.toUpperCase()) : doing(w, t);
  at.dataset.kind = t.flag ? 'bad' : !t.on ? 'off' : t.state === 'signal' || t.state === 'waiting' || t.state === 'thinking' ? 'held' : 'going';
  fill(at, text, () => [text]);
}
/** A part of a panel: what it is on the left, how much on the right, and the thing itself underneath. */
const part = (name: string, kind: string) => { const aside = span('aside'), body = div('body'); return { root: div(`part ${kind}`, div('part-head', el('h3', {}, name), aside), body), aside, body }; };
/** What's in a train, what's in its tank and what it has earned. The same in its panel and above its routine. */
export function details(game: Game) {
  const w = game.world, wagons = part('Wagons', 'wagons'), fuel = part('Fuel', 'tank'), sums = part('Money', 'takings');
  const update = (t: Seen) => {
    const e = ENGINES[t.engine], s = game.scene.trains.drawn.get(t.id)?.s ?? t.motion.s, f = w.fuelOf(t, s);
    const room = t.cars.reduce((a, c) => a + w.holds(t.owner, c.kind, c.big), 0), aboard = t.cars.reduce((a, c) => a + c.n, 0);
    fill(wagons.aside, `${aboard}/${room}`, () => [room ? `${aboard} of ${room} aboard` : 'None yet']);
    fill(wagons.body, t.cars.map(c => `${c.kind}${c.good}${c.n}`).join(), () => [div('strip', pic(picture(t.engine), e.name, 'pic engine'), ...t.cars.map(c => { const b = div('car', pic(picture(c.kind), WAGONS[c.kind].name), c.good && c.n > 0 ? pic(picture(c.good), GOODS[c.good].name, 'pic load') : undefined, span('n', `${c.n}/${w.holds(t.owner, c.kind, c.big)}`)); b.title = `${WAGONS[c.kind].name}: ${c.n ? `${c.n} ${GOODS[c.good!].name.toLowerCase()}` : `empty, takes ${carries(c.kind)}`}`; return b; }))]);
    if (e.fuel === 'wire') { fill(fuel.aside, 'wire', () => ['Runs on wires']); fill(fuel.body, 'wire', () => []); }
    else {
      const lots = Math.round(f * 60), stop = e.fuel;
      fill(fuel.aside, `${lots}${miles()}`, () => [f <= 0 ? 'Empty' : `${far(f * e.range)} left`]);
      fill(fuel.body, `${lots}`, () => [div('fuel', pic(picture(`${stop}stop`)), bar(f, f < 0.15 ? 'low' : ''))]);
      fuel.root.classList.toggle('low', f < 0.15);
    }
    fill(sums.body, `${t.made},${t.spent},${t.recent}`, () => [['Lately', `${t.recent >= 0 ? '+' : ''}${money(t.recent)}`, t.recent < 0 ? 'bad' : ''], ['Made', money(t.made), ''], ['Cost', money(t.spent), '']].map(([name, n, c]) => div(`sum ${c}`, span('', name), el('b', {}, n))));
  };
  return { wagons: wagons.root, fuel: fuel.root, money: sums.root, update };
}
const carries = (w: WagonId) => goodsFor(w).map(g => GOODS[g].name.toLowerCase()).join(', ');

export class Cards {
  readonly root = div('side');
  private game: Game;
  private live?: () => void;
  private order = { engine: 'steam1' as EngineId, cars: ['coach', 'coach'] as WagonId[], big: false };
  constructor(game: Game) { this.game = game; this.root.hidden = true; }

  show(c?: Chosen) {
    this.live = undefined;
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
    const state = div('status'), info = details(game), acts = div('acts'), home = div('home');
    const owner = w.players.get(t.owner);
    const head = (name: string | HTMLElement) => div('ident', typeof name === 'string' ? el('h2', {}, name) : name, state);
    if (!mine) {
      this.live = () => { const n = w.trains.get(id); if (n) { status(w, n, state); info.update(n); } };
      return this.frame(head(t.name), picture(t.engine), div('note', `${owner?.name ?? 'Someone'}’s train`), info.wagons, info.fuel, info.money);
    }
    const plan = el('button', { type: 'button', className: 'plan', title: 'Open its routine', onclick: () => game.desk.open(id) });
    const change = () => { home.hidden = !home.hidden; this.live?.(); };
    home.hidden = true;
    info.wagons.append(home);
    this.live = () => {
      const n = w.trains.get(id);
      if (!n) return;
      status(w, n, state);
      info.update(n);
      const draft = game.desk.draft(id), text = draft ?? n.routine, here = n.on && draft === undefined ? n.line : 0, first = !text.trim();
      plan.classList.toggle('glow', first);
      fill(plan, `${text}|${here}|${n.flag?.line}`, () => [
        div('plan-head', pic(picture('routine'), '', 'pic big'), div('words', span('title', first ? 'Give it a routine' : 'Routine'), span('note', first ? 'Click here to tell this train what to do' : draft !== undefined ? 'Part of it isn’t finished yet' : 'Click to open and change it'))),
        !first && div('plan-lines', ...text.split('\n').map((s, i) => { const q = wordsFor(s); if (!q) return; const e = div(`line ${q.family}${here === i + 1 ? ' here' : ''}${n.flag?.line === i + 1 ? ' wrong' : ''}`, q.text); e.style.marginLeft = `${q.indent * 3}px`; e.dataset.line = String(i); return e; }).filter(e => !!e)),
      ]);
      dress(plan, draft === undefined && w.watched?.train === id ? w.watched : undefined);
      const following = !!game.scene.view.follow, open = !home.hidden;
      fill(acts, `${n.on}${n.stored}${following}${!!n.flag}${open}`, () => [
        n.on && !n.flag ? button('Stop', () => void this.do({ k: 'run', trains: [id], on: false }), `btn wide ${icon('pause')}`) : button('Go', () => { if (!n.routine.trim() || game.desk.draft(id) !== undefined) return game.desk.open(id); void this.do({ k: 'run', trains: [id], on: true, restart: !!n.flag }); }, `btn main wide ${icon('play')}`),
        (!n.stored || following) && button(following ? 'Let go' : 'Follow', () => { game.follow(id); this.live?.(); }, `btn light ${icon('camera')}`),
        n.stored ? button(open ? 'Done' : 'Change wagons', change, 'btn light') : button('Lift out', () => void this.do({ k: 'lift', train: id }), 'btn light', { title: `Puts it back in the nearest depot, for ${PAY.rescue}` }),
        n.stored && this.sell(id, (ENGINES[n.engine].cost + n.cars.reduce((a, c) => a + WAGONS[c.kind].cost * (c.big ? 2 : 1), 0)) * PAY.refund),
      ]);
      if (!n.stored) home.hidden = true; else if (!home.hidden) this.wagons(home, n);
      info.wagons.classList.toggle('editing', !home.hidden);
    };
    return this.frame(head(this.title(t.name, name => w.order({ k: 'rename', what: 'train', id, name }))), picture(t.engine), acts, info.wagons, info.fuel, info.money, plan);
  }
  /** Adding and taking off wagons in the depot. */
  /** Selling shows what comes back on the button itself. */
  private sell(id: number, back: number) {
    const b = button('Sell', async () => { await this.do({ k: 'sell', train: id }); }, 'btn light');
    b.append(span('gain', `+${money(back)}`, pic(picture('coin'))));
    return b;
  }
  private wagons(root: HTMLElement, t: Seen) {
    const kinds = t.cars.map(c => c.kind);
    const w = this.game.world, big = t.cars.some(c => c.big), can = w.has('bigwagons') && ENGINES[t.engine].fuel !== 'coal';
    fill(root, `${kinds}${big}${can}`, () => [
      div('strip edit', pic(picture(t.engine), '', 'pic engine'), ...kinds.map((k, i) => { const b = button('', () => void this.do({ k: 'edit', train: t.id, cars: kinds.filter((_, j) => j !== i) }), 'car', { title: `Take off the ${WAGONS[k].name.toLowerCase()}` }); b.append(pic(picture(k)), span('n', '×')); return b; })),
      div('shelf', ...WAGON_IDS.map(k => { const b = button('', () => (kinds.length < MAX_WAGONS ? void this.do({ k: 'edit', train: t.id, cars: [...kinds, k] }) : this.game.no('That’s as long as trains get')), 'slot-btn', { title: `${WAGONS[k].name}: ${carries(k)}` }); b.append(pic(picture(k)), span('name', WAGONS[k].name), span('cost', String(WAGONS[k].cost * (big ? 2 : 1)))); return b; })),
      can && !!kinds.length && div('row', button('Larger wagons', () => void this.do({ k: 'edit', train: t.id, cars: kinds, big: !big }), 'btn light small', { 'aria-pressed': String(big), title: 'They hold much more, and cost twice as much' })),
    ]);
  }

  // ---- Depots
  private depot(s: Stop) {
    const { game } = this, w = game.world, mine = s.owner === w.you, o = this.order, inside = div('rows short');
    if (!mine) return this.frame(s.name, picture('depot'), div('note', `${w.players.get(s.owner)?.name ?? 'Someone'}’s depot`));
    const engines = div('shelf'), strip = div('strip edit'), shelf = div('shelf'), foot = div('row'), about = div('note');
    const again = () => { this.live?.(); };
    this.live = () => {
      const mineT = [...w.trains.values()].filter(t => w.mine(t)), e = ENGINES[o.engine], can = w.has('bigwagons') && e.fuel !== 'coal', big = can && o.big, cost = (e.cost + o.cars.reduce((a, c) => a + WAGONS[c].cost * (big ? 2 : 1), 0)), stored = mineT.filter(t => t.stored && t.here === s.id), free = isFree({ ...w.me, money: w.money }, o.engine, o.cars.length, 1, cost);
      fill(engines, `${o.engine}${w.me.has.length}`, () => ENGINE_IDS.filter(id => game.unlocked(id)).map(id => { const lock = !game.unlocked(id), b = button('', () => { if (lock) return game.no(game.lockText(id)); o.engine = id; again(); }, `slot-btn${lock ? ' locked' : ''}`, { 'aria-pressed': String(o.engine === id), title: lock ? game.lockText(id) : ENGINES[id].name }); b.append(pic(picture(id)), span('name', ENGINES[id].name), lock ? el('i', { className: `lock ${icon('lock')}` }) : span('cost', String(ENGINES[id].cost))); return b; }));
      fill(strip, `${o.engine}${o.cars}`, () => [pic(picture(o.engine), '', 'pic engine'), ...o.cars.map((k, i) => { const b = button('', () => { o.cars.splice(i, 1); again(); }, 'car', { title: `Take off the ${WAGONS[k].name.toLowerCase()}` }); b.append(pic(picture(k)), span('n', '×')); return b; }), !o.cars.length && span('empty', 'Click wagons to add them')]);
      fill(shelf, `${big}${can}`, () => [...WAGON_IDS.map(k => { const b = button('', () => { if (o.cars.length >= MAX_WAGONS) return game.no('That’s as long as trains get'); o.cars.push(k); again(); }, 'slot-btn', { title: `${WAGONS[k].name}: ${carries(k)}` }); b.append(pic(picture(k)), span('name', WAGONS[k].name), span('cost', String(WAGONS[k].cost * (big ? 2 : 1)))); return b; }),
        ...(can ? [button('Larger wagons', () => { o.big = !o.big; again(); }, 'btn light small', { 'aria-pressed': String(big), title: 'They hold much more, and cost twice as much' })] : [])]);
      fill(about, `${o.engine}${o.cars.length > e.pulls}${w.me.has.length}${miles()}`, () => [`Speed ${Math.round(e.speed * boost(w.me.has, 'speed') * 10) / 10}, pulls ${e.pulls} wagons, ${e.fuel === 'wire' ? 'needs wires' : `goes ${far(e.range)} on a tank`}, costs ${e.upkeep} a minute.`, o.cars.length > e.pulls && span('bad', ' That’s more than it can pull, so it’ll be slow.')]);
      fill(foot, `${cost > w.money}${cost}${free}`, () => [button(free ? 'Take it, it’s free' : `Buy for ${money(cost)}`, async () => {
        const r = await this.do({ k: 'buy', depot: s.id, engine: o.engine, cars: [...o.cars], ...(big ? { big } : {}) });
        if (r.why) return;
        game.feel.play('buy', 'medium', game.scene.trains.middle(r.id!) ?? undefined, { sound: 'build', mine: true, colours: [LIVERIES[w.livery(w.you)] as `#${string}`, 'navy', 'liner'] });
        setTimeout(() => { if (w.trains.has(r.id!)) game.choose({ k: 'train', id: r.id! }); }, 120);
      }, 'btn main', { disabled: cost > w.money && !free, title: cost > w.money && !free ? 'Not enough money' : '' }), free && div('note', 'You’ve spent your money on everything else, so your first train is on us.')]);
      fill(inside, stored.map(t => t.id + t.name + t.on + !!t.flag).join(), () => stored.map(t => { const b = button('', () => game.choose({ k: 'train', id: t.id }), 'row'); b.append(pic(picture(t.engine)), span('name', t.name), span('state', t.flag ? 'Needs a look' : t.on ? 'Leaving' : 'Parked')); return b; }));
    };
    return this.frame(this.title(s.name, name => w.order({ k: 'rename', what: 'stop', id: s.id, name })), picture('depot'), el('h3', {}, 'Engine'), engines, el('h3', {}, 'Wagons'), strip, shelf, about, foot, inside);
  }

  // ---- Everything else
  private stop(s: Stop) {
    const { game } = this, w = game.world, mine = s.owner === w.you, held = div('held'), names: Record<string, string> = { siding: 'Trains can wait here, out of the way. Send one with go.', waypoint: 'Send trains by way of here with through.', substation: 'Powers wires within 40 squares.', yard: 'Trains unload here, and others load it again later. Goods still count their whole trip. Trains can refuel from coal or diesel left here. People won’t wait here.', fuel: `Fills up trains. Bring it ${s.fuel} to keep it stocked.` };
    this.live = () => {
      const n = w.track.stops.get(s.id);
      if (!n) return;
      if (n.kind === 'fuel') fill(held, String(n.held), () => [pic(picture(n.fuel ?? 'coal')), bar((n.held ?? 0) / FUEL_STOP.holds, (n.held ?? 0) < 12 ? 'low' : ''), span('n', `${Math.round(n.held ?? 0)} / ${FUEL_STOP.holds}`)]);
      if (n.kind === 'yard') { const sum = new Map<string, number>(); for (const l of n.lots ?? []) sum.set(l.good, (sum.get(l.good) ?? 0) + l.n); fill(held, JSON.stringify([...sum]), () => (sum.size ? [...[...sum].map(([g, c]) => span('n', pic(picture(g)), `${Math.round(c)}`)), span('', `of ${YARD.holds}`)] : [span('', 'Nothing in it yet')])); }
    };
    const save = (name: string) => w.order({ k: 'rename', what: 'stop', id: s.id, name });
    return this.frame(mine && s.kind !== 'substation' && s.kind !== 'decor' ? this.title(s.name, save) : s.look ? DECOR[s.look].name : s.name, picture(s.kind === 'fuel' ? `${s.fuel}stop` : s.look ?? s.kind), !mine && div('note', s.owner === TOWN_OWNED ? 'The town put this up to say thank you' : `${w.players.get(s.owner)?.name ?? 'Someone'} built this`), held, div('note', names[s.kind] ?? ''), canRemove(s, w.you) && div('row', button('Remove', () => { void game.build({ k: 'remove', edges: [], signals: [], stops: [s.id] }); game.choose(); }, 'btn warn small')));
  }
  private town(t?: Town) {
    if (!t) return;
    const w = this.game.world, wants = div('goods'), has = div('goods'), work = div('works'), house = div('goods'), asks = div('goods'), asked = el('h3', {}, 'Special orders'), growth = el('h3'), shut = div('note', 'Closed. Bring it everything below to open it.'), wanting = el('h3', {}, 'Wants'), having = el('h3', {}, 'Has'), fitted = el('h3', {}, 'Upgrades'), station = div('goods');
    this.live = () => {
      const n = w.towns.get(t.id)!, row = (what: 'shelf' | 'wait') => (Object.keys(n[what]) as GoodId[]).map(g => ({ g, ...w.flow(n, what, g) }));
      const a = row('shelf').filter(x => x.cap > 0), b = row('wait');
      fill(wants, a.map(x => x.g + Math.floor(x.n)).join(), () => a.map(x => div('good', pic(picture(x.g)), span('name', GOODS[x.g].name), bar(x.cap ? x.n / x.cap : 1, x.n / x.cap > 0.88 ? 'full' : ''), span('n', n.closed ? `${Math.min(x.cap, Math.floor(x.n))} of ${x.cap}` : x.cap - x.n < 1 ? 'Full' : `room for ${Math.floor(x.cap - x.n)}`))));
      shut.hidden = !n.closed;
      wanting.hidden = !a.length;
      having.hidden = !b.length;
      growth.hidden = house.hidden = !!n.site || isCity(n);
      fill(has, b.map(x => x.g + Math.floor(x.n)).join(), () => b.map(x => div('good', pic(picture(x.g)), span('name', GOODS[x.g].name), bar(x.cap ? x.n / x.cap : 0), span('n', `${Math.floor(x.n)} waiting`))));
      const done = n.upgrades ?? [], doing = n.building, spare = (Object.keys(STATION_UPGRADES) as StationUpgrade[]).filter(u => { const d = STATION_UPGRADES[u]; return w.has(u) && !done.includes(u) && doing?.what !== u && (d.at === 'site') === !!n.site && (!d.after || done.includes(d.after)); });
      fitted.hidden = station.hidden = !!n.closed || !(done.length || doing || spare.length);
      fill(station, `${done}.${doing?.what}${doing && JSON.stringify(doing.got)}.${spare}`, () => [
        ...done.map(u => div('note', el('b', {}, STATION_UPGRADES[u].name), ` ${STATION_UPGRADES[u].does}`)),
        ...(doing ? [div('note', el('b', {}, `${STATION_UPGRADES[doing.what].name}: `), 'bring these here.'),
          ...(Object.entries(STATION_UPGRADES[doing.what].bill) as [GoodId, number][]).map(([g, need]) => div('good', pic(picture(g)), span('name', GOODS[g].name), bar((doing.got[g] ?? 0) / need), span('n', `${Math.floor(doing.got[g] ?? 0)} of ${need}`))),
          button('Give up on it', () => void this.do({ k: 'upgrade', town: n.id, what: '' }), 'btn light small', { title: 'What has been brought is lost' })]
          : spare.map(u => button(`Build a ${STATION_UPGRADES[u].name.toLowerCase()}`, () => void this.do({ k: 'upgrade', town: n.id, what: u }), 'btn small', { title: `${STATION_UPGRADES[u].does} Needs ${billText(u)}.` }))),
      ]);
      const up = (n.orders ?? []).filter(o => o.till > w.now);
      asked.hidden = !up.length;
      fill(asks, up.map(o => `${o.good}${o.got}${Math.ceil((o.till - w.now) / 60)}`).join(), () => up.flatMap(o => [div('good', pic(picture(o.good)), span('name', GOODS[o.good].name), bar(o.got / o.n), span('n', `${Math.floor(o.got)} of ${o.n}`)), div('note', `Bonus of ${money(o.bonus)}. ${Math.ceil((o.till - w.now) / 60)} minutes left.`)]));
      const count = houses(n), most = count >= GROWTH.most, good = n.fed ?? 0, of = growMinutes(count), got = Math.floor(n.got ?? 0), need = growNeed(count), at = stage(n), built = n.built ?? 0;
      growth.textContent = ['Hamlet', 'Village', 'Town'][at - 1];
      const next = at === 1 ? GROWTH.village : at === 2 ? GROWTH.town : undefined, name = at === 1 ? 'village' : 'town';
      fill(house, `${count}.${good}.${got}.${at}.${built}`, () => [
        ...(most ? [div('note', 'This town is as big as it gets.')] : [
          div('good', pic(picture('houses')), span('name', 'This minute'), bar(got / need, got >= need ? 'full' : ''), span('n', `${Math.min(got, need)} of ${need} goods`)),
          div('good', pic(picture('houses')), span('name', 'Good minutes'), bar(good / of), span('n', good >= of ? 'No room to build' : `${good} of ${of}`)),
        ]),
        ...(next ? [
          div('good', pic(picture('houses')), span('name', 'Buildings'), bar(count / next.added), span('n', `${Math.min(count, next.added)} of ${next.added}`)),
          div('good', pic(picture('stone')), span('name', 'To build with'), bar(built / next.built), span('n', `${Math.min(Math.floor(built), next.built)} of ${next.built}`)),
          div('note', `To become a ${name}, bring planks or stone and keep it growing.`),
        ] : []),
      ]);
      fill(work, n.runs.join() + n.buildings.length, () => n.buildings.filter((x, i) => n.buildings.findIndex(y => y.id === x.id) === i).map(x => { const d = BUILDINGS[x.id], i = n.buildings.indexOf(x), needs = d.inputs.filter(q => q[2] === 'needs').map(q => GOODS[q[0]].name.toLowerCase()), more = d.inputs.filter(q => q[2] === 'boost').map(q => GOODS[q[0]].name.toLowerCase()); return div(`work${n.runs[i] === false ? ' still' : ''}`, pic(picture(x.id)), span('name', d.name), span('', [needs.length && `${n.runs[i] === false ? 'Stopped, needs' : 'Uses'} ${needs.join(' and ')}`, d.outputs.length && `makes ${d.outputs.map(q => GOODS[q[0]].name.toLowerCase()).join(', ')}`, more.length && `faster with ${more.join(', ')}`].filter(Boolean).join('. ').replace(/(^|\. )[a-z]/g, c => c.toUpperCase()))); }));
    };
    return this.frame(t.name, picture(t.buildings.find(b => b.id !== 'houses' && !added(b.id))?.id ?? 'houses'), shut, wanting, wants, asked, asks, having, has, fitted, station, growth, house, el('h3', {}, 'Buildings'), work);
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
