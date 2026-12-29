/** Every number and name that shapes the game. Times are seconds, distances are grid squares. */

export type GoodId =
  | 'passengers' | 'mail' | 'coal' | 'logs' | 'planks' | 'grain' | 'flour' | 'bread'
  | 'ore' | 'steel' | 'furniture' | 'tools' | 'oil' | 'diesel' | 'parts';
export type WagonId = 'coach' | 'mailvan' | 'hopper' | 'flat' | 'boxcar' | 'tanker';
export type EngineId = 'steam1' | 'steam2' | 'diesel' | 'diesel2' | 'electric';
export type SignalKind = 'block' | 'chain' | 'priority';
export type StopKind = 'platform' | 'gate' | 'depot' | 'fuel' | 'siding' | 'yard' | 'waypoint' | 'substation';

export interface Good {
  name: string;
  wagon: WagonId;
  /** Money for one, for each 10 squares it travels. */
  value: number;
  /** Seconds over a brisk trip before the freshness bonus is gone. */
  keeps: number;
  colour: string;
}
export const GOODS: Record<GoodId, Good> = {
  passengers: { name: 'Passengers', wagon: 'coach', value: 0.66, keeps: 50, colour: '#d29a36' },
  mail: { name: 'Mail', wagon: 'mailvan', value: 0.78, keeps: 60, colour: '#efe7d4' },
  coal: { name: 'Coal', wagon: 'hopper', value: 0.54, keeps: 200, colour: '#1e1a22' },
  logs: { name: 'Logs', wagon: 'flat', value: 0.57, keeps: 200, colour: '#94704b' },
  planks: { name: 'Planks', wagon: 'flat', value: 0.84, keeps: 200, colour: '#cbb08b' },
  grain: { name: 'Grain', wagon: 'hopper', value: 0.6, keeps: 160, colour: '#e0b34e' },
  flour: { name: 'Flour', wagon: 'boxcar', value: 0.9, keeps: 180, colour: '#ddd2ba' },
  bread: { name: 'Bread', wagon: 'boxcar', value: 1.38, keeps: 60, colour: '#b9803f' },
  ore: { name: 'Iron ore', wagon: 'hopper', value: 0.6, keeps: 240, colour: '#8c5236' },
  steel: { name: 'Steel', wagon: 'flat', value: 1.32, keeps: 240, colour: '#aab0b6' },
  furniture: { name: 'Furniture', wagon: 'boxcar', value: 1.56, keeps: 200, colour: '#a34d2a' },
  tools: { name: 'Tools', wagon: 'boxcar', value: 1.8, keeps: 220, colour: '#435a7c' },
  oil: { name: 'Crude oil', wagon: 'tanker', value: 0.78, keeps: 240, colour: '#1e1a22' },
  diesel: { name: 'Diesel', wagon: 'tanker', value: 1.32, keeps: 240, colour: '#d29a36' },
  parts: { name: 'Machine parts', wagon: 'boxcar', value: 2.52, keeps: 240, colour: '#85878a' },
};
export const GOOD_IDS = Object.keys(GOODS) as GoodId[];

export interface Wagon { name: string; cost: number; holds: number }
export const WAGONS: Record<WagonId, Wagon> = {
  coach: { name: 'Coach', cost: 40, holds: 10 },
  mailvan: { name: 'Mail van', cost: 40, holds: 10 },
  hopper: { name: 'Hopper', cost: 35, holds: 12 },
  flat: { name: 'Flat wagon', cost: 35, holds: 12 },
  boxcar: { name: 'Boxcar', cost: 50, holds: 10 },
  tanker: { name: 'Tanker', cost: 60, holds: 12 },
};
export const WAGON_IDS = Object.keys(WAGONS) as WagonId[];
export const goodsFor = (w: WagonId) => GOOD_IDS.filter(g => GOODS[g].wagon === w);

