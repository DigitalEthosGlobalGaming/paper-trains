/**
 * Everything a player earns: milestones, Prestige and the research map. All the numbers to tune are here.
 *
 * Reaching a milestone hands over its rewards at once: the pieces that keep a railway moving, and Prestige. Prestige is spent on research: engines, cards for routines, and upgrades that every train of the player's gets.
 * Research takes a while. In the code, Prestige is `points`.
 */
import { GOOD_IDS, GOODS, type GoodId } from './data.ts';

// ---- Milestones

/** How much the delivery milestones ask for, level by level: 100, 500, 600, 1,100, 1,700, 2,800 and so on. */
export function scale(level: number): number {
  let a = 100, b = 500;
  for (let i = 1; i < level; i++) [a, b] = [b, a + b];
  return Math.round(a);
}
/** Levels of each delivery milestone. */
export const DELIVER_LEVELS = 8;
/** Prestige for reaching a level of a delivery milestone. */
export const deliverPoints = (level: number) => level + 1;

/** One step: how much it needs, the Prestige it gives, and what it unlocks. */
type Step = [need: number, points: number, unlocks?: string[]];
export type Goal = 'deliver' | 'first' | 'kinds' | 'trains' | 'earn' | 'decor' | 'distance' | 'signals';
export interface Family { id: string; name: string; goal: Goal; good?: GoodId; steps: Step[] }

/** What delivering a good unlocks on the way, by level. */
const ALSO: Partial<Record<GoodId, Record<number, string[]>>> = { passengers: { 1: ['if'] } };

export const FAMILIES: Family[] = [
  { id: 'first', name: 'First delivery', goal: 'first', steps: [[1, 1]] },
  { id: 'kinds', name: 'Mixed goods', goal: 'kinds', steps: [[2, 1, ['fuel']], [4, 3, ['yard']], [6, 4], [9, 6], [12, 8]] },
  { id: 'trains', name: 'A growing fleet', goal: 'trains', steps: [[2, 1, ['block']], [3, 2, ['siding', 'copy', 'each']], [5, 2, ['when']], [10, 4], [20, 6], [30, 8, ['priority']]] },
  { id: 'signals', name: 'Signal box', goal: 'signals', steps: [[10, 2, ['chain']]] },
  { id: 'earn', name: 'Takings', goal: 'earn', steps: [[200, 2], [500, 3], [1000, 4], [2000, 5], [4000, 6], [8000, 8]] },
  { id: 'decor', name: 'Pretty as a picture', goal: 'decor', steps: [[5, 1], [15, 2], [30, 3], [60, 4], [120, 6]] },
  /** In kilometres. */
  { id: 'distance', name: 'Far and wide', goal: 'distance', steps: [[10, 1], [50, 2], [150, 3], [400, 5], [1000, 7], [2500, 9]] },
  ...GOOD_IDS.map((g): Family => ({ id: g, name: GOODS[g].name, goal: 'deliver', good: g, steps: Array.from({ length: DELIVER_LEVELS }, (_, i): Step => [scale(i + 1), deliverPoints(i + 1), ALSO[g]?.[i + 1]]) })),
];

export interface Milestone { id: string; family: Family; level: number; need: number; points: number; unlocks: string[] }
export const MILESTONES: Milestone[] = FAMILIES.flatMap(f => f.steps.map(([need, points, unlocks = []], i) => ({ id: `${f.id}:${i + 1}`, family: f, level: i + 1, need, points, unlocks })));
export const MILESTONE: Record<string, Milestone> = Object.fromEntries(MILESTONES.map(m => [m.id, m]));

/** A square of the table, in kilometres. */
export const SQUARE_KM = 0.1;

