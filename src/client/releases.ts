/**
 * What's new, newest first, for people who play. Say what they'll see or can do now, in everyday words, and leave out how
 * it was done. The version shown in the corner is the first one here, and this is the only place it's written.
 */
export interface Release { version: string; date: string; name: string; notes: string[] }
export const RELEASES: Release[] = [
  {
    version: '0.32', date: '30 December 2026', name: 'Far lands',
    notes: [
      'Some lands further out are different: one industry among lakes, a busy city, or somewhere rare.',
      'Rare goods are out there to find. Keeping them coming takes work, and they sell well.',
      'Industries can be upgraded to make more, and the best upgrades need rare goods.',
    ],
  },
  {
    version: '0.31', date: '30 December 2026', name: 'Bigger ambitions',
    notes: [
      'New things now appear as you reach them. The research map shows what you can work on next, and tools turn up once you have them.',
      'Research takes longer the further along it is, and you can line up what comes next.',
      'Bridges, slopes and tunnels are now researched. Worlds you’ve already started keep them.',
      'Fast track: wide curves, and trains go half as fast again on it.',
      'Larger wagons for diesel and electric trains.',
      'Build a crane, a warehouse or a station house by bringing a place what it needs.',
      'More decorations come in packs from research, shown a pack at a time. Eleven are new.',
      'A decoration now keeps the way you turned it for the next one.',
      'Townspeople come to use them: sitting on benches, warming by the fire and looking over the stall.',
    ],
  },
  {
    version: '0.30', date: '30 December 2026', name: 'Industries and towns',
    notes: [
      'Industries now stand out on their own, away from the towns: coal pits, woods, stoneworks, farms, mines and more.',
      'They start closed, fenced off with a padlock. Bring one what it asks for and it opens.',
      'In a new world, coal comes from Sootwell Pit. Bring it some passengers to open it.',
      'Stone is new.',
      'Towns grow much further: from a hamlet to a village to a town, with terraces, shops, inns, town houses, chapels, town halls and gardens.',
      'Bring planks or stone to help a town build.',
      'Worlds you’ve already started keep their towns as they are, and grow the new way.',
    ],
  },
  {
    version: '0.29', date: '30 December 2026', name: 'News corner',
    notes: [
      'News now collects in the bottom left, with the chat: special orders, when they’re done, new houses and more. Press one to go and look.',
      'Special orders no longer pop up. They sit over the town that wants them.',
      'Copy and Remove have moved to the bottom right. Undo is still on Ctrl+Z.',
      'Trains pass over a place that has been removed and carry on with their routine.',
      'Tidied up the numbers on the building buttons.',
      'Typing in a routine card is no longer interrupted when the train moves on to its next step.',
    ],
  },
  {
    version: '0.28', date: '29 December 2026', name: 'Growing towns',
    notes: [
      'Charts now follow each good: what’s made, used, delivered and earned, over 10 minutes, an hour, 10 hours or all time.',
      'A Track use button shows how busy each piece of track is, with a colour key. V still does it too.',
      'Towns you keep supplied build new houses, and then want a little more.',
      'Now and then a town pins up a special order. Fill it for a bonus, and the town puts up something pretty.',
      'Upgrades no longer run out. Past the end of a line they carry on in smaller steps.',
      'Little lives: people walk from their houses to the platform and board your coaches, sheep graze by the farms and ducks paddle on the ponds.',
      'Buildings work: depot doors open for trains, coal chutes tip, the yard crane lifts crates, fountains flow and clock towers tell the time.',
      'Nine new decorations: street lantern, lantern string, campfire, market stall, bench and flowers, well, scarecrow, hot air balloon and picnic table.',
      'Some of the new ones take up more than one square. Press the turn key to turn them.',
      'Lamps light much more at night, and the new lanterns, campfire and stall glow in their own colours.',
    ],
  },
  {
    version: '0.27', date: '29 December 2026', name: 'Signal box',
    notes: [
      'Trains are no longer swapped for arrows when you zoom out. They’re drawn bigger instead, so you can spot them all.',
      'Zooming out, the rails now go at the same point on every graphics setting.',
      'Chain signals now unlock when you have 10 signals down, not 10 trains.',
      'Easier routine cards: every choice has a little arrow to change it, and “+ or / and” adds to a condition.',
      'A Wait card can wait for some seconds or until something happens.',
      'Conditions can ask about “here”, the station the train is at.',
      'Joining by code now works on more networks.',
    ],
  },
  {
    version: '0.26', date: '29 December 2026', name: 'Easier going',
    notes: [
      'Milestones hand over their rewards as soon as you reach them, and show what you’ve had.',
      'A clearer guide, with a checklist for getting coal and refuelling.',
      'A short lesson on signals when you get your second train.',
      'Hold Shift while laying track to keep it separate from what’s already there.',
      'The follow camera stays closer to the train.',
      'Detailed track is drawn from further out on Medium graphics and above.',
      'Grass and flowers now thin out and come back at the same zoom.',
      'A clearer train panel: what it’s doing and what you can do first, then its wagons, fuel and money.',
      'You can see your train’s wagons, fuel and money while you change its routine.',
      'Routine changes happen straight away, as soon as a card is finished. Undo still takes them back.',
      'Routines only offer places that fit: somewhere with fuel to refuel, and somewhere that can load or unload.',
      'Trains can refuel from coal or diesel left in a storage yard.',
    ],
  },
  {
    version: '0.25', date: '29 December 2026', name: 'A fresh cut of card',
    notes: [
      'New looks for houses, shops, farms, mines, factories, platforms and everything beside the track, and no two streets need look alike.',
      'New engines and wagons, with turning wheels and side rods.',
      'Track lies on grey gravel, junctions have a lever, bridges are stone arches, and gates show the order for the land beyond.',
      'New trees and rocks, with birches, bushes and the odd autumn tree. Walls and roofs have brick, boards, tiles, slate and thatch.',
      'Five more decorations: fence, fountain, statue, bandstand and clock tower.',
      'Click a train and its path is laid along the track in twisted blue string.',
      'Research Terraforming to raise, lower and level the ground, and to fill in water. Depots, substations and decorations can go on level hilltops.',
      'Stickers are now Milestones. Claim one to collect its Prestige, which pays for research.',
      'While signals are out, coloured paper on the sleepers shows each stretch.',
      'Cardboard frames show where things will go and what will be taken away.',
      'The follow camera eases along after the train, and there’s a resolution slider in the graphics settings.',
      '“load until full” and “unload until empty” now move on as soon as that good is full or gone.',
      'Fixed: the menu could turn automatic graphics down to Low.',
    ],
  },
  {
    version: '0.14', date: '29 December 2026', name: 'After dark',
    notes: [
      'Lamps light up walls, roofs and hills, and bright windows have a soft halo.',
      'Headlights tip up and down with the hills, and the nearest trains throw long shadows off trees, posts and each other.',
      'Settings, then Graphics, has a new choice for lamps and headlights, and shadows and shading go up to Ultra.',
      'Richer evenings, and a little more shape in daylight.',
    ],
  },
  {
    version: '0.13', date: '29 December 2026', name: 'Stickers and stations',
    notes: [
      'A sticker book of milestones: goods delivered, trains owned, takings, decorations and distance.',
      'Milestones give research points, and some unlock things too. A second train brings signals.',
      'Research is now a railway map. Spend points to run a line on to new engines, routine cards and upgrades.',
      'Upgrade the top speed, pull and loads of every train you own.',
      'Decorate with flowers, ferns, reeds, benches and lamps.',
      'Choose kilometres or miles in Settings.',
    ],
  },
  {
    version: '0.12', date: '29 December 2026', name: 'Up hill and down',
    notes: [
      'Hills slow trains down and burn more fuel. Going down is quicker and cheaper.',
      'Click a train to see where it is heading, laid along the track.',
      'Little worlds now play behind the main menu.',
      'Your coal stop’s stock shows while you hold Ctrl.',
      'Smaller train arrows when zoomed out, and the sides of the track have their texture.',
      'Saved worlds just say how long ago you played them.',
    ],
  },
  {
    version: '0.11', date: '29 December 2026', name: 'Come on in',
    notes: [
      'Invite friends from the menu of any world you’re playing. They join with its code or link, from their own browser.',
      'Join a friend takes a code or an address.',
      'The server is now a single file you can run, with the game inside it.',
    ],
  },
  {
    version: '0.10', date: '29 December 2026', name: 'Once each',
    notes: [
      'A new routine piece, For each, goes through a list of places, or every place that shares a name. It comes with A small fleet, in Research.',
      'Choose a card in the routine editor, or a line number, and run the routine from there.',
      'A train that has been unable to move for a minute puts up a flag.',
      'Ultra graphics, which keeps fine detail much further away. Trains turn into slightly smaller arrows when zoomed well out.',
      'Hold Ctrl to see what’s waiting in the towns.',
      'Removing things shows the coins you get back.',
      'Coming back to the game after looking elsewhere goes straight to how things are now.',
      'Fixed train headlights pointing the wrong way after zooming. The card a train is on is now shaded green.',
    ],
  },
  {
    version: '0.9.1', date: '29 December 2026', name: 'Busy tables',
    notes: ['Big maps with lots of towns and trains run faster.'],
  },
  {
    version: '0.9', date: '29 December 2026', name: 'Meadows',
    notes: [
      'Grass, flowers, ferns, reeds and clover cover the open ground and sway in the wind. Fallen leaves and pebbles lie about.',
      'The ground is made of many papers: patches of different greens, forest floors, sandy shores, stony ground and worn earth round towns.',
      'New steam clouds, splashes on water when it rains, and leaves blowing off the trees.',
      'Settings, then Graphics, has a choice for how many flowers and grass to draw.',
    ],
  },
  {
    version: '0.8', date: '29 December 2026', name: 'Your settings',
    notes: [
      'A new Graphics page in Settings: overall quality, shadows, ambient occlusion, weather effects, detail far away and more.',
      'Show the frame rate in the bottom left corner.',
      'Mist has depth: trees and roofs stand out of it, and there is a bit less of it.',
      'Towns are picked by their buildings, not the ground between them. Gates light up when you point at them.',
      'Fixed a pale square around headlights and lamps.',
      'A tidier routine editor.',
    ],
  },
  {
    version: '0.7', date: '29 December 2026', name: 'Banks of mist',
    notes: [
      'Rain stays put when you zoom or move the camera, and shows up better from far off.',
      'Mist drifts over the table in banks you can see.',
    ],
  },
  {
    version: '0.6', date: '29 December 2026', name: 'Puddle weather',
    notes: [
      'Rain is lighter, stays over the map at any zoom, splashes where it lands and leaves the paper damp for a while.',
      'No snow for now.',
      'Press ` for the cheat card: money, unlocks, the time of day and the weather.',
      'Fixed grass that looked stretched into streaks.',
    ],
  },
  {
    version: '0.5', date: '29 December 2026', name: 'A living table',
    notes: [
      'Days turn into nights. Windows and station lamps light up, and trains have headlights.',
      'The weather changes: clouds, rain and mist.',
      'Trees and grass stir in the wind, steam bends with it, and cloud shadows drift over the table.',
      'Five new pieces of music, two of them for the night.',
      'Day and night, weather, cloud shadows and wind can each be turned off under Picture in the settings.',
      'Big worlds with lots of trains run a little faster.',
    ],
  },
  {
    version: '0.4', date: '29 December 2026', name: 'Same name, any door',
    notes: [
      'Give your depots, sidings, yards and fuel stops the same name, and “Go to” picks the nearest free one. If they’re all taken, the train waits.',
      'A routine card fills up while the train loads, unloads, waits or refuels.',
      'Questions such as “If” show a tick while the answer is yes, and an empty ring while it’s no.',
      'Fuel stops show how much they have left.',
      'Whatever you point at lights up, so you know what you’ll pick.',
      'Flags at the gates hang from a string, and the grass no longer has odd lines across it.',
    ],
  },
  {
    version: '0.3', date: '29 December 2026', name: 'Finding another way',
    notes: [
      'Trains stuck at a signal look for another way round. Put a chain signal just before the track splits so they can still choose.',
      'Trains worry less about traffic that’s far away, because it has often gone by the time they get there.',
      'Big worlds with lots of trains run faster.',
      'Stop now stops a train right away.',
      'Your trains are in a table you can search, sort and filter.',
      'Keep routines in a library, with folders, and copy a routine from another train.',
      'Gates have names of their own.',
      'Picking a place for a routine lights it up on the table.',
      'The remove tool shows exactly what will go, down to a single signal.',
      'You buy trains one at a time.',
      'A waiting train says which train is in its way.',
      'Hills have solid sides, ponds sit in the paper properly, and signal arrows are smaller and easier to read.',
      'Fixed picking up new cards in Research.',
      'Click the version in the corner to read these notes.',
    ],
  },
  {
    version: '0.2', date: '29 December 2026', name: 'Always forwards',
    notes: [
      'Trains only go forwards. Give a line a loop at each end so they can come back.',
      'Signals make track one way, and show you which way before you place them. Put one on both sides to keep it two way.',
      'A big new routine editor, with a short lesson the first time you open it.',
      'New routine cards are picked up on the Research screen once you’ve earned them.',
      'R turns what you’re building, and Shift+R turns it back.',
      'Your first train is free if you’ve spent all your money.',
      'Towns no longer ask for things they make themselves.',
    ],
  },
  {
    version: '0.1', date: '29 December 2026', name: 'First journey',
    notes: [
      'Lay track across a kitchen table, give each train a routine, and earn new sheets of paper to build on.',
      'Steam, diesel and electric trains, and goods to carry between towns.',
      'Play on your own, or with friends on a shared table.',
    ],
  },
];
export const VERSION = RELEASES[0].version;