export interface Engine {
  name: string;
  cost: number;
  /** Squares a second. */
  speed: number;
  pulls: number;
  accel: number;
  fuel: 'coal' | 'diesel' | 'wire';
  /** Squares on a full tank. */
  range: number;
  /** Units of coal or diesel in a full tank. */
  tank: number;
  /** Money a minute while on the track. */
  upkeep: number;
}
export const ENGINES: Record<EngineId, Engine> = {
  steam1: { name: 'Little steam', cost: 180, speed: 3, pulls: 4, accel: 1.3, fuel: 'coal', range: 900, tank: 10, upkeep: 4 },
  steam2: { name: 'Big steam', cost: 600, speed: 4.4, pulls: 7, accel: 1.5, fuel: 'coal', range: 1000, tank: 16, upkeep: 10 },
  diesel: { name: 'Diesel', cost: 1500, speed: 6.4, pulls: 8, accel: 2.1, fuel: 'diesel', range: 1800, tank: 16, upkeep: 22 },
  diesel2: { name: 'Heavy diesel', cost: 2200, speed: 4.8, pulls: 11, accel: 1.9, fuel: 'diesel', range: 1800, tank: 24, upkeep: 30 },
  electric: { name: 'Electric', cost: 4000, speed: 8.6, pulls: 11, accel: 2.6, fuel: 'wire', range: 1, tank: 0, upkeep: 45 },
};
export const ENGINE_IDS = Object.keys(ENGINES) as EngineId[];
export const BRAKE = 2.4;
export const MAX_WAGONS = 11;

/**
 * Towns never ask for what they make. Whatever one building makes, the others in the same town help themselves to,
 * and trains carry off the rest. People are different: every town has some, and they all want to be somewhere else.
 */
export const wantedAnyway = (g: GoodId) => g === 'passengers';

/** How a building uses what it takes in. It stops without `needs`, makes more with `boost`, and just uses up `wants`. */
export type Use = 'needs' | 'boost' | 'wants';
export interface Building {
  name: string;
  /** Good, amount a minute, and how it's used. Either list can be any length. */
  inputs: [GoodId, number, Use][];
  outputs: [GoodId, number][];
  /** Rings of sheets out from the middle before it can appear. */
  ring: number;
  /** Footprint in squares. */
  size: [number, number];
}
export type BuildingId =
  | 'houses' | 'post' | 'coalpit' | 'forester' | 'sawmill' | 'farm' | 'mill' | 'bakery' | 'ironmine' | 'steelworks'
  | 'furnitureworks' | 'toolworks' | 'derrick' | 'refinery' | 'engineworks' | 'powerstation';
export const BUILDINGS: Record<BuildingId, Building> = {
  houses: { name: 'Houses', inputs: [['passengers', 30, 'wants'], ['bread', 10, 'wants'], ['furniture', 6, 'wants'], ['mail', 7, 'wants']], outputs: [['passengers', 26]], ring: 0, size: [4, 2] },
  post: { name: 'Post office', inputs: [], outputs: [['mail', 14]], ring: 0, size: [2, 2] },
  coalpit: { name: 'Coal pit', inputs: [['tools', 3, 'boost']], outputs: [['coal', 40]], ring: 0, size: [2, 2] },
  forester: { name: 'Forester', inputs: [], outputs: [['logs', 36]], ring: 0, size: [2, 2] },
  sawmill: { name: 'Sawmill', inputs: [['logs', 36, 'needs']], outputs: [['planks', 24]], ring: 0, size: [2, 2] },
  farm: { name: 'Farm', inputs: [['tools', 3, 'boost']], outputs: [['grain', 40]], ring: 1, size: [3, 2] },
  mill: { name: 'Mill', inputs: [['grain', 36, 'needs']], outputs: [['flour', 26]], ring: 1, size: [2, 2] },
  bakery: { name: 'Bakery', inputs: [['flour', 26, 'needs']], outputs: [['bread', 26]], ring: 1, size: [2, 2] },
  ironmine: { name: 'Iron mine', inputs: [['tools', 3, 'boost']], outputs: [['ore', 40]], ring: 1, size: [2, 2] },
  steelworks: { name: 'Steelworks', inputs: [['ore', 30, 'needs'], ['coal', 20, 'needs']], outputs: [['steel', 26]], ring: 1, size: [3, 2] },
  furnitureworks: { name: 'Furniture works', inputs: [['planks', 24, 'needs']], outputs: [['furniture', 16]], ring: 1, size: [2, 2] },
  toolworks: { name: 'Toolworks', inputs: [['steel', 16, 'needs'], ['planks', 10, 'needs']], outputs: [['tools', 16]], ring: 2, size: [2, 2] },
  derrick: { name: 'Oil derrick', inputs: [], outputs: [['oil', 40]], ring: 2, size: [2, 2] },
  refinery: { name: 'Refinery', inputs: [['oil', 36, 'needs']], outputs: [['diesel', 28]], ring: 2, size: [3, 2] },
  engineworks: { name: 'Engine works', inputs: [['steel', 16, 'needs'], ['tools', 10, 'needs']], outputs: [['parts', 14]], ring: 2, size: [3, 2] },
  powerstation: { name: 'Power station', inputs: [['coal', 30, 'needs'], ['parts', 3, 'boost']], outputs: [], ring: 2, size: [3, 2] },
};
export const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];