/** How much of a milestone's need a player has so far. */
export interface Tally { got: Partial<Record<GoodId, number>>; trains: number; earning: number; decor: number; /** Signals standing. */ signals: number; /** Squares that goods have been carried. */ far: number }
export function reached(m: Milestone, t: Tally): number {
  switch (m.family.goal) {
    case 'deliver': return t.got[m.family.good!] ?? 0;
    case 'first': return GOOD_IDS.some(g => t.got[g]) ? 1 : 0;
    case 'kinds': return GOOD_IDS.filter(g => t.got[g]).length;
    case 'trains': return t.trains;
    case 'earn': return t.earning;
    case 'decor': return t.decor;
    case 'signals': return t.signals;
    case 'distance': return t.far * SQUARE_KM;
  }
}
/** Money a minute, over the last five whole minutes. The newest number is the minute still going, so it's left out. */
export const earning = (income: number[]) => (income.length > 5 ? income.slice(-6, -1).reduce((a, b) => a + b, 0) / 5 : 0);

/** Kilometres in the unit a player likes. */
export const inUnit = (km: number, miles: boolean) => (miles ? km * 0.621371 : km);
export function needText(m: Milestone, miles = false): string {
  const n = m.need.toLocaleString('en');
  switch (m.family.goal) {
    case 'deliver': return `Deliver ${n} ${GOODS[m.family.good!].name.toLowerCase()}`;
    case 'first': return 'Make your first delivery';
    case 'kinds': return `Deliver ${n} kinds of goods`;
    case 'trains': return `Have ${n} trains`;
    case 'earn': return `Earn ${n} a minute, over 5 minutes`;
    case 'decor': return `Place ${n} decorations`;
    case 'signals': return `Place ${n} signals`;
    case 'distance': return `Carry goods ${Math.round(inUnit(m.need, miles)).toLocaleString('en')} ${miles ? 'miles' : 'km'}`;
  }
}

// ---- Research

export type Upgrade = 'speed' | 'accel' | 'load';
export interface UpgradeLine { name: string; does: string; /** How much each level adds. */ by: number; first: number; /** What each level's price is multiplied by. */ dearer: number; levels: number; picture: string }
export const UPGRADES: Record<Upgrade, UpgradeLine> = {
  speed: { name: 'Top speed', does: 'Every train goes 5% faster.', by: 0.05, first: 2, dearer: 1.5, levels: 10, picture: 'arrow' },
  accel: { name: 'Pulling away', does: 'Every train gets up to speed 10% sooner.', by: 0.1, first: 2, dearer: 1.5, levels: 8, picture: 'steam1' },
  load: { name: 'Bigger loads', does: 'Every wagon holds 10% more.', by: 0.1, first: 3, dearer: 1.5, levels: 8, picture: 'hopper' },
};
export const upgradeCost = (u: Upgrade, level: number) => Math.round(UPGRADES[u].first * UPGRADES[u].dearer ** (level - 1));
/** How many levels of an upgrade are among the things a player has. */
export function levelOf(has: readonly string[], u: Upgrade) {
  let n = 0;
  while (has.includes(`${u}${n + 1}`)) n++;
  return n;
}
/**
 * A line that runs out carries on for ever in smaller steps: the first is half a usual one and each after it nine tenths
 * of the last, so that all of them together never add more than five usual steps. Each costs a quarter more than the last.
 */
export const ENDLESS = { first: 0.5, fade: 0.9, dearer: 1.25 };
/** What the first `n` steps of an upgrade add up to. */
export function gain(u: Upgrade, n: number) {
  const { by, levels } = UPGRADES[u], over = Math.max(0, n - levels);
  return by * Math.min(n, levels) + (by * ENDLESS.first * (1 - ENDLESS.fade ** over)) / (1 - ENDLESS.fade);
}
/** What the upgrades multiply a train's speed, pull or wagons by. */
export const boost = (has: readonly string[], u: Upgrade) => 1 + gain(u, levelOf(has, u));

/** A card for routines. */
export interface Card { name: string; does: string; looks: string }

export type LineId = 'engines' | 'cards' | 'land' | 'works' | 'stations' | 'decor' | 'industry' | Upgrade;
export const LINES: Record<LineId, { name: string; colour: string }> = {
  engines: { name: 'Engines', colour: '#a34d2a' },
  speed: { name: 'Top speed', colour: '#3f6f80' },
  accel: { name: 'Pulling away', colour: '#c98f2e' },
  load: { name: 'Bigger loads', colour: '#54793d' },
  cards: { name: 'Routine cards', colour: '#6c4b93' },
  land: { name: 'The land', colour: '#8a5a3a' },
  works: { name: 'Workshop', colour: '#4a5568' },
  stations: { name: 'Stations', colour: '#b0552f' },
  decor: { name: 'Decorations', colour: '#8c4f6b' },
  industry: { name: 'Industry', colour: '#6b6f2a' },
};
// ---- Station upgrades

