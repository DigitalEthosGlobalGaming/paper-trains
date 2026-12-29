import { seeded } from './material.ts';
import type { Instrument } from './instruments.ts';

/**
 * The music itself: every piece the game plays, written out. All of it was written for StrongFold.
 *
 * A bar is a line of steps separated by spaces, however many there are: eight make eighth notes in 4/4. `-`
 * holds the note before and `.` is a rest. In a tune a step is a note name such as `f#5`. In an
 * accompaniment it counts up the notes of the bar's chord from 0, its root. On drums `x` is a hit and `o` a
 * soft one.
 */
export interface Part {
  instrument: Instrument;
  level: number;
  /** -1 is far left, 1 far right. */
  pan?: number;
  /** Comes in once the match is this far along, from 0 to 1. */
  from?: number;
  /** A tune: bars for each section it plays in. */
  tune?: Record<string, string[]>;
  /** An accompaniment or a drum: one bar that follows the chords, or a few taken in turn. */
  pattern?: string | string[];
  /** The midi number that the chord's root sits at or just above. */
  root?: number;
  /** Only in these sections. A tune already says which. */
  in?: string[];
}

export interface Piece {
  name: string;
  /** When the game plays it. */
  when: string;
  bpm: number;
  beats: number;
  /** How late every second eighth falls, as a part of an eighth. */
  swing?: number;
  /** The chords of each section, one to a bar. */
  chords: Record<string, string[]>;
  /** The order the sections are played in, round and round. */
  form: string[];
  parts: Part[];
}

const bars = (text: string) => text.split('|').map(b => b.trim());

const menu: Piece = {
  name: 'The Cutting Mat',
  when: 'Main menu',
  bpm: 96,
  beats: 4,
  swing: 0.18,
  chords: {
    a: bars('C | Am | F | G | C | Am | Dm | G'),
    b: bars('F | G | Em | Am | F | G | C | G7'),
    c: bars('C | Am | F | G | C | Am | Dm | G'),
  },
  form: ['a', 'b', 'c'],
  parts: [
    { instrument: 'guitar', level: 0.37, pan: -0.3, root: 55, pattern: '0 . 2 3 1 . 2 3' },
    { instrument: 'bass', level: 0.35, root: 36, pattern: '0 - - . 2 - . .' },
    { instrument: 'shaker', level: 0.18, pan: 0.35, pattern: 'o o x o o o x o' },
    { instrument: 'block', level: 0.15, pan: 0.45, pattern: '. . . . x . . .', in: ['b', 'c'] },
    {
      instrument: 'marimba',
      level: 0.46,
      pan: 0.15,
      tune: {
        a: bars(`e5 - g5 - e5 d5 c5 - | a4 - c5 - e5 - - . | f5 - a5 - f5 e5 d5 c5 | d5 - - - g4 a4 b4 d5 |
          e5 - g5 - c6 - b5 g5 | a5 - e5 - c5 - d5 e5 | f5 - d5 - a4 - d5 f5 | g5 - - - - . . .`),
      },
    },
    {
      instrument: 'flute',
      level: 0.19,
      pan: -0.1,
      tune: {
        b: bars(`a5 - - c6 a5 - f5 - | g5 - - b5 g5 - d5 - | g5 - e5 - b4 - e5 g5 | a5 - - - e5 - - . |
          f5 - a5 - c6 - a5 f5 | g5 - b5 - d6 - b5 g5 | e6 - d6 c6 - g5 e5 - | d5 - f5 - g5 - - .`),
        c: bars(`e5 - g5 - e5 d5 c5 - | a4 - c5 - e5 - - . | f5 - a5 - f5 e5 d5 c5 | d5 - - - g4 a4 b4 d5 |
          e5 - g5 - c6 - b5 g5 | a5 - e5 - c5 - d5 e5 | f5 - d5 - a4 - b4 d5 | c5 - - - - - . .`),
      },
    },
    { instrument: 'glock', level: 0.17, pan: 0.3, root: 72, pattern: '. . . . . . 2 3', in: ['c'] },
  ],
};

