/** Letting friends into a world that lives in this browser. */
import { LIVERIES } from '../../sim/data.ts';
import type { Game } from '../game.ts';
import { button, div, el, fill, span } from './dom.ts';

export interface Share {
  /** The world's code, while it's open to friends. */
  readonly code: string | undefined;
  /** A link that joins, where this page has an address friends could open. */
  readonly link: string | undefined;
  readonly cheats: boolean;
  open(): Promise<void>;
  close(): void;
  allowCheats(on: boolean): void;
}

/** The card's contents, and what keeps them up to date. */
export function invitePage(game: Game, share: Share): { body: Node[]; live(): void } {
  const box = div('invite');
  const copy = (label: string, text: string) => button(label, () => { navigator.clipboard.writeText(text).then(() => game.hud.toast('Copied'), () => game.hud.toast(text)); }, 'btn');
  const live = () => {
    const here = [...game.world.players.values()].filter(p => p.online);
    fill(box, `${share.code} ${share.cheats} ${here.map(p => `${p.id}${p.name}`)}`, () => !share.code ? [
      div('note', 'Friends play here from their own browsers, while this tab stays open.'),
      button('Open to friends', async () => { try { await share.open(); } catch (e) { console.error(e); game.no('This browser couldn’t open the world'); } live(); }, 'btn main'),
    ] : [
      div('code', share.code),
      div('row', share.link !== undefined && copy('Copy link', share.link), copy('Copy code', share.code)),
      div('people', ...here.map(p => { const e = span('person', p.name); e.style.setProperty('--livery', LIVERIES[p.livery]); return e; })),
      el('label', { className: 'field' }, span('', 'Friends can cheat'), el('input', { type: 'checkbox', checked: share.cheats, onchange: (e: Event) => { share.allowCheats((e.target as HTMLInputElement).checked); live(); } })),
      div('note', 'Players can see each other’s internet address.'),
      button('Close to friends', () => { share.close(); live(); }, 'btn warn'),
    ]);
  };
  live();
  return { body: [box], live };
}