export type StationUpgrade = 'crane' | 'store' | 'hall' | 'grand' | 'machinery' | 'masterworks';
/** Research unlocks them. Each is then built at a town by bringing it what's on the bill. */
export const STATION_UPGRADES: Record<StationUpgrade, { name: string; does: string; /** At a town, or at an industry. */ at: 'town' | 'site'; after?: StationUpgrade; bill: Partial<Record<GoodId, number>> }> = {
  crane: { at: 'town', name: 'Crane', does: 'Trains load and unload there twice as fast.', bill: { planks: 30, stone: 20, tools: 10 } },
  store: { at: 'town', name: 'Warehouse', does: 'The town holds twice as much, both waiting and wanted.', bill: { planks: 30, stone: 30 } },
  hall: { at: 'town', name: 'Station house', does: 'Everything delivered there pays a quarter more.', bill: { stone: 40, planks: 30, furniture: 15 } },
  grand: { at: 'town', after: 'hall', name: 'Grand station', does: 'Everything delivered there pays half as much again.', bill: { stone: 60, gold: 15, silk: 15 } },
  machinery: { at: 'site', name: 'Machinery', does: 'The industry makes half as much again.', bill: { planks: 40, stone: 30, tools: 10 } },
  masterworks: { at: 'site', after: 'machinery', name: 'Masterworks', does: 'The industry makes twice what it first did.', bill: { tools: 20, gold: 10, crystal: 15 } },
};
export const billText = (u: StationUpgrade) => Object.entries(STATION_UPGRADES[u].bill).map(([g, n]) => `${n} ${GOODS[g as GoodId].name.toLowerCase()}`).join(', ');
/** Trains on fast track, and how much more a larger wagon holds. */
export const FAST = 1.5, BIG = 1.6;
/** Whether a pack of decorations can be placed yet. */
export const packOpen = (world: { has(id: string): boolean }, pack: string) => pack === 'starter' || world.has(`pack_${pack}`);

/** A station on the research map. `x` counts stops along the map and `y` lines down it. */
export interface Station { id: string; line: LineId; name: string; does: string; cost: number; needs: string[]; gives: string[]; picture: string; x: number; y: number; card?: Card }
const engine = (id: string, name: string, does: string, cost: number, needs: string[], x: number, y: number, gives = [id]): Station => ({ id, line: 'engines', name, does, cost, needs, gives, picture: id, x, y });
const card = (id: string, cost: number, needs: string[], x: number, y: number, c: Card, gives = [id]): Station => ({ id, line: 'cards', name: c.name, does: c.does, cost, needs, gives, picture: 'routine', x, y, card: c });
const track = (u: Upgrade, y: number): Station[] => Array.from({ length: UPGRADES[u].levels }, (_, i) => ({ id: `${u}${i + 1}`, line: u, name: `${UPGRADES[u].name} ${i + 1}`, does: UPGRADES[u].does, cost: upgradeCost(u, i + 1), needs: i ? [`${u}${i}`] : [], gives: [`${u}${i + 1}`], picture: UPGRADES[u].picture, x: i + 1, y }));

/** A step past the end of an upgrade line, made when it's asked for. */
function further(u: Upgrade, level: number): Station {
  const line = UPGRADES[u], over = level - line.levels, step = Math.round((gain(u, level) - gain(u, level - 1)) * 1000) / 10;
  const does = line.does.replace(/\d+%/, step >= 0.1 ? `${step}%` : 'a tiny bit');
  return { id: `${u}${level}`, line: u, name: `${line.name} ${level}`, does, cost: Math.round(upgradeCost(u, line.levels) * ENDLESS.dearer ** over), needs: [`${u}${level - 1}`], gives: [`${u}${level}`], picture: line.picture, x: line.levels + 1, y: ['speed', 'accel', 'load'].indexOf(u) + 1 };
}

