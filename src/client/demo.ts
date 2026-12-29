/**
 * What plays behind the main menu: little railways laid out for the purpose, each run by the real game in this page,
 * watched for a while and then swapped for the next.
 */
import { going, nx, ny, step } from '../sim/grid.ts';
import { findWay } from '../sim/rules.ts';
import type { Command, Sim } from '../sim/sim.ts';
import { platformEnd } from '../sim/track.ts';
import type { ToClient } from '../net/protocol.ts';
import { PROTOCOL } from '../net/protocol.ts';
import { Room, type Conn } from '../server/room.ts';
import type { Link } from './net/link.ts';
import { Scene } from './render/scene.ts';
import type { Weather } from './render/sky.ts';
import { setting } from './settings.ts';
import { World } from './state/world.ts';

/** How long each one is watched, and how long the fade between them takes, in seconds. */
const EACH = 40, FADE = 0.9;
interface Act {
  seed: number; time: number; weather: Weather;
  /** Trains, by engine and wagons. */
  trains: ['steam1' | 'steam2' | 'diesel', ('coach' | 'mailvan' | 'hopper')[]][];
  /** How many steps the line out goes up on the way, for something to climb. */
  hill: number;
  /** Where the camera is: after a train, round a town, or across from one town to the other. */
  look: 'follow' | 'town' | 'across'; far: number;
}
const ACTS: Act[] = [
  { seed: 7, time: 0.32, weather: 'clear', hill: 0, look: 'follow', far: 17, trains: [['steam1', ['coach', 'coach', 'mailvan']], ['steam2', ['coach', 'coach', 'coach', 'coach']]] },
  { seed: 21, time: 0.76, weather: 'clear', hill: 2, look: 'town', far: 27, trains: [['steam2', ['coach', 'mailvan', 'coach']], ['diesel', ['coach', 'coach', 'coach']], ['steam1', ['coach', 'coach']]] },
  { seed: 4, time: 0.45, weather: 'rain', hill: 0, look: 'across', far: 34, trains: [['diesel', ['coach', 'coach', 'coach', 'coach', 'mailvan']], ['steam1', ['coach', 'coach']], ['steam2', ['coach', 'coach']]] },
];

/** Lays out one act on a fresh world: a line there and back between the first two towns, signalled, with trains on it. */
export function stage(act: Act): Room {
  const room = new Room({ hz: 20, world: 'Menu', cheats: true, seed: act.seed }), sim: Sim = room.sim, p = sim.join('Menu');
  const order = (c: Command) => sim.command(p.id, c);
  order({ k: 'cheat', money: 1e6, unlock: true });
  const [a, b] = [...sim.towns.values()].filter(t => t.stops.length).slice(0, 2).map(t => sim.track.stops.get(t.stops[0])!);
  const lay = (from: number, to: number, apart = false) => { const way = findWay(sim, from, [nx(to), ny(to)], 0, false, -1, apart); if (way) order({ k: 'build', edges: way }); return way; };
  const ways: number[][] = [];
  const out = platformEnd(a);
  const climbed = act.hill ? findWay(sim, out, [Math.round((nx(out) + nx(b.node)) / 2), Math.round((ny(out) + ny(b.node)) / 2)], act.hill, false, -1) : undefined;
  if (climbed && typeof order({ k: 'build', edges: climbed }) !== 'string') {
    let end = out;
    for (let i = 0; i < climbed.length; i += 4) end = step(climbed[i], climbed[i + 1], climbed[i + 2]);
    ways.push(climbed, lay(end, b.node) ?? []);
  } else ways.push(lay(out, b.node) ?? []);
  // Back a different way, so that each way has its own track.
  ways.push(lay(platformEnd(b), a.node, true) ?? []);
  for (const way of ways) for (let i = 40; i < way.length - 16; i += 40) order({ k: 'build', edges: [], signals: [[going(way[i], way[i + 1]), 'block']] });
  const depot = order({ k: 'stop', kind: 'depot', node: step(a.node, 4), dir: 0 });
  const names = [a, b].map(s => sim.towns.get(s.of!)!.name);
  const routine = `loop:\n    go('${names[1]}')\n    unload until empty\n    load until full or 5s\n    go('${names[0]}')\n    unload until empty\n    load until full or 5s`;
  if (typeof depot === 'object') for (const [engine, cars] of act.trains) { order({ k: 'buy', depot: depot.id, engine, cars, routine, on: true }); sim.advance(sim.now + 9); }
  // Run it on for a while, so that it's busy from the first moment.
  for (let i = 0; i < 40; i++) sim.advance(sim.now + 1);
  return room;
}

