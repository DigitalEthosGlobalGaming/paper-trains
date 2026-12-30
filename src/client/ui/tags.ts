/** Small paper tags standing over the table: town names and what they want, prices, flags, pay, and other players. */
import { GOODS, LIVERIES, SHEET, type GoodId } from '../../sim/data.ts';
import { nx, ny, nz } from '../../sim/grid.ts';
import type { Game } from '../game.ts';
import { setting } from '../settings.ts';
import { div, el, fill, money, pic, span } from './dom.ts';
import { picture } from './icons.ts';

interface Tag { e: HTMLElement; x: number; y: number; z: number; seen: number }
export class Tags {
  readonly root = div('board-tags');
  private tags = new Map<string, Tag>();
  private pays = new Map<number, { e: HTMLElement; sum: number; at: number; x: number; y: number; z: number; mine: boolean }>();
  private cursors = new Map<number, { e: HTMLElement; x: number; z: number; tx: number; tz: number; at: number }>();
  private hint = div('hint');
  private turn = 0;
  private stock = false;
  private game: Game;
  constructor(game: Game) { this.game = game; this.root.append(this.hint); }

  private tag(k: string, cls: string, x: number, y: number, z: number): Tag {
    let t = this.tags.get(k);
    if (!t) { this.tags.set(k, (t = { e: div(`tag ${cls}`), x, y, z, seen: 0 })); this.root.append(t.e); }
    t.x = x; t.y = y; t.z = z; t.seen = this.turn;
    return t;
  }
  private put(e: HTMLElement, x: number, y: number, z: number) {
    const [px, py, ok] = this.game.scene.view.project(x, y, z), on = ok && px > -160 && py > -40 && px < innerWidth + 160 && py < innerHeight + 160;
    if (on) e.style.transform = `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0)`;
    e.style.visibility = on ? 'visible' : 'hidden';
    return on ? ([px, py] as const) : undefined;
  }
  /** A tick over a town for a while, when its special order is done. */
  done(id: number) { this.finished.set(id, performance.now() + 6000); }
  private finished = new Map<number, number>();
  /** Money earned by a train, counted up on one tag until it's done unloading. */
  pay(train: number, sum: number, mine: boolean) {
    if (!mine && !setting<boolean>('coins')) return;
    const m = this.game.scene.trains.middle(train);
    if (!m) return;
    let p = this.pays.get(train);
    if (!p) { if (this.pays.size > 40) return; this.pays.set(train, (p = { e: div('pay'), sum: 0, at: 0, x: m.x, y: m.y + 1.6, z: m.z, mine })); this.root.append(p.e); }
    p.sum += sum; p.at = performance.now(); p.x = m.x; p.z = m.z;
    p.e.textContent = `+${money(p.sum)}`;
    p.e.animate([{ scale: '1.28' }, { scale: '1' }], { duration: 160, easing: 'ease-out' });
  }
  /** Forgets money still floating, after time away. */
  settle() { for (const p of this.pays.values()) p.e.remove(); this.pays.clear(); }
  cursor(who: number, x: number, z: number) {
    let c = this.cursors.get(who);
    if (!c) { const p = this.game.world.players.get(who); const e = div('cursor', span('dot'), span('who', p?.name ?? 'Player')); e.style.setProperty('--livery', LIVERIES[p?.livery ?? 0]); this.cursors.set(who, (c = { e, x, z, tx: x, tz: z, at: 0 })); this.root.append(e); }
    c.tx = x; c.tz = z; c.at = performance.now();
  }
  ping(who: number, x: number, z: number) {
    const p = this.game.world.players.get(who), k = `ping${who}`;
    this.tags.get(k)?.e.remove(); this.tags.delete(k);
    const t = this.tag(k, 'ping', x, 0.2, z);
    t.e.append(span('ring'), span('who', p?.name ?? 'Player'));
    t.e.style.setProperty('--livery', LIVERIES[p?.livery ?? 0]);
    t.seen = 1e9;
    setTimeout(() => { if (this.tags.get(k) === t) this.tags.delete(k); t.e.remove(); }, 4000);
  }

