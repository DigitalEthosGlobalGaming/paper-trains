/** Routines kept for later, in folders inside folders. They're this browser's own, so they can be used in any world. */
export interface Kept { id: number; name: string; /** The folder it's in, or 0. */ in: number; /** The routine. Folders have none. */ text?: string }
const KEY = 'paper-trains.library';
function read(): Kept[] {
  try {
    const l: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(l) ? l.filter((k): k is Kept => !!k && Number.isInteger(k.id) && k.id > 0 && typeof k.name === 'string' && Number.isInteger(k.in) && (k.text === undefined || typeof k.text === 'string')) : [];
  } catch { return []; }
}
export class Library {
  /** Another tab may have changed it, so it's read each time. */
  get all() { return read(); }
  private put(l: Kept[]) { try { localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch { return false; } }
  /** What's straight inside a folder: other folders first, then by name. */
  inside(folder: number, l = this.all) { return l.filter(k => k.in === folder).sort((a, b) => Number(a.text !== undefined) - Number(b.text !== undefined) || a.name.localeCompare(b.name, 'en', { numeric: true })); }
  add(name: string, folder: number, text?: string) {
    const l = this.all, id = Math.max(0, ...l.map(k => k.id)) + 1;
    return this.put([...l, { id, name, in: l.some(k => k.id === folder && k.text === undefined) ? folder : 0, ...(text === undefined ? {} : { text }) }]) ? id : 0;
  }
  change(id: number, to: Partial<Pick<Kept, 'name' | 'text'>>) { return this.put(this.all.map(k => (k.id === id ? { ...k, ...to } : k))); }
  /** Everything in a folder, however deep, and the folder itself. */
  private under(id: number, l: Kept[]) { const s = new Set([id]); for (let n = 0; n !== s.size; ) { n = s.size; for (const k of l) if (s.has(k.in)) s.add(k.id); } return s; }
  /** Puts something in another folder. A folder can't go inside itself. */
  move(id: number, folder: number) {
    const l = this.all;
    if (folder && (this.under(id, l).has(folder) || !l.some(k => k.id === folder && k.text === undefined))) return false;
    return this.put(l.map(k => (k.id === id ? { ...k, in: folder } : k)));
  }
  /** Throws something out, with all that's in it. Hands back what went, so that it can be put back. */
  remove(id: number) { const l = this.all, s = this.under(id, l); this.put(l.filter(k => !s.has(k.id))); return l.filter(k => s.has(k.id)); }
  restore(gone: Kept[]) { const l = this.all, have = new Set(l.map(k => k.id)); this.put([...l, ...gone.filter(k => !have.has(k.id))]); }
}