function land(id: string, name: string, does: string, cost: number, needs: string[], x: number, picture: string): Station {
  return { id, line: 'land', name, does, cost, needs, gives: [id], picture, x, y: 5 };
}
export const STATIONS: Station[] = [
  engine('steam2', 'Big steam', 'Faster than the little one, and pulls 7 wagons.', 4, [], 1, 0),
  engine('diesel', 'Diesel', 'Fast, and goes a long way on a tank. Burns diesel.', 12, ['steam2'], 3, 0),
  engine('diesel2', 'Heavy diesel', 'Pulls 11 wagons.', 14, ['diesel'], 5, 0),
  /** Where two lines meet. */
  engine('electric', 'Electric', 'The fastest, on wires fed by a power station. Comes with wires and substations.', 30, ['diesel', 'speed4'], 7, 0, ['electric', 'wire', 'substation']),
  ...track('speed', 1),
  ...track('accel', 2),
  ...track('load', 3),
  card('waypoint', 2, [], 1, 4, { name: 'Through', does: 'Sends a train by way of a waypoint without stopping. Waypoints come with it.', looks: "through('Waypoint 1')" }),
  card('closest', 3, ['waypoint'], 2, 4, { name: 'The closest', does: 'Goes to the nearest place for something, without you naming it.', looks: "go(closest('coal'))" }),
  card('most', 5, ['closest'], 3, 4, { name: 'Most waiting, most wanted', does: 'Goes wherever there’s most to pick up, or wherever it’s needed most.', looks: "go(most_waiting('coal'))" }),
  card('let', 6, ['most'], 4, 4, { name: 'Remember and While', does: 'Keeps a place by name for later, and goes round cards for as long as something is true.', looks: "let place = closest('coal')" }, ['let', 'while']),
  land('bridges', 'Bridges', 'Carry track over water and over other lines.', 2, [], 1, 'bridge'),
  land('slopes', 'Slopes', 'Track can climb and come down.', 3, ['bridges'], 2, 'terraform'),
  land('tunnels', 'Tunnels', 'Take track through hills.', 5, ['slopes'], 3, 'tunnel'),
  land('terraform', 'Terraforming', 'Raise, lower and level the ground.', 15, ['tunnels'], 4, 'terraform'),
  { id: 'fasttrack', line: 'works', name: 'Fast track', does: 'Smooth track with wide curves. Trains go half as fast again on it.', cost: 16, needs: ['diesel'], gives: ['fasttrack'], picture: 'track', x: 4, y: 6 },
  { id: 'bigwagons', line: 'works', name: 'Larger wagons', does: 'Diesel and electric trains can pull wagons that hold much more.', cost: 20, needs: ['diesel'], gives: ['bigwagons'], picture: 'hopper', x: 6, y: 6 },
  ...(['crane', 'store', 'hall'] as const).map((u, i): Station => ({ id: u, line: 'stations', name: STATION_UPGRADES[u].name, does: `${STATION_UPGRADES[u].does} Build it at a town with ${billText(u)}.`, cost: [6, 9, 14][i], needs: i ? [(['crane', 'store'] as const)[i - 1]] : [], gives: [u], picture: 'platform', x: i + 1, y: 7 })),
  { id: 'grand', line: 'stations', name: STATION_UPGRADES.grand.name, does: `${STATION_UPGRADES.grand.does} Build it where there’s a station house, with ${billText('grand')}.`, cost: 20, needs: ['hall'], gives: ['grand'], picture: 'platform', x: 4, y: 7 },
  ...(['machinery', 'masterworks'] as const).map((u, i): Station => ({ id: u, line: 'industry', name: STATION_UPGRADES[u].name, does: `${STATION_UPGRADES[u].does} Build it at an industry with ${billText(u)}.`, cost: [8, 22][i], needs: i ? ['machinery'] : [], gives: [u], picture: 'parts', x: i + 1, y: 9 })),
  /** Each pack hangs off a different part of the map. */
  ...([['garden', 'Garden pack', 'bridges'], ['square', 'Town square pack', 'waypoint'], ['evening', 'Evening pack', 'speed2'], ['fair', 'Fair pack', 'load2'], ['country', 'Country pack', 'steam2']] as const)
    .map(([p, name, need], i): Station => ({ id: `pack_${p}`, line: 'decor', name, does: 'Five more decorations.', cost: 3 + i, needs: [need], gives: [`pack_${p}`], picture: 'decor', x: i + 1, y: 8 })),
];
export const STATION: Record<string, Station> = Object.fromEntries(STATIONS.map(s => [s.id, s]));
/** The station of that name, including the ones past the end of a line. */
export function station(id: string): Station | undefined {
  if (Object.hasOwn(STATION, id)) return STATION[id];
  const m = /^(speed|accel|load)([1-9]\d{0,3})$/.exec(id);
  return m && Number(m[2]) > UPGRADES[m[1] as Upgrade].levels ? further(m[1] as Upgrade, Number(m[2])) : undefined;
}
/** The stations to show: all the fixed ones, and the next step past the end of each upgrade line. */
export const shown = (has: readonly string[]): Station[] => [...STATIONS, ...(Object.keys(UPGRADES) as Upgrade[]).map(u => further(u, Math.max(UPGRADES[u].levels, levelOf(has, u)) + 1))];
export const owns = (has: readonly string[], s: Station) => s.gives.every(g => has.includes(g));
/**
 * How long research takes, in seconds of the game, for each Prestige it costs, and how much longer for each station that
 * had to be reached before it. One thing is researched at a time, and more can wait their turn.
 */