/** A server in this page, spoken to the way any other is. */
function link(room: Room): Link {
  const l: Link = { send: m => room.receive(conn, m), close: () => room.leave(conn), hear: () => {}, lost: () => {} };
  const conn: Conn = { local: true, send: (m: ToClient) => l.hear(structuredClone(m)), close: () => {} };
  return l;
}

export class Backdrop {
  private stage: HTMLElement;
  private frame = 0;
  private on = false;
  private act = Math.floor(Math.random() * ACTS.length);
  private now?: { room: Room; world: World; scene: Scene; canvas: HTMLCanvasElement; age: number; act: Act };
  /** Told once there's something moving to show, or that there won't be. */
  private shown: (live: boolean) => void;
  /** Told how many pictures a second are being drawn, or nothing when they aren't being counted. */
  private rate: (fps?: number) => void;
  private ms = 33;
  constructor(stage: HTMLElement, shown: (live: boolean) => void, rate: (fps?: number) => void) { this.stage = stage; this.shown = shown; this.rate = rate; }

  start() {
    if (this.on) return;
    this.on = true;
    let last = performance.now();
    const f = (t: number) => {
      if (!this.on) return;
      this.frame = requestAnimationFrame(f);
      // Half the usual rate is plenty for something nobody is playing, unless the frame rate is being watched.
      const counting = setting<boolean>('fps');
      if (!counting && t - last < 30) return;
      const dt = Math.min(0.1, (t - last) / 1000);
      if (dt < 0.0035) return;
      this.ms += (t - last - this.ms) * 0.05;
      this.rate(counting ? Math.round(1000 / this.ms) : undefined);
      last = t;
      try { this.step(dt); } catch (e) { console.error(e); this.stop(); this.shown(false); }
    };
    // Not straight away, so the menu is there to be used first.
    this.frame = requestAnimationFrame(() => setTimeout(() => { if (this.on) this.frame = requestAnimationFrame(f); }, 250));
  }
  stop() {
    this.on = false;
    this.rate();
    cancelAnimationFrame(this.frame);
    this.clear();
  }
  private clear() {
    const n = this.now;
    if (!n) return;
    this.now = undefined;
    n.scene.dispose();
    n.scene.renderer.forceContextLoss();
    n.canvas.remove();
  }

  private open() {
    const act = ACTS[this.act++ % ACTS.length], room = stage(act), l = link(room), world = new World(l);
    l.hear = m => world.hear(m);
    world.say({ k: 'hello', protocol: PROTOCOL, name: 'Menu', livery: 0, token: 'the-menu-backdrop' });
    const canvas = document.createElement('canvas');
    canvas.id = 'board';
    canvas.className = 'backdrop';
    this.stage.replaceChildren(canvas);
    const scene = new Scene(canvas, world), v = scene.view;
    scene.force.time = act.time;
    scene.force.weather = act.weather;
    scene.begin();
    scene.paced = false;
    world.on('event', e => {
      if (e.k !== 'pay') return;
      const m = scene.trains.drawn.get(e.train);
      if (m) scene.effects.pay(m.x, m.y + 0.5, m.z, 3);
    });
    this.now = { room, world, scene, canvas, age: 0, act };
    const [a, b] = [...world.towns.values()];
    v.far = v.cfar = act.far;
    v.x = v.cx = act.look === 'across' ? a.x : (a.x + b.x) / 2;
    v.z = v.cz = act.look === 'across' ? a.y : (a.y + b.y) / 2;
    if (act.look === 'town') { v.x = v.cx = b.x; v.z = v.cz = b.y; }
    if (act.look === 'follow') {
      const id = [...world.trains.keys()][0];
      // Until the train has been drawn once there's nowhere to say it is, and giving up would end the following.
      v.follow = () => scene.trains.middle(id) ?? v;
    }
    this.shown(true);
  }

  private step(dt: number) {
    if (!this.now) this.open();
    const n = this.now!, v = n.scene.view, still = setting<boolean>('calm');
    n.age += dt;
    n.room.advance(performance.now());
    if (!still) {
      v.yaw += dt * (n.act.look === 'town' ? 0.045 : 0.012);
      if (n.act.look === 'across') {
        const [a, b] = [...n.world.towns.values()], k = Math.min(1, n.age / EACH);
        v.x = a.x + (b.x - a.x) * k; v.z = a.y + (b.y - a.y) * k;
      }
    }
    n.scene.update(dt);
    // It opens on the train, without swinging over to it.
    if (n.act.look === 'follow' && n.age < FADE / 2) { v.cx = v.x; v.cz = v.z; }
    n.scene.draw(dt);
    n.canvas.style.opacity = String(Math.max(0, Math.min(1, n.age / FADE, (EACH - n.age) / FADE)));
    if (n.age >= EACH) this.clear();
  }
}