const paper: Piece = {
  name: 'Paper and Paste',
  when: 'Building, before odd waves',
  bpm: 82,
  beats: 4,
  chords: {
    a: bars('G | D | Em | C | G | D | C | D'),
    b: bars('Em | Bm | C | G | Am | C | D | D7'),
    c: bars('G | D | Em | C | G | D | C | D'),
  },
  form: ['a', 'b', 'c', 'a'],
  parts: [
    { instrument: 'guitar', level: 0.37, pan: -0.25, root: 50, pattern: '0 2 3 4 5 4 3 2' },
    { instrument: 'bass', level: 0.29, root: 36, pattern: '0 - - - - - 2 -' },
    { instrument: 'strings', level: 0.11, pan: 0.25, root: 55, pattern: '1 - - - - - - -', in: ['b', 'c'] },
    { instrument: 'strings', level: 0.09, pan: -0.15, root: 55, pattern: '2 - - - - - - -', in: ['b', 'c'] },
    {
      instrument: 'flute',
      level: 0.2,
      pan: 0.1,
      tune: {
        a: bars(`b4 - - d5 g5 - - - | f#5 - - e5 d5 - - . | e5 - - g5 b4 - - - | c5 - - e5 g5 - - . |
          d5 - - b4 g5 - a5 - | a5 - f#5 - d5 - - . | e5 - - d5 c5 - e5 - | d5 - - - - - . .`),
        b: bars(`g5 - - - e5 - b4 - | f#5 - - - d5 - b4 - | e5 - g5 - c6 - - b5 | b5 - - a5 g5 - - . |
          a5 - - c6 e5 - a5 - | g5 - e5 - c5 - e5 g5 | a5 - - - f#5 - d5 - | f#5 - - - . . . .`),
      },
    },
    {
      instrument: 'glock',
      level: 0.18,
      pan: 0.35,
      root: 67,
      pattern: ['3 . . . 4 . . .', '. . 5 . . . 4 .'],
      in: ['c'],
    },
  ],
};

const tape: Piece = {
  name: 'String and Tape',
  when: 'Building, before even waves',
  bpm: 108,
  beats: 3,
  chords: {
    a: bars('Dm | Gm | C | F | Bb | Gm | A7 | Dm'),
    b: bars('F | C | Dm | Bb | F | C | A7 | A7'),
    c: bars('Dm | Gm | C | F | Bb | Gm | A7 | Dm'),
  },
  form: ['a', 'b', 'c'],
  parts: [
    { instrument: 'bass', level: 0.32, root: 36, pattern: ['0 - . . . .', '2 - . . . .'] },
    { instrument: 'pizz', level: 0.41, pan: -0.3, root: 55, pattern: '. . 1 . 1 .' },
    { instrument: 'pizz', level: 0.34, pan: -0.2, root: 55, pattern: '. . 2 . 2 .' },
    { instrument: 'brush', level: 0.13, pan: 0.3, pattern: '. . o . o .', in: ['b', 'c'] },
    {
      instrument: 'reed',
      level: 0.2,
      pan: 0.15,
      tune: {
        a: bars(`a4 - d5 - f5 - | g5 - - - d5 - | e5 - g5 - e5 c5 | f5 - - - c5 - |
          d5 - f5 - bb4 - | bb4 - d5 - g5 - | e5 - c#5 - a4 - | d5 - - - . .`),
        b: bars(`c6 - a5 - f5 - | g5 - - - e5 - | f5 - a5 - d6 - | d6 - bb5 - f5 - |
          a5 - f5 - c5 - | e5 - g5 - c6 - | c#6 - - - e5 - | a5 - g5 - e5 c#5`),
      },
    },
    {
      instrument: 'guitar',
      level: 0.4,
      pan: 0.2,
      tune: {
        c: bars(`a4 - d5 - f5 - | g5 - - - d5 - | e5 - g5 - e5 c5 | f5 - - - c5 - |
          d5 - f5 - bb4 - | bb4 - d5 - g5 - | e5 - c#5 - a4 - | d5 - - - - -`),
      },
    },
    { instrument: 'strings', level: 0.11, pan: 0.3, root: 55, pattern: '1 - - - - -', in: ['c'] },
  ],
};

