/** Pictures for Prestige and the research map, picked up from the art folder by name. Without one, something simple is drawn. */
import { el } from './dom.ts';

const FILES = import.meta.glob('../art/research/*.{png,webp,svg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const ART = new Map(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.')), url]));
export const art = (name: string) => ART.get(name);

/** The medal that stands for Prestige wherever a number of it is shown. */
export function prestigeIcon(): HTMLElement {
  const url = art('prestige');
  return url ? el('img', { className: 'prestige', src: url, alt: 'Prestige', draggable: false }) : el('i', { className: 'prestige drawn', role: 'img', 'aria-label': 'Prestige' });
}