  update(dt: number) {
    const { world: w, scene: s, tools } = this.game, v = s.view, now = performance.now(), stock = this.game.ctrl, turned = stock !== this.stock, slow = this.turn++ % 10 === 0, show = setting<string>('tags');
    this.root.dataset.zoom = v.cfar < 95 ? 'near' : v.cfar < 210 ? 'middle' : 'far';
    this.root.style.setProperty('--tag', String(Math.max(0.62, Math.min(1, 1.15 - v.cfar / 420)) * (setting('uiScale') / 100)));
    this.stock = stock;
    const reach = v.cfar * 1.3 + 30, taken = new Set<string>();
    for (const t of w.towns.values()) {
      if (Math.abs(t.x - v.cx) > reach || Math.abs(t.y - v.cz) > reach || s.flipping(t.sx, t.sy)) continue;
      const k = `t${t.id}`, fresh = !this.tags.has(k), tag = this.tag(k, 'town', t.x, 3.1, t.y - (t.along ? 0 : 0.5));
      const at = this.put(tag.e, tag.x, tag.y, tag.z);
      const aim = this.game.picking ? tools.over.place === t.name : tools.over.town === t.id;
      tag.e.classList.toggle('aim', aim);
      if (!at) continue;
      if (v.cfar > 210 && !aim) { const c = `${Math.round(at[0] / 90)},${Math.round(at[1] / 34)}`; if (taken.has(c)) { tag.e.style.visibility = 'hidden'; continue; } taken.add(c); }
      if (slow || fresh || turned) {
        const wants = (Object.keys(t.shelf) as GoodId[]).map(g => { const f = w.flow(t, 'shelf', g); return { g, part: f.cap ? f.n / f.cap : 1 }; }), has = (Object.keys(t.wait) as GoodId[]).map(g => ({ g, n: Math.floor(w.flow(t, 'wait', g).n) }));
        const all = show === 'always' || (show === 'near' && v.cfar < 95), few = show !== 'never' && v.cfar < 330;
        const l = t.closed ? [] : all ? wants : few ? wants.filter(x => x.part < 0.12).slice(0, v.cfar > 210 ? 2 : 4) : [];
        // A closed industry says what will open it.
        const shut = t.closed ? (Object.keys(t.shelf) as GoodId[]).map(g => ({ g, n: Math.floor(w.flow(t, 'shelf', g).n), of: t.shelf[g]!.cap })) : [];
        const asked = show === 'never' ? [] : (t.orders ?? []).filter(o => o.till > w.now);
        const thanks = (this.finished.get(t.id) ?? 0) > now;
        fill(tag.e, `${shut.map(x => x.g + x.n)}${thanks}${asked.map(o => o.good + o.got).join()}${t.name}${all}${l.map(x => x.g + Math.round(x.part * 12))}${stock ? has.map(x => x.g + x.n) : ''}`, () => [
          span('name', t.name),
          shut.length > 0 && div('pinned shut', span('n', 'Closed'), ...shut.map(x => span('n', pic(picture(x.g), GOODS[x.g].name), `${Math.min(x.n, x.of)}/${x.of}`))),
          thanks && div('pinned done', '✓ Order complete'),
          !thanks && asked.length > 0 && div('pinned', ...asked.map(o => span('n', pic(picture(o.good), `Special order: ${GOODS[o.good].name}`), `${Math.floor(o.got)}/${o.n}`))),
          l.length > 0 && div('orders', ...l.map(x => { const b = el('i'); b.style.height = `${Math.round(Math.min(1, x.part) * 100)}%`; return div(`order${x.part < 0.12 ? ' droop' : x.part > 0.85 ? ' full' : ''}`, b, pic(picture(x.g), GOODS[x.g].name)); })),
          stock && has.length > 0 && div('has', ...has.map(x => span('n', pic(picture(x.g), GOODS[x.g].name), String(x.n)))),
        ]);
      }
    }
    // Gates always wear their names. Everything else does while a place is being chosen, or under the pointer.
    // Holding Ctrl also shows what your fuel stops have left.
    const picking = this.game.picking;
    for (const q of w.track.stops.values()) {
      if (q.kind === 'platform') continue;
      const hover = !picking && (tools.over.stop === q.id || (q.kind === 'gate' && tools.over.place === q.name)), named = q.kind === 'gate' || hover || (picking && q.owner === w.you && !!q.name), stock = this.game.ctrl && q.kind === 'fuel' && q.owner === w.you && v.cfar < 210;
      if (!named && !stock) continue;
      const half = q.kind === 'gate' ? q.length / 2 : 0, x = nx(q.node) + (q.dir ? 0 : half), z = ny(q.node) + (q.dir ? half : 0);
      if ((v.cfar > 210 && !picking && !hover) || Math.abs(x - v.cx) > reach || Math.abs(z - v.cz) > reach || s.flipping(Math.floor(x / SHEET.size), Math.floor(z / SHEET.size))) continue;
      const t = this.tag(`n${q.id}`, 'town spot', x, nz(q.node) * 0.5 + 2, z);
      this.put(t.e, t.x, t.y, t.z);
      const left = stock ? Math.floor(q.held ?? 0) : -1;
      fill(t.e, `${named}${q.name}${left}`, () => [named && span('name', q.name || 'Substation'), stock && div('has', span(`n${left < 12 ? ' low' : ''}`, pic(picture(q.fuel ?? 'coal'), GOODS[q.fuel ?? 'coal'].name), String(left)))]);
      t.e.classList.toggle('aim', hover || (picking && tools.over.place === q.name));
    }
    for (const q of w.sheets.values()) {
      if (q.open || s.flipping(q.sx, q.sy)) continue;
      const x = (q.sx + 0.5) * SHEET.size, z = (q.sy + 0.5) * SHEET.size;
      if (Math.abs(x - v.cx) > reach + 20 || Math.abs(z - v.cz) > reach + 20) continue;
      const k = `s${q.sx},${q.sy}`, fresh = !this.tags.has(k), t = this.tag(k, 'price', x, 0.5, z - 6);
      if (!this.put(t.e, x, 0.5, z - 6)) continue;
      if (slow || fresh) fill(t.e, `${q.paid}/${q.price}${q.order.map(([g, n]) => g + (q.got[g] ?? 0) + n)}`, () => [span('n', pic(picture('coin')), q.paid ? `${money(q.paid)} / ${money(q.price)}` : money(q.price)), ...q.order.map(([g, n]) => span('n', pic(picture(g), GOODS[g].name), `${Math.min(n, q.got[g] ?? 0)} / ${n}`))]);
    }
    for (const t of w.trains.values()) {
      const stuck = s.trains.stuck.has(t.id);
      if ((!t.flag && !stuck) || !w.mine(t)) continue;
      const m = s.trains.drawn.get(t.id);
      if (!m || m.hidden) continue;
      const g = this.tag(`f${t.id}`, 'flagged', m.x, m.y + 2, m.z);
      this.put(g.e, g.x, g.y, g.z);
      const says = !t.flag || t.flag.jam ? 'Stuck' : t.flag.line ? `Line ${t.flag.line}` : '!';
      fill(g.e, says, () => [says]);
    }
    for (const [k, t] of this.tags) { if (t.seen === 1e9) this.put(t.e, t.x, t.y, t.z); else if (t.seen !== this.turn && t.seen !== this.turn - 1) { t.e.remove(); this.tags.delete(k); } }
    for (const [id, p] of this.pays) {
      const age = (now - p.at) / 1000, t = Math.max(0, age - 0.9);
      if (t > 0.9) { p.e.remove(); this.pays.delete(id); continue; }
      this.put(p.e, p.x, p.y + t * 1.6 * (v.cfar / 40), p.z);
      p.e.style.opacity = String(Math.min(1, (0.9 - t) * 3));
    }
    for (const [who, c] of this.cursors) {
      const k = Math.min(1, dt * 12);
      c.x += (c.tx - c.x) * k; c.z += (c.tz - c.z) * k;
      this.put(c.e, c.x, 0.1, c.z);
      if (!w.players.get(who)?.online || now - c.at > 30000) { c.e.remove(); this.cursors.delete(who); }
    }
    const h = tools.hint;
    this.hint.hidden = !h || (!h.text && !h.cost && h.gain === undefined);
    if (h && !this.hint.hidden) {
      this.hint.classList.toggle('bad', !!h.bad);
      this.hint.classList.toggle('gain', h.gain !== undefined);
      fill(this.hint, `${h.cost}${h.gain}${h.text}`, () => [h.cost !== undefined && span('n', pic(picture('coin')), money(h.cost)), h.gain !== undefined && span('n', `+${money(h.gain)}`, pic(picture('coin'))), h.text]);
      this.put(this.hint, h.at.x, h.at.y, h.at.z);
    }
  }
}