const hold: Piece = {
  name: 'Hold the Line',
  when: 'Waves in the first half',
  bpm: 116,
  beats: 4,
  chords: {
    a: bars('Am | Am | F | G | Am | Am | F | E'),
    b: bars('C | G | Am | Em | F | C | Dm | E'),
  },
  form: ['a', 'a', 'b'],
  parts: [
    { instrument: 'pizz', level: 0.51, pan: -0.35, root: 52, pattern: '0 . 2 . 3 . 2 .' },
    { instrument: 'bass', level: 0.34, root: 33, pattern: '0 . 0 . 2 . 0 .' },
    { instrument: 'kick', level: 0.42, pattern: 'x . . . x . . .' },
    { instrument: 'brush', level: 0.36, pan: 0.1, pattern: '. . x . . . x .' },
    { instrument: 'hat', level: 0.16, pan: 0.35, pattern: 'x o x o x o x o', from: 0.1 },
    { instrument: 'strings', level: 0.12, pan: 0.3, root: 52, pattern: '1 - - - - - - -', from: 0.2 },
    { instrument: 'strings', level: 0.1, pan: -0.2, root: 52, pattern: '2 - - - - - - -', from: 0.2 },
    {
      instrument: 'marimba',
      level: 0.44,
      pan: 0.15,
      tune: {
        a: bars(`a4 - c5 e5 - d5 c5 - | b4 c5 a4 - - . e4 - | f4 - a4 c5 - f5 e5 - | d5 - b4 - g4 - b4 d5 |
          e5 - a5 - g5 e5 c5 - | d5 e5 c5 - a4 - . . | a4 c5 f5 - a5 - g5 f5 | e5 - - - g#4 - b4 -`),
      },
    },
    {
      instrument: 'reed',
      level: 0.2,
      pan: -0.1,
      tune: {
        b: bars(`e5 - - g5 - e5 c5 - | d5 - - g5 - d5 b4 - | c5 - e5 - a5 - - . | b4 - e5 - g5 - - . |
          a5 - f5 - c5 - f5 a5 | g5 - e5 - c5 - e5 g5 | f5 - d5 - a4 - d5 f5 | e5 - g#5 - b5 - - .`),
      },
    },
    {
      instrument: 'glock',
      level: 0.14,
      pan: 0.4,
      root: 69,
      pattern: '3 . . . . . . .',
      in: ['b'],
      from: 0.35,
    },
  ],
};

const last: Piece = {
  name: 'Last Sheet',
  when: 'Waves in the second half',
  bpm: 128,
  beats: 4,
  chords: {
    a: bars('Em | C | G | D | Em | C | Am | B7'),
    b: bars('Am | Em | C | D | Am | Em | B | B7'),
  },
  form: ['a', 'b'],
  parts: [
    { instrument: 'pizz', level: 0.48, pan: -0.35, root: 52, pattern: '0 2 3 2 4 2 3 2' },
    { instrument: 'bass', level: 0.34, root: 33, pattern: '0 0 . 0 0 . 2 0' },
    { instrument: 'kick', level: 0.45, pattern: 'x . . x x . . .' },
    { instrument: 'brush', level: 0.4, pan: 0.1, pattern: ['. . x . . . x .', '. . x . . . x o'] },
    { instrument: 'hat', level: 0.18, pan: 0.35, pattern: 'x o x o x o x o' },
    { instrument: 'timpani', level: 0.28, root: 40, pattern: ['0 . . . . . . .', '0 . . . . . 0 0'] },
    { instrument: 'strings', level: 0.11, pan: 0.3, root: 52, pattern: '1 - - - - - - -' },
    { instrument: 'strings', level: 0.1, pan: -0.2, root: 52, pattern: '2 - - - - - - -' },
    {
      instrument: 'reed',
      level: 0.21,
      pan: 0.05,
      tune: {
        a: bars(`e5 - - - g5 - f#5 e5 | g5 - - e5 c5 - - . | d5 - g5 - b5 - a5 g5 | a5 - - - f#5 - d5 - |
          b5 - - g5 e5 - g5 b5 | c6 - - b5 g5 - e5 - | a5 - c6 - e6 - d6 c6 | b5 - - - d#5 - f#5 -`),
        b: bars(`c6 - b5 a5 e5 - a5 - | b5 - a5 g5 e5 - - . | e5 - g5 - c6 - d6 e6 | d6 - - a5 f#5 - a5 - |
          a5 - e5 - c6 - a5 - | g5 - e5 - b5 - g5 - | f#5 - b5 - d#6 - f#6 - | b5 - - - . . . .`),
      },
    },
    {
      instrument: 'brass',
      level: 0.14,
      pan: -0.15,
      root: 52,
      pattern: '0 - . . . . 0 .',
      in: ['b'],
      from: 0.65,
    },
  ],
};

