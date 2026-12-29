/** Everything a player can change about their own screen. Add one here and it shows on its page of the settings card. */
export type Setting = { id: string; page: 'Sound' | 'Picture' | 'Graphics' | 'Comfort' | 'Playing'; /** The heading it sits under. Ones with the same heading are listed together. */ group: string; label: string; note?: string } & (
  | { kind: 'toggle'; usual: boolean }
  | { kind: 'range'; usual: number; min: number; max: number; step: number; unit?: string }
  | { kind: 'choice'; usual: string; options: [string, string][] }
);
const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const SETTINGS: Setting[] = [
  { id: 'volume', page: 'Sound', group: 'Overall', label: 'Volume', kind: 'range', usual: 80, min: 0, max: 100, step: 5, unit: '%' },
  { id: 'mute', page: 'Sound', group: 'Overall', label: 'Mute everything', kind: 'toggle', usual: false },
  { id: 'music', page: 'Sound', group: 'Mix', label: 'Music', kind: 'range', usual: 45, min: 0, max: 100, step: 5, unit: '%' },
  { id: 'effects', page: 'Sound', group: 'Mix', label: 'Trains and building', kind: 'range', usual: 75, min: 0, max: 100, step: 5, unit: '%' },
  { id: 'graphics', page: 'Graphics', group: 'Quality', label: 'Overall quality', kind: 'choice', usual: 'auto', options: [['auto', 'Automatic'], ['ultra', 'Ultra'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low'], ['custom', 'Your own']] },
  { id: 'res', page: 'Graphics', group: 'Quality', label: 'Resolution', note: 'How finely the table is drawn. Cards and words stay sharp', kind: 'range', usual: 100, min: 50, max: 100, step: 5, unit: '%' },
  { id: 'fps', page: 'Graphics', group: 'Quality', label: 'Show frame rate', kind: 'toggle', usual: false },
  { id: 'shadows', page: 'Graphics', group: 'Lighting', label: 'Shadows', kind: 'choice', usual: 'high', options: [['ultra', 'Ultra'], ['high', 'High'], ['low', 'Low'], ['off', 'Off']] },
  { id: 'lights', page: 'Graphics', group: 'Lighting', label: 'Lamps and headlights', note: 'At night', kind: 'choice', usual: 'high', options: [['ultra', 'Ultra'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']] },
  { id: 'ao', page: 'Graphics', group: 'Lighting', label: 'Ambient occlusion', note: 'Soft shade where things meet', kind: 'choice', usual: 'high', options: [['ultra', 'Ultra'], ['high', 'High'], ['low', 'Low'], ['off', 'Off']] },
  { id: 'glow', page: 'Graphics', group: 'Lighting', label: 'Glow and darker corners', kind: 'toggle', usual: true },
  { id: 'wfx', page: 'Graphics', group: 'Weather', label: 'Weather effects', kind: 'choice', usual: 'high', options: [['high', 'High'], ['low', 'Low'], ['off', 'Off']] },
  { id: 'clouds', page: 'Graphics', group: 'Weather', label: 'Cloud shadows', kind: 'toggle', usual: true },
  { id: 'wind', page: 'Graphics', group: 'Weather', label: 'Trees, grass and steam move in the wind', kind: 'toggle', usual: !still },
  { id: 'detail', page: 'Graphics', group: 'Detail', label: 'Detail far away', kind: 'choice', usual: 'medium', options: [['ultra', 'Ultra'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']] },
  { id: 'plants', page: 'Graphics', group: 'Detail', label: 'Flowers and grass', kind: 'choice', usual: 'high', options: [['high', 'Lots'], ['low', 'A few'], ['off', 'None']] },
  { id: 'smoke', page: 'Graphics', group: 'Detail', label: 'Steam', kind: 'toggle', usual: true },
  { id: 'blur', page: 'Graphics', group: 'Detail', label: 'Soft edges, like a photo of a model', kind: 'toggle', usual: true },
  { id: 'daynight', page: 'Picture', group: 'World', label: 'Day and night', kind: 'toggle', usual: true },
  { id: 'uiScale', page: 'Picture', group: 'Interface', label: 'Size of cards and words', kind: 'range', usual: 100, min: 80, max: 140, step: 5, unit: '%' },
  { id: 'shake', page: 'Comfort', group: 'Camera', label: 'Camera shake', kind: 'range', usual: still ? 0 : 60, min: 0, max: 100, step: 10, unit: '%' },
  { id: 'calm', page: 'Comfort', group: 'Camera', label: 'Less camera movement', note: 'The camera won’t pull back by itself or drift', kind: 'toggle', usual: still },
  { id: 'flashes', page: 'Comfort', group: 'Screen', label: 'Fewer bright flashes', kind: 'toggle', usual: still },
  { id: 'tags', page: 'Playing', group: 'On the table', label: 'Show order tags over towns', kind: 'choice', usual: 'near', options: [['near', 'When close'], ['always', 'Always'], ['never', 'Only names']] },
  { id: 'units', page: 'Playing', group: 'On the table', label: 'Distances', kind: 'choice', usual: 'km', options: [['km', 'Kilometres'], ['miles', 'Miles']] },
  { id: 'coins', page: 'Playing', group: 'On the table', label: 'Show pay tags on every train', note: 'Off shows them for your own trains only', kind: 'toggle', usual: false },
  { id: 'hz', page: 'Playing', group: 'Your worlds', label: 'Steps a second in your own worlds', note: 'How often the world on this computer listens. Trains go just as fast at any setting', kind: 'choice', usual: '30', options: [['10', '10'], ['20', '20'], ['30', '30'], ['60', '60'], ['120', '120']] },
  { id: 'taught', page: 'Playing', group: 'Routines', label: 'I know how routines work', note: 'Untick it to get the lesson again next time you open one', kind: 'toggle', usual: false },
  { id: 'panSpeed', page: 'Playing', group: 'Camera', label: 'Keyboard camera speed', kind: 'range', usual: 100, min: 40, max: 200, step: 10, unit: '%' },
];
const KEY = 'paper-trains.settings';
const read = (): Record<string, unknown> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };
let values = read();
const ears = new Set<() => void>();
export function setting<V = number>(id: string): V {
  const s = SETTINGS.find(x => x.id === id)!, v = values[id];
  return (typeof v === typeof s.usual ? v : s.usual) as V;
}
export function change(id: string, v: unknown) {
  values = { ...values, [id]: v };
  try { localStorage.setItem(KEY, JSON.stringify(values)); } catch { /* Private windows can't keep anything. */ }
  for (const f of ears) f();
}
export const onSetting = (f: () => void) => { ears.add(f); f(); return () => ears.delete(f); };

// ---- Graphics
/** What the overall quality decides. Changing any one of them makes the whole lot your own. */
export const GRAPHICS = ['res', 'shadows', 'lights', 'ao', 'wfx', 'detail', 'plants', 'glow'] as const;
export type Graphics = { res: number; shadows: string; lights: string; ao: string; wfx: string; detail: string; plants: string; glow: boolean };
const PRESETS: Graphics[] = [
  { res: 100, shadows: 'high', lights: 'high', ao: 'high', wfx: 'high', detail: 'medium', plants: 'high', glow: true },
  { res: 75, shadows: 'high', lights: 'medium', ao: 'off', wfx: 'high', detail: 'medium', plants: 'high', glow: true },
  { res: 60, shadows: 'low', lights: 'low', ao: 'off', wfx: 'low', detail: 'low', plants: 'low', glow: false },
];
/** Where automatic quality has got to on this computer: 0 is high, 2 is low. */
export const auto = { level: 0 };
export function graphics(): Graphics {
  const p = setting<string>('graphics');
  // Only ever chosen by hand, so it isn't one of the steps that automatic moves between.
  if (p === 'ultra') return { ...PRESETS[0], detail: 'ultra', shadows: 'ultra', lights: 'ultra', ao: 'ultra' };
  if (p !== 'custom') return PRESETS[p === 'high' ? 0 : p === 'medium' ? 1 : p === 'low' ? 2 : auto.level];
  return Object.fromEntries(GRAPHICS.map(k => [k, setting(k)])) as unknown as Graphics;
}
/** Sets one of them, keeping the others as they look just now. */
export function tune(id: (typeof GRAPHICS)[number], v: unknown) {
  values = { ...values, ...graphics(), [id]: v };
  change('graphics', 'custom');
}

// ---- Keys
export const ACTIONS: [id: string, label: string, usual: string][] = [
  ['left', 'Camera left', 'KeyA'], ['right', 'Camera right', 'KeyD'], ['up', 'Camera away', 'KeyW'], ['down', 'Camera closer', 'KeyS'],
  ['turnLeft', 'Turn camera left', 'KeyQ'], ['turnRight', 'Turn camera right', 'KeyE'],
  ['track', 'Lay track', 'Digit1'], ['signals', 'Signals', 'Digit2'], ['structures', 'Structures', 'Digit3'], ['wires', 'Wires', 'Digit4'], ['copy', 'Copy a layout', 'Digit5'], ['decor', 'Decorations', 'Digit6'], ['land', 'Shape the ground', 'Digit7'], ['remove', 'Remove', 'KeyX'],
  // R turns whatever is being placed, and Shift turns it back. Plain track has nothing to turn, so there it goes up a step.
  ['raise', 'Turn what you’re placing (Shift turns it back), or raise track', 'KeyR'], ['lower', 'Lower track', 'KeyF'], ['kind', 'Next kind of structure or signal', 'KeyT'],
  ['trains', 'Train list', 'KeyL'], ['charts', 'Charts', 'KeyC'], ['book', 'Milestones', 'KeyB'], ['research', 'Research', 'KeyN'], ['busy', 'Busy track view', 'KeyV'], ['home', 'See the whole table', 'KeyH'], ['ping', 'Point something out', 'KeyG'], ['chat', 'Chat', 'Enter'],
];
const KEYS = 'paper-trains.keys';
let bound: Record<string, string> = (() => { try { return JSON.parse(localStorage.getItem(KEYS) ?? '{}'); } catch { return {}; } })();
export const keyOf = (id: string) => bound[id] ?? ACTIONS.find(a => a[0] === id)![2];
export const actionFor = (code: string) => ACTIONS.find(a => keyOf(a[0]) === code)?.[0];
export function bind(id: string, code: string) {
  // One key does one thing, so whatever had it takes this one's old key.
  const other = actionFor(code), was = keyOf(id);
  bound = { ...bound, [id]: code, ...(other && other !== id ? { [other]: was } : {}) };
  try { localStorage.setItem(KEYS, JSON.stringify(bound)); } catch { /* As above. */ }
  for (const f of ears) f();
}
export function unbindAll() { bound = {}; try { localStorage.removeItem(KEYS); } catch { /* As above. */ } for (const f of ears) f(); }
export const keyName = (code: string) => code.replace(/^Key|^Digit/, '').replace('Arrow', '').replace('Space', 'Space bar');
