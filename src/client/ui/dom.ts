type Props<K extends keyof HTMLElementTagNameMap> = Partial<HTMLElementTagNameMap[K]> &
  Record<string, unknown>;

/** Makes an element. Names with a dash, and `role`, become attributes. Everything else is set as a property. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props<K> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.includes('-') || k === 'role') e.setAttribute(k, String(v));
    else (e as any)[k] = v;
  }
  e.append(...kids);
  return e;
}

/** Sprites that can sit in front of a label. Each has a class in ui/css/skins.css. */
export type Icon =
  | 'coin'
  | 'heart'
  | 'bolt'
  | 'mask'
  | 'skull'
  | 'price'
  | 'lock'
  | 'link'
  | 'up'
  | 'aim'
  | 'pause'
  | 'play'
  | 'fast'
  | 'gear'
  | 'camera'
  | 'close'
  | 'tick'
  | 'badge';
/** Class names that put a sprite in front of an element's text. */
export const icon = (name: Icon) => `icon icon-${name}`;

export const button = (text: string, onclick: () => void, className = 'btn', extra: Props<'button'> = {}) =>
  el('button', { type: 'button', textContent: text, onclick, className, ...extra });