export const TOWN = {
  /** Minutes of demand a shelf holds. */
  shelf: 2,
  /** Minutes of production that can wait at a platform. */
  waiting: 4,
  boost: 1.5,
  /** Whether what a town wants grows as it's kept supplied. The design leaves this open, so it's off. */
  growth: 0,
};
export const PAY = {
  /** Most a fast trip is multiplied by. */
  fresh: 1.5,
  /** Speed, in squares a second, of a trip that just keeps the whole bonus. */
  brisk: 2.2,
  refund: 0.75,
  rescue: 25,
};
export const TRACK = {
  /** Money for each square. */
  flat: 8, forest: 11, rock: 16, water: 34,
  /** For each square in the air, plus this much for each step up. */
  bridge: 20, step: 3,
  tunnel: 45,
  wire: 6,
  /** Steps of height a train needs to pass under something. */
  clear: 3,
  top: 6,
};
export const COSTS = {
  signal: { block: 15, chain: 25, priority: 35 } as Record<SignalKind, number>,
  depot: 100, fuel: 120, siding: 20, yard: 150, waypoint: 10, substation: 500,
};
export const FUEL_STOP = { holds: 60, first: 60 };
export const YARD = { holds: 240 };
export const SUBSTATION = { reach: 40 };
export const START_MONEY = 40 * TRACK.flat + ENGINES.steam1.cost + 4 * WAGONS.coach.cost + COSTS.depot + 40;

export const SHEET = {
  size: 64,
  price: 700,
  order: 80,
  /** How much dearer each opened sheet makes the rest. */
  dearer: 1.15,
  bigger: 1.1,
};
/** Seconds a train takes to move one unit of cargo per wagon, and to fill a tank. */
export const LOAD = { unit: 0.22, tick: 0.5, refuel: 3 };
/** Seconds a train takes to make up its mind. Path searches run on other threads during it. */
export const THINK = 0.2;

/** The first four are the design's. The rest are for bigger tables, and past twelve players colours are shared. */
export const LIVERIES = ['#d29a36', '#a34d2a', '#5c7b8a', '#8a60b6', '#5f8f4e', '#c96f8c', '#e8e0cc', '#3f4f9e', '#8a5a3a', '#4fa59a', '#d9703a', '#6b6f78'];
export const LIVERY_NAMES = ['Mustard', 'Brick red', 'Teal', 'Violet', 'Green', 'Pink', 'Cream', 'Blue', 'Brown', 'Sea green', 'Orange', 'Grey'];

