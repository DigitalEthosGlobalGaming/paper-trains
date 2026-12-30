import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim.ts';
import { firstLine, must, nodeOnLine } from './helpers.ts';

const route = (name: string) => `loop:\n    go('${name}')\n    load until full or 60s\n    go('Cindermoor')\n    unload until empty\n    go('Thistleford')\n    load until full or 5s`;
const each = (name: string) => `loop:\n    foreach ['${name}', 'Cindermoor', 'Thistleford'] as spot:\n        go(spot)\n        load until full or 5s`;

describe('places that have been removed', () => {
  for (const [kind, make] of [['go to', route], ['foreach', each]] as const)
    it(`are passed over in a ${kind}, on the way there or after`, () => {
      for (const early of [0, 3]) {
        const { s, p, depot } = firstLine();
        p.has.push('waypoint', 'each', 'let', 'yard', 'siding');
        const at = nodeOnLine(s, p, 20, true);
        const siding = must(s, p, { k: 'stop', kind: 'siding', node: at.node, dir: at.side }) as { id: number };
        const name = s.track.stops.get(siding.id)!.name;
        must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: make(name), on: true });
        const t = [...s.trains.values()][0];
        s.advance(early);
        must(s, p, { k: 'remove', edges: [], signals: [], stops: [siding.id] });
        const seen = new Set<string>();
        for (let i = 0; i < 300; i++) { s.advance(s.now + 1); expect(t.flag).toBeUndefined(); if (t.here) seen.add(s.track.stops.get(t.here)?.name ?? ''); }
        expect(seen).toContain('Cindermoor');
        expect(seen).toContain('Thistleford');
        expect(Sim.load(JSON.parse(JSON.stringify(s.save()))).gone).toEqual(s.gone);
      }
    });
});
