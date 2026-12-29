/**
 * How the game answers. Everything that happens has a size, and its size decides how much of the screen, the camera and the
 * speakers it gets. Effects always come to rest, and nothing here changes the world.
 */
import type { Colour } from './render/paper.ts';
import type { Scene } from './render/scene.ts';
import { setting } from './settings.ts';
import type { Sound } from './audio/sound.ts';

export type Size = 'tiny' | 'small' | 'medium' | 'large';
/** Paper confetti, picked up from the celebrate folder. */
const PAPER = Object.values(import.meta.glob('./art/celebrate/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>);
const PIECES: Record<Size, number> = { tiny: 0, small: 10, medium: 18, large: 28 };
const SHAKE: Record<Size, number> = { tiny: 0, small: 0.14, medium: 0.34, large: 0.8 };
const SCRAPS: Record<Size, number> = { tiny: 0, small: 4, medium: 11, large: 34 };

export class Feel {
  private scene: Scene; private sound: Sound; private flash: HTMLElement;
  private last = new Map<string, number>();
  private flashed = 0;
  constructor(scene: Scene, sound: Sound, flash: HTMLElement) { this.scene = scene; this.sound = sound; this.flash = flash; }

  /** One answer to one thing. The same thing again within a moment is let go, so a crowd of trains never becomes a din. */
  play(name: string, size: Size, at?: { x: number; y?: number; z: number }, options: { sound?: string; volume?: number; colours?: Colour[]; gap?: number; mine?: boolean; /** Where on the screen to throw confetti from. */ burst?: { x: number; y: number } } = {}) {
    if (document.hidden) return;
    const now = performance.now(), key = name + (options.mine ? '!' : '');
    if (now - (this.last.get(key) ?? -1e9) < (options.gap ?? 40)) return;
    this.last.set(key, now);
    const v = this.scene.view, d = at ? Math.hypot(at.x - v.cx, at.z - v.cz) : 0, near = at ? Math.max(0, 1 - d / Math.max(30, v.cfar * 1.1)) : 1;
    if (near <= 0) return;
    if (options.mine !== false && SHAKE[size]) v.shake(SHAKE[size] * near * (v.cfar > 90 ? 0.4 : 1));
    if (at && SCRAPS[size] && v.cfar < 160) this.scene.effects.scrap(at.x, at.y ?? 0, at.z, Math.round(SCRAPS[size] * (0.5 + near / 2)), options.colours ?? ['liner', 'bone', 'bed'], size === 'large' ? 2.2 : 1);
    if (options.sound) this.sound.at(options.sound, (options.volume ?? 1) * near * Math.min(1, 45 / v.cfar) ** (at ? 0.7 : 0), at ? (at.x - v.cx) / Math.max(20, v.cfar) : 0);
    if ((size === 'medium' || size === 'large') && options.mine) this.blink(size === 'large' ? 0.3 : 0.12);
    if (options.burst) this.burst(size, options.burst);
  }
  /** A short shower of paper that falls away and is gone in a second. With less movement asked for, it only fades. */
  private burst(size: Size, from: { x: number; y: number }) {
    const calm = setting<boolean>('calm'), n = calm ? Math.min(6, PIECES[size]) : PIECES[size];
    for (let i = 0; i < n && PAPER.length; i++) {
      const e = document.createElement('img'), a = (i / n) * Math.PI * 2 + Math.random(), r = 50 + Math.random() * 90, side = 16 + Math.random() * 14;
      e.src = PAPER[Math.floor(Math.random() * PAPER.length)];
      e.alt = '';
      e.style.cssText = `position:fixed;left:${from.x - side / 2}px;top:${from.y - side / 2}px;width:${side}px;height:${side}px;pointer-events:none;z-index:60`;
      document.body.append(e);
      const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.7, turn = (Math.random() - 0.5) * 540;
      const frames = calm ? [{ translate: `${x * 0.6}px ${y * 0.6}px`, opacity: 1 }, { translate: `${x * 0.6}px ${y * 0.6}px`, opacity: 0 }]
        : [{ translate: '0 0', rotate: '0deg', opacity: 1 }, { translate: `${x}px ${y - 30}px`, rotate: `${turn / 2}deg`, opacity: 1, offset: 0.45 }, { translate: `${x * 1.2}px ${y + 80}px`, rotate: `${turn}deg`, opacity: 0 }];
      e.animate(frames, { duration: 800 + Math.random() * 300, easing: 'cubic-bezier(.2,.7,.5,1)', fill: 'forwards' }).onfinish = () => e.remove();
    }
  }
  /** A brief warm light over everything, never more than twice a second. */
  private blink(strength: number) {
    const now = performance.now();
    if (setting<boolean>('flashes') || now - this.flashed < 500) return;
    this.flashed = now;
    this.flash.animate([{ opacity: strength }, { opacity: 0 }], { duration: 260, easing: 'ease-out' });
  }
}
