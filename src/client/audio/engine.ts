import { onSetting, setting } from '../settings.ts';

/**
 * The mixing desk: everything goes to the music or the effects bus, and both go to the master. Every sound is
 * made here in code, so there are no sound files to download or license.
 */
export interface Desk {
  context: AudioContext;
  music: GainNode;
  effects: GainNode;
  /** A second of white noise, shared by everything that hisses or thuds. */
  noise: AudioBuffer;
}

let desk: Desk | undefined;
let master: GainNode;

/** A slider's position as a gain. Squared, because that's closer to how loud it sounds. */
export const loudness = (percent: number) => (percent / 100) ** 2;

function levels() {
  if (!desk) return;
  const to = (node: GainNode, value: number) =>
    node.gain.setTargetAtTime(value, desk!.context.currentTime, 0.05);
  to(master, setting<boolean>('mute') ? 0 : loudness(setting('volume')));
  to(desk.music, loudness(setting('music')));
  to(desk.effects, loudness(setting('effects')));
}

function build(): Desk {
  const context = new AudioContext();
  // Stops a busy wave from clipping.
  const limit = context.createDynamicsCompressor();
  limit.threshold.value = -12;
  limit.ratio.value = 8;
  limit.connect(context.destination);
  master = context.createGain();
  master.connect(limit);
  const music = context.createGain();
  const effects = context.createGain();
  music.connect(master);
  effects.connect(master);
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return { context, music, effects, noise };
}

/** The desk, once the player has done something. Browsers keep a page quiet until then. */
export const open = () => (desk?.context.state === 'running' ? desk : undefined);

/** Starts sound on the first tap or key, and stops it while the page is out of sight. */
export function unlockOnGesture() {
  const wake = () => {
    try {
      desk ??= build();
    } catch {
      return; // No audio on this device. The game plays on.
    }
    if (desk.context.state === 'suspended' && !document.hidden) void desk.context.resume();
    levels();
  };
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, wake, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (!desk) return;
    void (document.hidden ? desk.context.suspend() : desk.context.resume());
  });
  onSetting(levels);
}
