# Routines

A routine is a short program that drives one train. It can be written by hand, written by an AI and pasted in, or built from card blocks. All three are the same routine.

## Example

```
when fuel < 20%:
    refuel(closest('fuel'))

loop:
    go(closest('passengers'))
    load until full or 30s
    go(most_wanted('passengers'))
    unload until empty
```

## Rules

- Indentation groups lines. `#` starts a comment.
- The routine runs top to bottom. An action finishes before the next line starts.
- `loop:` repeats forever. A routine with no `loop` repeats from the top.
- `when` blocks sit at the top level. When the condition **becomes** true, the train does the block, then returns to the step it left. A `when` doesn't interrupt another `when`; it waits, and earlier ones go first.

### When conditions are checked

A train only thinks when something happens: it arrives, passes a signal or waypoint, finishes loading, a timer ends, or its fuel or cargo crosses a level its routine asks about. So a `when` takes effect at the next such moment. This is what makes thousands of routines affordable.

## Actions

| Action | Meaning |
| --- | --- |
| `go(place)` | Drive there. Ends on arrival |
| `through(waypoint)` | Route via a waypoint without stopping |
| `load until <condition>` | Take on cargo that fits the wagons. `load 'coal' until ...` takes only coal |
| `unload until <condition>` | Deliver. Also ends if the town refuses any more |
| `wait(30s)` | Stay put |
| `wait until <condition>` | Stay put until true |
| `refuel(place)` | Go to a fuel stop and fill the tank |
| `stop()` | Halt until the player restarts the train |

## Places

| Written as | Meaning |
| --- | --- |
| `'Thistleford'`, `'North siding'` | A station, structure or waypoint by name |
| `closest(x)` | The nearest by track. `x` is a good, or `'fuel'`, `'depot'`, `'siding'`, `'yard'` |
| `most_waiting(good)` | The station with the most of that good waiting |
| `most_wanted(good)` | The station with the emptiest shelf for that good |

The three functions only consider places this train can reach and fit into, and that ever make, want or hold the thing. So an empty result means there is truly nowhere to go. Ties go to the nearest. `'people'` is accepted as another word for `'passengers'`.

## Readings and conditions

| Reading | Meaning |
| --- | --- |
| `full`, `empty` | The train's cargo |
| `cargo`, `cargo('coal')` | How full, or how much |
| `fuel` | Tank level, as a percentage |
| `waiting(place, good)` | Goods waiting there |
| `wanted(place, good)` | Room on the town's shelf |
| `30s`, `2m` | In `until`: this much time at this step |

Combine with `and`, `or`, `not`, `<`, `>`, `==`.

## Control

`loop:`, `if ... :` / `else:`, `while ... :`, and `let name = closest('coal')`.

## When it can't be done

The train **stops at the next safe place** (never across a junction) and raises a paper flag. Clicking the flag opens the routine with the failing line marked and one plain sentence.

| Case | Example message |
| --- | --- |
| Can't be read | `Line 4: I don't know "lod". Did you mean "load"?` |
| No route | `Line 6: no track from here to Cindermoor.` |
| Doesn't fit | `Line 6: this train is 8 long. Oakham's platform takes 6.` |
| Unknown or removed place | `Line 3: there's no place called "Old yard".` |
| Not unlocked yet | `Line 1: "when" is still locked. Have 5 trains to use it.` |
| Never pauses | `Line 2: this loop does nothing that takes time.` |

Waiting at a signal or for cargo is **not** a failure. After the track or the routine is fixed, the flag drops and the train carries on.

## Copying and sharing

Each train owns its routine. **Copy** and **paste** move it to other trains, one or many selected at once. Because it is plain text, players can share it in chat or anywhere else. A "copy help for an AI" button copies the language reference and the current place names, so that an AI can write a working routine.

## Unlocking

At the start there are only `go`, `load`, `unload`, `wait` and `refuel`, which is a simple list of stops. Milestones and research add the rest (see [01-game-design.md](01-game-design.md#milestones-and-research)). Locked blocks show greyed with how to get them.

## Block editor

- Each line is a **card strip** that snaps under the one above. Blocks with a body (`loop`, `if`, `when`) are folded cards that wrap around their contents.
- Card colour by kind: movement kraft, cargo mustard, waiting cream, control navy, `when` brick red.
- Gaps in a card hold places, goods and numbers, picked from a list or by clicking a station on the board.
- Text and blocks are two views of one routine. A change in either shows in the other at once. Comments appear as sticky notes.
- Text that can't be read stays as typed. The block view shows that line as a torn card.
- While a train runs, a paperclip marks the line it is on, in both views.