const boss: Piece = {
  name: 'Something Big in the Box',
  when: 'Boss waves',
  bpm: 138,
  beats: 4,
  chords: {
    a: bars('Dm | Dm | Bb | A | Dm | Dm | Eb | A'),
    b: bars('Gm | Dm | Bb | A | Gm | Dm | Eb | A7'),
  },
  form: ['a', 'a', 'b'],
  parts: [
    { instrument: 'strings', level: 0.17, pan: -0.35, root: 50, pattern: '0 0 3 0 0 3 0 2' },
    { instrument: 'bass', level: 0.32, root: 33, pattern: '0 0 0 0 0 0 0 0' },
    { instrument: 'kick', level: 0.45, pattern: 'x . x . x . x .' },
    { instrument: 'brush', level: 0.41, pan: 0.15, pattern: ['. . x . . . x .', '. . x . . x x x'] },
    { instrument: 'timpani', level: 0.45, root: 38, pattern: ['0 . . 0 . . 0 .', '0 . . 0 . . 0 0'] },
    { instrument: 'hat', level: 0.14, pan: 0.4, pattern: 'x o x o x o x o' },
    {
      instrument: 'brass',
      level: 0.34,
      pan: 0.1,
      tune: {
        a: bars(`d4 - - - f4 - e4 d4 | a4 - - - - - . . | bb4 - - - a4 - f4 - | e4 - - - c#4 - - . |
          d4 - f4 - a4 - d5 - | c5 - a4 - f4 - a4 - | bb4 - - g4 eb4 - g4 bb4 | a4 - - - - - . .`),
        b: bars(`g4 - bb4 - d5 - c5 bb4 | a4 - - f4 d4 - - . | bb4 - d5 - f5 - eb5 d5 | c#5 - - - a4 - - . |
          d5 - - - bb4 - g4 - | f4 - a4 - d5 - - . | eb5 - - d5 bb4 - g4 - | a4 - c#5 - e5 - g5 -`),
      },
    },
    { instrument: 'strings', level: 0.12, pan: 0.35, root: 62, pattern: '2 - - - - - - -', in: ['b'] },
  ],
};

// ---- Written for Paper Trains. More of these, so that a long evening doesn't go round the same three.

const branch: Piece = {
  name: 'Branch Line',
  when: 'By day',
  bpm: 100,
  beats: 3,
  chords: {
    a: bars('C | F | C | G | Am | F | G | C'),
    b: bars('F | C | Dm | Am | F | C | G | G7'),
  },
  form: ['a', 'a', 'b', 'a'],
  parts: [
    { instrument: 'bass', level: 0.3, root: 36, pattern: ['0 - . . . .', '2 - . . . .'] },
    { instrument: 'guitar', level: 0.3, pan: -0.3, root: 52, pattern: '. . 1 . 2 .' },
    { instrument: 'brush', level: 0.1, pan: 0.3, pattern: '. . o . o .', in: ['b'] },
    {
      instrument: 'flute',
      level: 0.2,
      pan: 0.15,
      tune: {
        a: bars(`e5 - - - g5 - | a5 - - - f5 - | g5 - e5 - c5 - | d5 - - - - . |
          c5 - e5 - a5 - | a5 - - g5 f5 - | g5 - d5 - b4 - | c5 - - - - .`),
        b: bars(`a5 - f5 - c6 - | c6 - - g5 e5 - | f5 - a5 - d6 - | c6 - - - a5 - |
          f5 - a5 - c6 - | e6 - - c6 g5 - | d6 - b5 - g5 - | f5 - - - d5 -`),
      },
    },
  ],
};

const sunday: Piece = {
  name: 'Sunday Timetable',
  when: 'By day',
  bpm: 74,
  beats: 4,
  swing: 0.2,
  chords: {
    a: bars('F | Am | Bb | C | F | Dm | Gm | C7'),
    b: bars('Dm | Am | Bb | F | Gm | Am | Bb | C'),
  },
  form: ['a', 'b', 'a'],
  parts: [
    { instrument: 'guitar', level: 0.33, pan: -0.25, root: 53, pattern: '0 . 1 2 . 3 2 1' },
    { instrument: 'bass', level: 0.28, root: 36, pattern: '0 - - . . 2 - .' },
    { instrument: 'shaker', level: 0.1, pan: 0.35, pattern: '. o . o . o . o' },
    {
      instrument: 'reed',
      level: 0.14,
      pan: 0.15,
      tune: {
        a: bars(`a4 - - c5 - - f5 - | e5 - - - c5 - . . | d5 - - f5 - - bb4 - | c5 - - - - - . . |
          a4 - c5 - f5 - a5 - | f5 - - - d5 - . . | bb4 - d5 - g5 - f5 - | e5 - - - - - . .`),
      },
    },
    {
      instrument: 'marimba',
      level: 0.34,
      pan: 0.2,
      tune: {
        b: bars(`f5 - a5 - d5 - . . | e5 - c5 - a4 - . . | d5 - f5 - bb5 - a5 - | a5 - - - f5 - . . |
          g5 - bb5 - d5 - . . | e5 - a5 - c5 - . . | d5 - f5 - bb5 - - - | g5 - - - e5 - . .`),
      },
    },
  ],
};