/** What a player can earn. `need` is an amount of a good delivered, a number of trains running, or a first delivery. */
export interface Milestone { id: string; name: string; need: { good?: GoodId; trains?: number; first?: true; n: number }; unlocks: string[]; gives: string }
export const MILESTONES: Milestone[] = [
  { id: 'first', name: 'First delivery', need: { first: true, n: 1 }, unlocks: ['fuel'], gives: 'Fuel stop' },
  { id: 'pass100', name: 'All aboard', need: { good: 'passengers', n: 100 }, unlocks: ['block'], gives: 'Block signals' },
  { id: 'coal100', name: 'Warm hands', need: { good: 'coal', n: 100 }, unlocks: ['if'], gives: 'Conditions in routines: if' },
  { id: 'trains3', name: 'A small fleet', need: { trains: 3, n: 3 }, unlocks: ['siding', 'copy'], gives: 'Waiting sidings, and copying routines' },
  { id: 'logs200', name: 'Timber!', need: { good: 'logs', n: 200 }, unlocks: ['steam2'], gives: 'Big steam engine' },
  { id: 'planks200', name: 'Straight and true', need: { good: 'planks', n: 200 }, unlocks: ['when', 'waypoint'], gives: 'when overrides, and waypoints' },
  { id: 'trains10', name: 'Busy lines', need: { trains: 10, n: 10 }, unlocks: ['chain', 'closest'], gives: 'Chain signals, and closest()' },
  { id: 'grain500', name: 'Good harvest', need: { good: 'grain', n: 500 }, unlocks: ['yard'], gives: 'Storage yards' },
  { id: 'bread500', name: 'Daily bread', need: { good: 'bread', n: 500 }, unlocks: ['most'], gives: 'most_wanted() and most_waiting()' },
  { id: 'steel1000', name: 'Strong stuff', need: { good: 'steel', n: 1000 }, unlocks: ['diesel', 'let', 'while'], gives: 'Diesel engines, let and while' },
  { id: 'trains30', name: 'Rush hour', need: { trains: 30, n: 30 }, unlocks: ['priority'], gives: 'Priority signals' },
  { id: 'diesel1000', name: 'Black and gold', need: { good: 'diesel', n: 1000 }, unlocks: ['diesel2'], gives: 'Heavy diesel' },
  { id: 'parts1000', name: 'Clockwork', need: { good: 'parts', n: 1000 }, unlocks: ['electric', 'wire', 'substation'], gives: 'Electric engines, wires and substations' },
];
/** Which milestone unlocks each thing. Anything not listed is open from the start. */
export const LOCKS: Record<string, Milestone> = Object.fromEntries(MILESTONES.flatMap(m => m.unlocks.map(u => [u, m])));
/** Pieces of routines. Earning one puts it on the research card, and it joins the editor once it's been picked up there. */
export interface Piece { id: string; name: string; does: string; looks: string }
export const PIECES: Piece[] = [
  { id: 'if', name: 'If and Otherwise', does: 'Does the cards inside only when something is true, such as the train being full.', looks: 'if full:' },
  { id: 'copy', name: 'Give to others', does: 'Hands one routine to as many trains as you like at once.', looks: '' },
  { id: 'when', name: 'Whenever', does: 'Drops everything the moment something becomes true, such as fuel running low, then carries on.', looks: 'when fuel < 20%:' },
  { id: 'waypoint', name: 'Through', does: 'Sends a train by way of a waypoint without stopping. Waypoints come with it.', looks: "through('Waypoint 1')" },
  { id: 'closest', name: 'The closest', does: 'Goes to the nearest place for something, without you naming it.', looks: "go(closest('coal'))" },
  { id: 'most', name: 'Most waiting, most wanted', does: 'Goes wherever there’s most to pick up, or wherever it’s needed most.', looks: "go(most_waiting('coal'))" },
  { id: 'let', name: 'Remember', does: 'Gives a place a name, so later cards can use it again.', looks: "let place = closest('coal')" },
  { id: 'while', name: 'While', does: 'Goes round the cards inside for as long as something is true.', looks: 'while not full:' },
];
export const isPiece = (id: string) => PIECES.some(p => p.id === id);
export function needText(m: Milestone) {
  if (m.need.first) return 'Make your first delivery';
  if (m.need.trains) return `Have ${m.need.n} trains running`;
  return `Deliver ${m.need.n.toLocaleString('en')} ${GOODS[m.need.good!].name.toLowerCase()}`;
}
