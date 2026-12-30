/** Every number and name that shapes the game. Times are seconds, distances are grid squares. */

export type GoodId =
  | 'passengers' | 'mail' | 'coal' | 'logs' | 'planks' | 'grain' | 'flour' | 'bread'
  | 'ore' | 'steel' | 'furniture' | 'tools' | 'oil' | 'diesel' | 'parts' | 'stone' | 'gold' | 'silk' | 'crystal';
export type WagonId = 'coach' | 'mailvan' | 'hopper' | 'flat' | 'boxcar' | 'tanker';
export type EngineId = 'steam1' | 'steam2' | 'diesel' | 'diesel2' | 'electric';
export type SignalKind = 'block' | 'chain' | 'priority';
export type StopKind = 'platform' | 'gate' | 'depot' | 'fuel' | 'siding' | 'yard' | 'waypoint' | 'substation' | 'decor';
export type DecorId = 'flowers' | 'ferns' | 'reeds' | 'bench' | 'lamp' | 'fence' | 'fountain' | 'statue' | 'bandstand' | 'clock'
  | 'lantern' | 'lanterns' | 'campfire' | 'stall' | 'seat' | 'well' | 'scarecrow' | 'balloon' | 'picnic'
  | 'birdbath' | 'arbour' | 'flag' | 'sundial' | 'brazier' | 'tent' | 'carousel' | 'cart' | 'bunting' | 'hay' | 'beehive';
/** Decorations come in packs of about five. The first is everyone's from the start. */
export const PACKS = { starter: 'Starter', garden: 'Garden', square: 'Town square', evening: 'Evening', fair: 'Fairground', country: 'Countryside' };
export type PackId = keyof typeof PACKS;
export const PACK_IDS = Object.keys(PACKS) as PackId[];
/** Things that are only there to look nice. */
/** `size` is how many squares it stands on, across and deep, when that's more than one. */
export const DECOR: Record<DecorId, { name: string; cost: number; pack: PackId; size?: [number, number] }> = {
  flowers: { name: 'Flowers', cost: 10, pack: 'starter' }, ferns: { name: 'Ferns', cost: 10, pack: 'starter' }, bench: { name: 'Bench', cost: 20, pack: 'starter' }, fence: { name: 'Fence', cost: 10, pack: 'starter' }, lamp: { name: 'Lamp', cost: 30, pack: 'starter' },
  reeds: { name: 'Reeds', cost: 10, pack: 'garden' }, birdbath: { name: 'Bird bath', cost: 30, pack: 'garden' }, seat: { name: 'Bench and flowers', cost: 40, pack: 'garden', size: [2, 1] }, fountain: { name: 'Fountain', cost: 60, pack: 'garden' }, arbour: { name: 'Rose arbour', cost: 70, pack: 'garden', size: [2, 1] },
  flag: { name: 'Flagpole', cost: 30, pack: 'square' }, sundial: { name: 'Sundial', cost: 40, pack: 'square' }, statue: { name: 'Statue', cost: 80, pack: 'square' }, bandstand: { name: 'Bandstand', cost: 100, pack: 'square' }, clock: { name: 'Clock tower', cost: 120, pack: 'square' },
  lantern: { name: 'Street lantern', cost: 40, pack: 'evening' }, brazier: { name: 'Brazier', cost: 40, pack: 'evening' }, campfire: { name: 'Campfire', cost: 50, pack: 'evening' }, lanterns: { name: 'Lantern string', cost: 80, pack: 'evening', size: [3, 1] }, tent: { name: 'Tent', cost: 90, pack: 'evening', size: [2, 2] },
  bunting: { name: 'Bunting', cost: 50, pack: 'fair', size: [3, 1] }, cart: { name: 'Sweet cart', cost: 60, pack: 'fair', size: [2, 1] }, stall: { name: 'Market stall', cost: 120, pack: 'fair', size: [2, 2] }, balloon: { name: 'Hot air balloon', cost: 250, pack: 'fair', size: [3, 3] }, carousel: { name: 'Carousel', cost: 300, pack: 'fair', size: [3, 3] },
  hay: { name: 'Hay bales', cost: 20, pack: 'country' }, scarecrow: { name: 'Scarecrow', cost: 30, pack: 'country' }, beehive: { name: 'Beehives', cost: 30, pack: 'country' }, well: { name: 'Well', cost: 70, pack: 'country' }, picnic: { name: 'Picnic table', cost: 90, pack: 'country', size: [2, 2] },
};
export const DECOR_IDS = Object.keys(DECOR) as DecorId[];
/** What a town may put up when its special order is filled. */
export const PRIZES: DecorId[] = ['flowers', 'bench', 'lamp', 'fountain', 'statue', 'bandstand', 'clock'];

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
  passengers: { name: 'Passengers', wagon: 'coach', value: 0.84, keeps: 50, colour: '#d29a36' },
  mail: { name: 'Mail', wagon: 'mailvan', value: 0.96, keeps: 60, colour: '#efe7d4' },
  coal: { name: 'Coal', wagon: 'hopper', value: 0.63, keeps: 200, colour: '#1e1a22' },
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
  stone: { name: 'Stone', wagon: 'hopper', value: 0.69, keeps: 240, colour: '#9a978c' },
  gold: { name: 'Gold', wagon: 'boxcar', value: 4.2, keeps: 260, colour: '#e3b12c' },
  silk: { name: 'Silk', wagon: 'boxcar', value: 4.5, keeps: 220, colour: '#b8477a' },
  crystal: { name: 'Crystal', wagon: 'hopper', value: 4, keeps: 260, colour: '#6fc3d6' },
};
export const GOOD_IDS = Object.keys(GOODS) as GoodId[];
/** Goods from far off, which aren't spoken of until a player has come across them. */
export const RARE: GoodId[] = ['gold', 'silk', 'crystal'];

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
  | 'furnitureworks' | 'toolworks' | 'derrick' | 'refinery' | 'engineworks' | 'powerstation' | 'cottage'
  | 'quarry' | 'terrace' | 'shop' | 'inn' | 'townhouse' | 'chapel' | 'townhall' | 'garden'
  | 'goldmine' | 'silkfarm' | 'crystalcave' | 'tenement' | 'emporium';