const whistle: Piece = {
  name: 'Down Grade',
  when: 'By day',
  bpm: 104,
  beats: 4,
  swing: 0.12,
  chords: {
    a: bars('D | D | G | D | Bm | G | A | D'),
    b: bars('G | D | A | Bm | G | D | A | A7'),
  },
  form: ['a', 'a', 'b', 'a'],
  parts: [
    { instrument: 'pizz', level: 0.38, pan: -0.3, root: 54, pattern: '0 . 2 . 1 . 2 .' },
    { instrument: 'bass', level: 0.3, root: 38, pattern: '0 . . . 2 . . .' },
    { instrument: 'shaker', level: 0.15, pan: 0.35, pattern: 'x o o o x o o o' },
    { instrument: 'block', level: 0.1, pan: 0.45, pattern: '. . x . . . x .', in: ['b'] },
    {
      instrument: 'glock',
      level: 0.16,
      pan: 0.25,
      tune: {
        a: bars(`f#5 - a5 - d6 - a5 - | f#5 - e5 d5 - - . . | g5 - b5 - d6 - b5 - | a5 - - - f#5 - . . |
          b5 - f#5 - d5 - f#5 - | g5 - - b5 - - g5 - | e5 - a5 - c#6 - b5 a5 | d6 - - - - - . .`),
      },
    },
    {
      instrument: 'flute',
      level: 0.18,
      pan: -0.1,
      tune: {
        b: bars(`b5 - - - d6 - b5 - | a5 - - - f#5 - - . | e5 - a5 - c#6 - a5 - | b5 - - - f#5 - - . |
          g5 - b5 - d6 - - - | f#5 - a5 - d6 - - - | c#6 - - b5 a5 - e5 - | g5 - - - e5 - . .`),
      },
    },
  ],
};

const lamps: Piece = {
  name: 'Lamps on the Platform',
  when: 'At night',
  bpm: 66,
  beats: 4,
  chords: {
    a: bars('Am | F | C | G | Am | F | Dm | Em'),
    b: bars('F | G | Em | Am | Dm | G | C | E7'),
  },
  form: ['a', 'b'],
  parts: [
    { instrument: 'guitar', level: 0.27, pan: -0.25, root: 52, pattern: '0 . 2 . 3 . 2 .' },
    { instrument: 'bass', level: 0.24, root: 33, pattern: '0 - - - - - - -' },
    { instrument: 'strings', level: 0.08, pan: 0.3, root: 55, pattern: '1 - - - - - - -' },
    {
      instrument: 'glock',
      level: 0.12,
      pan: 0.25,
      tune: {
        a: bars(`e5 - - - - - c5 - | a4 - - - - - . . | g5 - - - - - e5 - | d5 - - - - - . . |
          a5 - - - e5 - - - | c6 - - - a5 - . . | f5 - - - d5 - - - | b4 - - - - - . .`),
      },
    },
    {
      instrument: 'flute',
      level: 0.15,
      pan: 0.1,
      tune: {
        b: bars(`a5 - - - c6 - a5 - | b5 - - - g5 - - . | g5 - - - b5 - e5 - | a5 - - - - - . . |
          f5 - - - a5 - d5 - | g5 - - - d5 - - . | e5 - - - g5 - c5 - | b4 - - - g#4 - . .`),
      },
    },
  ],
};

