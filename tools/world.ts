/** Makes a save of a busy world, for looking at and for testing: node tools/world.ts FILE [towns] [trains] [seconds] */
import { writeFileSync } from 'node:fs';
import { Room } from '../src/server/room.ts';
import { stress } from './stress.ts';

const [file, towns = '24', trains = '150', seconds = '120'] = process.argv.slice(2);
if (!file) throw new Error('Say which file to write');
const r = new Room({ hz: 30, world: 'Busy table' });
r.sim = stress(Number(towns), Number(trains));
for (let i = 0; i < Number(seconds) * 10; i++) r.sim.advance(i / 10);
for (const p of r.sim.players.values()) p.guided = 99;
writeFileSync(file, JSON.stringify(r.save()));
console.log(`${r.sim.towns.size} towns, ${r.sim.trains.size} trains`);