export const BUILDINGS: Record<BuildingId, Building> = {
  houses: { name: 'Houses', inputs: [['passengers', 30, 'wants'], ['bread', 10, 'wants'], ['furniture', 6, 'wants'], ['mail', 7, 'wants']], outputs: [['passengers', 26]], ring: 0, size: [4, 2] },
  /** Added one at a time as a town grows. Its ring keeps it out of the trades a new sheet is given. */
  cottage: { name: 'Cottage', inputs: [['passengers', 4, 'wants'], ['bread', 1, 'wants'], ['mail', 1, 'wants'], ['planks', 2, 'wants'], ['stone', 2, 'wants']], outputs: [['passengers', 4]], ring: 99, size: [2, 2] },
  // A village builds these, and a town the ones after.
  terrace: { name: 'Terrace', inputs: [['passengers', 5, 'wants'], ['bread', 1.5, 'wants'], ['furniture', 1, 'wants']], outputs: [['passengers', 5]], ring: 99, size: [2, 2] },
  shop: { name: 'Shop', inputs: [['bread', 2, 'wants'], ['furniture', 1, 'wants'], ['tools', 1, 'wants']], outputs: [['mail', 2]], ring: 99, size: [2, 2] },
  inn: { name: 'Inn', inputs: [['passengers', 4, 'wants'], ['bread', 2, 'wants']], outputs: [['passengers', 4]], ring: 99, size: [2, 2] },
  townhouse: { name: 'Town house', inputs: [['passengers', 7, 'wants'], ['bread', 2, 'wants'], ['furniture', 1.5, 'wants'], ['stone', 1, 'wants']], outputs: [['passengers', 7]], ring: 99, size: [2, 2] },
  chapel: { name: 'Chapel', inputs: [['passengers', 4, 'wants'], ['stone', 1, 'wants']], outputs: [['passengers', 3]], ring: 99, size: [2, 2] },
  townhall: { name: 'Town hall', inputs: [['mail', 4, 'wants'], ['planks', 1, 'wants'], ['stone', 1, 'wants']], outputs: [['mail', 4]], ring: 99, size: [2, 2] },
  garden: { name: 'Garden', inputs: [], outputs: [], ring: 99, size: [2, 2] },
  quarry: { name: 'Stoneworks', inputs: [['tools', 3, 'boost']], outputs: [['stone', 40]], ring: 0, size: [3, 2] },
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
  // Only found on far-off lands of their own, and they stop without a lot of looking after.
  goldmine: { name: 'Gold mine', inputs: [['passengers', 6, 'needs'], ['bread', 4, 'needs'], ['tools', 2, 'needs']], outputs: [['gold', 10]], ring: 99, size: [3, 2] },
  silkfarm: { name: 'Silk farm', inputs: [['passengers', 5, 'needs'], ['grain', 12, 'needs'], ['bread', 3, 'needs'], ['furniture', 2, 'needs']], outputs: [['silk', 10]], ring: 99, size: [3, 2] },
  crystalcave: { name: 'Crystal cave', inputs: [['passengers', 8, 'needs'], ['coal', 12, 'needs'], ['planks', 6, 'needs'], ['tools', 3, 'needs']], outputs: [['crystal', 8]], ring: 99, size: [3, 2] },
  // What a city far out is made of.
  tenement: { name: 'Tenements', inputs: [['passengers', 25, 'wants'], ['bread', 6, 'wants'], ['furniture', 3, 'wants']], outputs: [['passengers', 45]], ring: 99, size: [2, 2] },
  emporium: { name: 'Emporium', inputs: [['gold', 3, 'wants'], ['silk', 3, 'wants'], ['crystal', 2, 'wants']], outputs: [['mail', 10]], ring: 99, size: [2, 2] },
};
/** What a city far out is built of, from the middle outwards. */
export const CITY: BuildingId[] = ['emporium', 'tenement', 'tenement', 'post', 'tenement', 'tenement', 'shop', 'tenement', 'tenement', 'chapel', 'tenement', 'shop', 'tenement', 'garden', 'tenement', 'shop', 'tenement', 'garden', 'garden'];
export const RARE_SITES: BuildingId[] = ['goldmine', 'silkfarm', 'crystalcave'];
export const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];