const sleeper: Piece = {
  name: 'The Sleeper',
  when: 'At night',
  bpm: 72,
  beats: 3,
  chords: {
    a: bars('G | Em | C | D | G | Em | Am | D7'),
    b: bars('C | G | Am | Em | C | G | D | D'),
  },
  form: ['a', 'a', 'b'],
  parts: [
    { instrument: 'guitar', level: 0.28, pan: -0.2, root: 50, pattern: '0 2 3 4 3 2' },
    { instrument: 'bass', level: 0.22, root: 36, pattern: '0 - - - - -' },
    { instrument: 'strings', level: 0.07, pan: 0.3, root: 55, pattern: '2 - - - - -', in: ['b'] },
    {
      instrument: 'reed',
      level: 0.11,
      pan: 0.15,
      tune: {
        a: bars(`b4 - - - d5 - | e5 - - - b4 - | c5 - - - e5 - | d5 - - - - . |
          g5 - - - d5 - | g5 - - - e5 - | e5 - - - c5 - | f#5 - - - . .`),
      },
    },
    {
      instrument: 'marimba',
      level: 0.3,
      pan: 0.1,
      tune: {
        b: bars(`e5 - g5 - c6 - | b5 - - - d5 - | c5 - e5 - a5 - | g5 - - - e5 - |
          e5 - g5 - c6 - | d6 - - - b5 - | a5 - f#5 - d5 - | a4 - - - . .`),
      },
    },
  ],
};

export const PIECES = { menu, paper, string: tape, branch, sunday, whistle, lamps, sleeper, hold, last, boss };
export type PieceName = keyof typeof PIECES;

const LETTERS: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const SHIFT: Record<string, number> = { '#': 1, b: -1, '': 0 };

/** The midi number of a note such as `bb4`. */
export function midiOf(name: string) {
  const found = /^([a-g])([#b]?)(\d)$/.exec(name);
  if (!found) throw new Error(`No such note: ${name}`);
  return LETTERS[found[1]] + SHIFT[found[2]] + 12 * (Number(found[3]) + 1);
}

const SHAPES: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10] };

/** A chord's root, from 0 to 11, and the steps above it. */
export function chordOf(name: string) {
  const found = /^([A-G])([#b]?)(m|7)?$/.exec(name);
  if (!found) throw new Error(`No such chord: ${name}`);
  return {
    root: (LETTERS[found[1].toLowerCase()] + SHIFT[found[2]] + 12) % 12,
    shape: SHAPES[found[3] ?? ''],
  };
}

export interface Played {
  part: number;
  instrument: Instrument;
  midi: number;
  /** Seconds from the start of the bar, and how long it is held. */
  at: number;
  seconds: number;
  level: number;
  pan: number;
}

export const barSeconds = (p: Piece) => (60 / p.bpm) * p.beats;
export const length = (p: Piece) => p.form.reduce((n, s) => n + p.chords[s].length, 0);

/** Everything played in one bar of a piece, counting from its start and going round. */
export function bar(piece: Piece, number: number, heat: number): Played[] {
  let at = number % length(piece);
  let section = piece.form[0];
  for (const s of piece.form) {
    section = s;
    if (at < piece.chords[s].length) break;
    at -= piece.chords[s].length;
  }
  const chord = chordOf(piece.chords[section][at]);
  const seconds = barSeconds(piece);
  // The same bar is always played the same way, though not quite as written.
  const random = seeded(number * 131 + 7);
  const out: Played[] = [];
  piece.parts.forEach((part, index) => {
    if (heat < (part.from ?? 0)) return;
    if (part.in && !part.in.includes(section)) return;
    const given = part.pattern;
    const line = part.tune
      ? part.tune[section]?.[at]
      : typeof given === 'string'
        ? given
        : given?.[at % given.length];
    if (!line) return;
    const steps = line.split(/\s+/);
    const each = seconds / steps.length;
    const eighth = 30 / piece.bpm;
    steps.forEach((step, i) => {
      if (step === '-' || step === '.') return;
      let held = 1;
      while (steps[i + held] === '-') held++;
      let midi = 60;
      let soft = 1;
      if (part.tune) midi = midiOf(step);
      else if (step === 'x' || step === 'o') soft = step === 'o' ? 0.55 : 1;
      else {
        const n = Number(step);
        const base = part.root ?? 48;
        const root = base + ((((chord.root - base) % 12) + 12) % 12);
        midi = root + chord.shape[n % chord.shape.length] + 12 * Math.floor(n / chord.shape.length);
      }
      let start = i * each;
      const beat = start / eighth;
      if (piece.swing && Math.abs(beat - Math.round(beat)) < 0.01 && Math.round(beat) % 2 === 1)
        start += piece.swing * eighth;
      // A player leans on the first beat and is never quite on the dot.
      const accent = i === 0 ? 1.12 : 1;
      out.push({
        part: index,
        instrument: part.instrument,
        midi,
        at: start + random() * 0.008,
        seconds: held * each * 0.95,
        level: part.level * soft * accent * (0.9 + random() * 0.2),
        pan: part.pan ?? 0,
      });
    });
  });
  return out.sort((a, b) => a.at - b.at);
}
