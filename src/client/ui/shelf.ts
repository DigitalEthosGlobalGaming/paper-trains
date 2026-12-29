/** The library as it's seen in the routine editor: folders that open, and routines to take out of them. */
import { Library, type Kept } from '../library.ts';
import { button, div, el, pic, span } from './dom.ts';
import { wordsFor } from './editor.ts';
import { picture } from './icons.ts';

export interface Reader {
  /** The routine being written, and what to call it if it's kept. */
  text(): string;
  name(): string;
  use(text: string): void;
  /** Says that something went, with a way to get it back. */
  gone(name: string, undo: () => void): void;
  no(why: string): void;
}
const FULL = 'This browser won’t keep it';
export class Shelf {
  readonly root = div('library');
  private lib = new Library();
  private open = new Set<number>();
  /** What was clicked last. New things go in the same folder. */
  private at = 0;
  private naming = 0;
  private host: Reader;
  constructor(host: Reader) { this.host = host; this.draw(); }

  private get folder() { const k = this.lib.all.find(x => x.id === this.at); return !k ? 0 : k.text === undefined ? k.id : k.in; }
  private add(name: string, text?: string) {
    const folder = this.folder, id = this.lib.add(name, folder, text);
    if (!id) return this.host.no(FULL);
    if (folder) this.open.add(folder);
    this.at = this.naming = id;
    this.draw();
  }
  draw() {
    const top = this.root.scrollTop, l = this.lib.all, tree = div('tree', ...this.level(0, l));
    this.landing(tree, 0);
    this.root.replaceChildren(
      div('row', button('Save this routine', () => { if (!this.host.text().trim()) return this.host.no('There’s nothing in it yet'); this.add(this.host.name(), this.host.text()); }, 'btn main small'), button('New folder', () => this.add('New folder'), 'btn light small')),
      tree);
    this.root.scrollTop = top;
    const f = this.root.querySelector<HTMLInputElement>('.kept input');
    f?.focus(); f?.select();
  }
  private level(folder: number, l: Kept[]): HTMLElement[] { return this.lib.inside(folder, l).flatMap(k => { const e = this.entry(k); return k.text === undefined && this.open.has(k.id) ? [e, this.branch(k, l)] : k.text !== undefined && this.at === k.id ? [e, this.look(k)] : [e]; }); }
  private branch(k: Kept, l: Kept[]) { const kids = this.level(k.id, l), e = div('branch', ...(kids.length ? kids : [div('empty', 'Empty')])); this.landing(e, k.id); return e; }
  private entry(k: Kept) {
    const folder = k.text === undefined, e = div(`kept${folder ? ' folder' : ''}${this.open.has(k.id) ? ' open' : ''}${this.at === k.id ? ' chosen' : ''}`);
    if (this.naming === k.id) {
      const f = el('input', { value: k.name, maxLength: 40, 'aria-label': 'Name' });
      const done = () => { if (this.naming !== k.id) return; this.naming = 0; if (f.value.trim() && f.value.trim() !== k.name && !this.lib.change(k.id, { name: f.value.trim() })) this.host.no(FULL); this.draw(); };
      f.onkeydown = x => { x.stopPropagation(); if (x.key === 'Escape') f.value = k.name; if (x.key === 'Enter' || x.key === 'Escape') done(); };
      f.onblur = done;
      e.append(folder ? span('leaf') : pic(picture('routine')), f);
      return e;
    }
    const b = button('', () => { const same = this.at === k.id; if (folder) { if (this.open.has(k.id)) this.open.delete(k.id); else this.open.add(k.id); this.at = k.id; } else this.at = same ? k.in : k.id; this.draw(); }, 'what', folder ? { 'aria-expanded': String(this.open.has(k.id)) } : {});
    b.append(folder ? span('leaf') : pic(picture('routine')), span('name', k.name));
    b.ondblclick = () => { if (!folder) this.host.use(k.text!); };
    e.append(b, button('Rename', () => { this.naming = k.id; this.draw(); }, 'link small'), button('×', () => { const was = this.lib.remove(k.id); this.draw(); this.host.gone(k.name, () => { this.lib.restore(was); this.draw(); }); }, 'bin', { title: 'Throw it out', 'aria-label': `Throw out ${k.name}` }));
    e.draggable = true;
    e.ondragstart = x => { x.stopPropagation(); x.dataTransfer!.setData('text/kept', String(k.id)); x.dataTransfer!.effectAllowed = 'move'; };
    if (folder) this.landing(e, k.id);
    return e;
  }
  /** Lets something be dropped here to go in a folder. */
  private landing(e: HTMLElement, folder: number) {
    e.ondragover = x => { if (!x.dataTransfer?.types.includes('text/kept')) return; x.preventDefault(); x.stopPropagation(); for (const o of this.root.querySelectorAll('.aim')) if (o !== e) o.classList.remove('aim'); e.classList.add('aim'); };
    e.ondragleave = () => e.classList.remove('aim');
    e.ondrop = x => { const id = Number(x.dataTransfer?.getData('text/kept')); if (!id) return; x.preventDefault(); x.stopPropagation(); if (id !== folder && this.lib.move(id, folder) && folder) this.open.add(folder); this.draw(); };
  }
  /** What a routine does, with a way to use it. */
  private look(k: Kept) {
    const now = this.host.text();
    return div('peek', div('plan-lines', ...k.text!.split('\n').flatMap(s => { const q = wordsFor(s); if (!q) return []; const e = div(`line ${q.family}`, q.text); e.style.marginLeft = `${q.indent * 3}px`; return [e]; })),
      div('row', button('Use it', () => this.host.use(k.text!), 'btn main small'), !!now.trim() && now !== k.text && button('Save over it', () => { if (this.lib.change(k.id, { text: now })) this.draw(); else this.host.no(FULL); }, 'link')));
  }
}
