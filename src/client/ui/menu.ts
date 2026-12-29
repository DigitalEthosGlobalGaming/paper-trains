/** The first thing anyone sees: worlds to carry on with, a new one, or a friend's. */
import { LIVERIES, LIVERY_NAMES } from '../../sim/data.ts';
import { forget, keep, newId, pickFile, remember, worlds, type Kept } from '../saves.ts';
import { button, div, el, icon, pic, span } from './dom.ts';
import { newsPage, settingsPage, versionTag } from './hud.ts';
import { picture } from './icons.ts';
import { phrase } from './phrases.ts';

interface Ways { alone(k: Partial<Kept> & { name: string; seed?: number; cheats?: boolean }): Promise<void>; away(address: string, password?: string): Promise<void> }
export const player = () => ({ name: remember('name') || 'Player', livery: Math.max(0, Math.min(LIVERIES.length - 1, Number(remember('livery')) || 0)) });
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
const NAMES = ['Teapot Junction', 'Paperclip Lines', 'Gluepot Railway', 'The Kitchen Table', 'Cardboard Central', 'Scissors and String', 'Corrugated Coast', 'Foldaway Valley', 'Ruler Street', 'Inkwell and District'];

export class Menu {
  readonly root = div('menu');
  private card = div('menu-card');
  private note = div('menu-note');
  private tagline = div('tagline');
  private fps = div('menu-fps');
  private ways: Ways;
  private server?: { world: string; host: string };
  constructor(ways: Ways) { this.ways = ways; this.root.append(div('title-side', el('h1', {}, span('one', 'Paper'), span('two', 'Trains')), this.tagline), this.card, this.note, this.fps, versionTag(() => this.put(el('h2', {}, 'What’s new'), newsPage(), this.back()))); }
  hide() { this.root.hidden = true; }
  /** The frame rate behind the menu, when it's being shown. */
  rate(fps?: number) { const text = fps ? `${fps} fps` : ''; if (this.fps.textContent !== text) this.fps.textContent = text; this.fps.hidden = !text; }
  async show() { this.tagline.textContent = phrase(); this.root.hidden = false; this.rate(); this.say(); await this.home(); }
  /** The pictures on the buttons are ready. */
  pictured() { for (const i of this.card.querySelectorAll('img')) if (!i.getAttribute('src')) { const n = i.dataset.name; if (n) i.src = picture(n); } }
  say(text = '') { this.note.textContent = text; this.note.hidden = !text; }
  here(world: string, host: string) { this.server = { world, host }; if (!this.root.hidden) void this.home(); }
  async try(f: () => Promise<void>) {
    this.say('Setting the table…'); this.root.classList.add('busy');
    try { await f(); this.say(); } catch (e) { this.say((e as Error).message); this.root.hidden = false; const ui = document.querySelector('#ui')!; if (!this.root.isConnected) ui.replaceChildren(this.root); } finally { this.root.classList.remove('busy'); }
  }
  private put(...kids: (Node | false | undefined)[]) { this.card.replaceChildren(div('paper-card', ...kids)); }
  private back() { return button('Back', () => { this.say(); void this.home(); }, 'btn'); }
  private async home() {
    const l = await worlds(), last = l[0], s = this.server;
    const big = (title: string, small: string, image: string, act: () => void, main = false) => { const b = button('', act, `btn way${main ? ' main' : ''}`); const p = pic(picture(image)); p.dataset.name = image; b.append(p, span('words', span('name', title), small && span('small', small))); return b; };
    this.put(
      s && big(`Join ${s.world}`, 'The world on this server', 'electric', () => void this.enter(s.host), true),
      last && big(`Carry on with ${last.name}`, ago(last.at), 'steam1', () => void this.try(() => this.ways.alone(last)), !s),
      big('New world', 'On your own, on this computer', 'track', () => this.fresh(), !last && !s),
      l.length > 0 && big('Worlds', `${l.length} kept here`, 'depot', () => void this.list()),
      big('Join a friend', 'Play together on a server', 'coach', () => this.join()),
      big('Settings', '', 'structure', () => this.put(el('h2', {}, 'Settings'), settingsPage(), this.back())),
    );
  }
  private fresh() {
    const name = el('input', { value: NAMES[Math.floor(Math.random() * NAMES.length)], maxLength: 32 }), seed = el('input', { placeholder: 'Any', maxLength: 12, inputMode: 'numeric' });
    const go = () => void this.try(() => this.ways.alone({ name: name.value.trim() || 'My world', seed: seed.value.trim() ? Math.abs(Number(seed.value) || [...seed.value].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 1e6 : Math.floor(Math.random() * 1e6) }));
    this.put(el('h2', {}, 'New world'), el('form', { className: 'fields', onsubmit: (e: Event) => { e.preventDefault(); go(); } }, div('field', el('label', {}, 'Name', name)), div('field', el('label', {}, 'Seed', el('small', {}, 'The same number lays the same table'), seed)), this.liveries(), div('row', this.back(), el('button', { className: 'btn main' }, 'Unfold it'))));
    name.select();
  }
  private liveries() {
    const row = div('liveries'), draw = () => row.replaceChildren(...LIVERIES.map((c, i) => { const b = button('', () => { remember('livery', String(i)); draw(); }, 'livery', { title: LIVERY_NAMES[i], 'aria-label': LIVERY_NAMES[i], 'aria-pressed': String(player().livery === i) }); b.style.setProperty('--livery', c); return b; }));
    draw();
    return div('field', span('', 'Your colour'), row);
  }
  private async list() {
    const l = await worlds();
    this.put(el('h2', {}, 'Worlds'), div('rows', ...l.map(k => {
      const go = button('', () => void this.try(() => this.ways.alone(k)), 'row'), bin = button('', () => { if (bin.dataset.sure) { void forget(k.id).then(() => this.list()); return; } bin.dataset.sure = '1'; bin.className = 'btn warn small'; bin.textContent = 'Throw away?'; setTimeout(() => { if (bin.isConnected) { delete bin.dataset.sure; bin.className = `bin ${icon('close')}`; bin.textContent = ''; } }, 3500); }, `bin ${icon('close')}`, { title: 'Throw this world away', 'aria-label': `Throw ${k.name} away` });
      go.append(span('name', k.name), span('sum', ago(k.at)));
      return div('entry', go, bin);
    }), !l.length && div('empty', 'None yet.')), div('row', this.back(), button('Bring in a file…', async () => {
      try { const save = await pickFile(); await keep({ id: newId(), name: save.world || 'A world', at: Date.now(), hz: 30, trains: save.sim.trains.length, sheets: 1, money: 0, save }); await this.list(); } catch (e) { this.say((e as Error).message); }
    }, 'btn light')));
  }
  private join() {
    const name = el('input', { value: remember('name'), placeholder: 'Player', maxLength: 20 }), at = el('input', { value: remember('last') || '', placeholder: 'ABCD-EFGH-JKLM' }), pass = el('input', { type: 'password', placeholder: 'If it has one', autocomplete: 'off' });
    this.put(el('h2', {}, 'Join a friend'), el('form', { className: 'fields', onsubmit: (e: Event) => { e.preventDefault(); remember('name', name.value.trim()); if (!at.value.trim()) return this.say('Type the code or address your friend gave you'); remember('last', at.value.trim()); void this.enter(at.value, pass.value || undefined); } },
      div('field', el('label', {}, 'Your name', name)), div('field', el('label', {}, 'Code or address', at)), div('field', el('label', {}, 'Password', pass)), this.liveries(), div('row', this.back(), el('button', { className: 'btn main' }, 'Join'))));
  }
  private enter(address: string, password?: string) {
    return this.try(async () => {
      try { await this.ways.away(address, password); } catch (e) {
        const why = (e as Error).message;
        if (/password/.test(why) && this.server?.host === address) { this.join(); const f = this.card.querySelectorAll('input'); f[1].value = address; f[2].focus(); }
        throw e;
      }
    });
  }
}
