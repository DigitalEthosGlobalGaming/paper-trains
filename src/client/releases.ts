/**
 * What's new, newest first, for people who play. Say what they'll see or can do now, in everyday words, and leave out how
 * it was done. The version shown in the corner is the first one here, and this is the only place it's written.
 */
export interface Release { version: string; date: string; name: string; notes: string[] }
export const RELEASES: Release[] = [
  {
    version: '0.5', date: '29 December 2026', name: 'A living table',
    notes: [
      'Days turn into nights. Windows and station lamps light up, and trains have headlights.',
      'The weather changes: clouds, rain, mist and sometimes snow.',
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
