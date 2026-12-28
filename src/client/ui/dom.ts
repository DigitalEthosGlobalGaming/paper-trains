type Props<K extends keyof HTMLElementTagNameMap> = Partial<Omit<HTMLElementTagNameMap[K], 'style'>> & { style?: string } & Record<string, unknown>;
type Kid = Node | string | number | undefined | false;
/** Makes an element. Names with a dash, `role` and `style` become attributes. Everything else is set as a property. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props<K> = {} as Props<K>, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined) continue;
    if (k.includes('-') || k === 'role' || k === 'style') e.setAttribute(k, String(v));
    else (e as any)[k] = v;
  }
  for (const k of kids) if (k !== undefined && k !== false) e.append(typeof k === 'number' ? String(k) : k);
  return e;
}
export const div = (className: string, ...kids: Kid[]) => el('div', { className }, ...kids);
export const span = (className: string, ...kids: Kid[]) => el('span', { className }, ...kids);
export const icon = (name: string) => `icon icon-${name}`;
export const button = (text: string, onclick: (e: MouseEvent) => void, className = 'btn', extra: Record<string, unknown> = {}) => el('button', { type: 'button', textContent: text, onclick, className, ...extra } as never);
/** A picture from the game's own models. */
export const pic = (src: string, alt = '', className = 'pic') => el('img', { className, src, alt, draggable: false });
/** Swaps what's inside, but only when it would look different, so that focus and hovering survive. */
export function fill(e: HTMLElement, key: string, make: () => Kid[]) {
  if (e.dataset.key === key) return;
  e.dataset.key = key;
  e.replaceChildren(...make().filter((k): k is Node | string => k !== undefined && k !== false).map(String2));
}
const String2 = (k: Node | string | number) => (typeof k === 'number' ? String(k) : k);
export const money = (n: number) => Math.round(n).toLocaleString('en');
export const bar = (part: number, className = '') => { const b = el('b'); b.style.width = `${Math.max(0, Math.min(1, part)) * 100}%`; return div(`meter ${className}`, b); };