export const TOWN = {
  /** Minutes of demand a shelf holds. */
  shelf: 2,
  /** Minutes of production that can wait at a platform. */
  waiting: 4,
  boost: 1.5,
};
/**
 * A town that's kept supplied builds a little at a time, and never loses any of it. A minute is a good one when trains
 * bring `need` goods of any kind, more for every building already added, up to `top`. What's over carries on for a while.
 * It starts as a hamlet. With enough buildings, and enough planks and stone brought to build with, it becomes a village
 * and then a town, which put up bigger things.
 */
export const GROWTH = { need: 15, each: 2, top: 60, /** Good minutes for each building, one more for every `slower` there are. */ minutes: 3, slower: 6, most: 40,
  village: { added: 6, built: 40 }, town: { added: 16, built: 150 } };
/** Goods that count towards what a town has to build with. */
export const BUILDS_WITH: GoodId[] = ['planks', 'stone'];
/** What an industry standing on its own is called, after the name of its place. */
export const SITES: Partial<Record<BuildingId, string>> = {
  coalpit: 'Pit', forester: 'Woods', sawmill: 'Sawmill', quarry: 'Quarry', farm: 'Farm', mill: 'Mill', bakery: 'Bakery', ironmine: 'Mine',
  steelworks: 'Steelworks', furnitureworks: 'Workshop', toolworks: 'Toolworks', derrick: 'Wells', refinery: 'Refinery', engineworks: 'Engineworks', powerstation: 'Power',
  goldmine: 'Diggings', silkfarm: 'Silks', crystalcave: 'Caves',
};
/**
 * What has to be brought to an industry before it opens: people to work it, and for one that works on something, some of
 * that too. Further out asks more.
 */
export function siteNeed(id: BuildingId, ring: number): Partial<Record<GoodId, number>> {
  // A rare one is a long job: a crowd to work it, and plenty to set it up with.
  if (RARE_SITES.includes(id)) return { passengers: 120, bread: 40, planks: 60, stone: 40 };
  const r = Math.max(1, ring), input = BUILDINGS[id].inputs.find(x => x[2] === 'needs')?.[0];
  return input ? { passengers: 10 + 10 * r, [input]: 20 + 10 * r } : { passengers: 30 + 20 * r };
}
/**
 * Now and then a town with track to it pins up a special order. Filling it pays a bonus on top of the usual money and puts
 * something pretty up in the town. Leaving it costs nothing. Times are in seconds.
 */
export const ORDERS = { every: 360, first: 120, lasts: 900, most: 2, sizes: [20, 30, 40], decor: 2 };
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
  flat: 6, forest: 8, rock: 12, water: 26,
  /** For each square in the air, plus this much for each step up. */
  bridge: 16, step: 2,
  tunnel: 36,
  wire: 6,
  /** More for each piece of fast track. */
  fast: 8,
  /** Steps of height a train needs to pass under something. */
  clear: 3,
  top: 6,
};
/** Shaping the ground, which costs a great deal. */
export const TERRAIN = {
  /** Money to raise or lower one square by one step, and extra to fill a square of water. */
  step: 100, fill: 250,
  /** Most squares along one side of what's shaped in one go. */
  most: 12,
};
export const COSTS = {
  signal: { block: 15, chain: 25, priority: 35 } as Record<SignalKind, number>,
  depot: 100, fuel: 120, siding: 20, yard: 150, waypoint: 10, substation: 500,
};
export const FUEL_STOP = { holds: 60, first: 60 };
export const YARD = { holds: 240 };
export const SUBSTATION = { reach: 40 };
export const START_MONEY = 90 * TRACK.flat + ENGINES.steam1.cost + 4 * WAGONS.coach.cost + COSTS.depot + 40;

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