export const SECONDS_PER_PRESTIGE = 45;
export const FURTHER = 0.5;
export const LONGEST_RESEARCH = 2 * 60 * 60;
export const QUEUE_MOST = 5;
function depth(s: Station): number {
  const m = /^(speed|accel|load)(\d+)$/.exec(s.id);
  return m ? Number(m[2]) - 1 : Math.max(0, ...s.needs.map(n => 1 + depth(station(n)!)));
}
export const researchSeconds = (s: Station) => Math.min(LONGEST_RESEARCH, Math.round(s.cost * SECONDS_PER_PRESTIGE * (1 + FURTHER * depth(s))));
/** What a player is researching, and the times on the world's clock it began and will be done. */
export interface Researching { what: string; from: number; till: number }
/** Whether the stations before it have been reached. */
export const open = (has: readonly string[], s: Station) => s.needs.every(n => owns(has, station(n)!));

// ---- Locks

/** How to get each thing that isn't there from the start. */
export const LOCKS: Record<string, string> = Object.fromEntries([
  ...MILESTONES.flatMap(m => m.unlocks.map(u => [u, needText(m)])),
  // Said in full, since a new player has no way to guess which two they can get.
  ['fuel', 'Deliver 2 kinds of goods, such as passengers and mail,'],
  ...STATIONS.flatMap(s => s.gives.map(g => [g, `Research ${s.name}`])),
]);
/** Every lock there is, for cheats, tests and tools. Upgrades aren't among them. */
export const EVERYTHING = [...new Set([...MILESTONES.flatMap(m => m.unlocks), ...STATIONS.filter(s => !(s.line in UPGRADES)).flatMap(s => s.gives)])];
/** Short names for what a milestone hands over. */
export const UNLOCKS: Record<string, string> = { fuel: 'Coal stop', block: 'Block signals', if: 'If card', siding: 'Sidings', copy: 'Copying routines', each: 'For each card', when: 'Whenever card', chain: 'Chain signals', priority: 'Priority signals', yard: 'Storage yards' };
export const rewardText = (m: Milestone) => [...m.unlocks.map(u => UNLOCKS[u] ?? u), m.points ? `${m.points} Prestige` : ''].filter(Boolean).join(', ');

/** What the milestones of older saves had unlocked, so that nobody loses anything. */
export const OLD_UNLOCKS: Record<string, string[]> = {
  first: ['fuel'], pass100: ['block'], coal100: ['if'], trains3: ['siding', 'copy', 'each'], logs200: ['steam2'], planks200: ['when', 'waypoint'],
  trains10: ['chain', 'closest'], grain500: ['yard'], bread500: ['most'], steel1000: ['diesel', 'let', 'while'], trains30: ['priority'], diesel1000: ['diesel2'], parts1000: ['electric', 'wire', 'substation'],
};
