import { describe, expect, it } from 'vitest';
import { DAY, SPELL, skyAt, spell } from '../src/client/render/sky.ts';

describe('the sky', () => {
  it('is the same for everyone at one table', () => { expect(skyAt(1234.5, 77)).toEqual(skyAt(1234.5, 77)); });
  it('starts a new world on a clear morning, and gets to night and back', () => {
    const first = skyAt(0, 9);
    expect([first.night, first.rain, first.cloud]).toEqual([0, 0, 0]);
    const nights = Array.from({ length: 100 }, (_, i) => skyAt((i / 100) * DAY, 9).night);
    expect(Math.max(...nights)).toBe(1);
    expect(nights.filter(n => n === 0).length).toBeGreaterThan(40);
    // No sudden jumps.
    for (let t = 0; t < DAY * 3; t += 1) expect(Math.abs(skyAt(t + 1, 9).night - skyAt(t, 9).night)).toBeLessThan(0.05);
  });
  it('turns the weather gently, and can be told not to', () => {
    for (let t = 0; t < SPELL * 20; t += 1) expect(Math.abs(skyAt(t + 1, 5).rain - skyAt(t, 5).rain)).toBeLessThan(0.1);
    expect(new Set(Array.from({ length: 200 }, (_, n) => spell(n, 5))).size).toBe(4);
    const off = skyAt(SPELL * 7.5, 5, false, false);
    expect([off.night, off.rain, off.mist, off.cloud]).toEqual([0, 0, 0, 0]);
    expect(skyAt(SPELL * 7.5, 5, true, true, { time: 0.83, weather: 'rain' })).toMatchObject({ night: 1, rain: 1 });
  });
});
