# Look and feel

The world is the same handmade papercraft as StrongFold: everything looks cut, folded and glued, standing on a wooden table. This game leans harder on **bare cardboard**. See [../reference](../reference/README.md).

## Principles

1. **It's all paper.** Card, kraft, corrugated board, tape, string, paperclips. Matte, with visible fibres and pale cut edges.
2. **Show, don't tell.** Cargo, demand, fuel and faults appear as objects. Text is for names, numbers and the routine.
3. **Silhouette first.** Every engine, wagon and building is known by its outline at full zoom-out.
4. **State changes shape.** Never colour alone.
5. **The ground stays quiet**, so trains stand out.

**Avoid:** metal shine, realistic stone or skin, smooth curves and bevels, gradients painted on things, neon, science-fiction styling, fine fiddly detail. Glow is rare and means something.

## Palette

| Use | Colours |
| --- | --- |
| Grass sheet, under-sheet, margin | `#73935a`, `#4f774f`, `#547d54` |
| Track bed (kraft) | `#c2a27c`, `#b28e66`, liner `#cbb08b` |
| Bare cardboard and tape | `#b3916c`, `#ddd3b6` |
| Navy and slate (bases, roofs, frames) | `#31435f`, `#435a7c` |
| Mustard, cream, bone | `#d29a36`, `#ddd2ba`, `#efe7d4` |
| Brick red (warning, remove) | `#a34d2a` |
| Grey, ink, steel card | `#a3a5a7`, `#1e1a22`, `#aab0b6` |
| Cyan (electric power only) | `#5fe3ee`, `#27afc6` |
| Player liveries | mustard `#d29a36`, brick red `#a34d2a`, teal `#5c7b8a`, violet `#8a60b6` |

Cyan means electricity: wires, substations, electric engines' sparks. Nothing else. There are no enemies here, so violet is free to be a livery.

## Camera and table

A tilted, top-down view over a dark wooden table, with free pan, rotate and zoom. A soft miniature blur at the far edges, kept light. The table around the world holds oversized everyday things: pencil, ruler, tape roll, paper clips, glue stick, offcuts. They move outward as sheets open.

Zooming out, trains are drawn larger than life so they can all be picked out, a long one with fewer wagons, and town names and demand tags stay readable.

## The things on the board

- **Track:** a kraft card strip with darker card sleepers and two thin folded-card rails. Shared track has a small livery tab at each end of an owner's stretch.
- **Engines:** chunky, low-poly, about 1.5 squares tall. Navy or slate frame, one large livery panel, one bold feature (tall chimney, round boiler, roof wedge, roof arm). Wheels are flat card discs that turn.
- **Wagons:** open ones show their cargo heaped on top. Closed ones show it through cut-out windows or a door tag. An empty wagon visibly looks empty.
- **Towns:** clusters of folded cream houses with coloured roofs round a flat card platform with a canopy. Each industry has one oversized moving feature.
- **Player structures:** navy bases with a livery roof, so they differ from town buildings at a glance.
- **Water:** dark glossy card with tape ripples. **Hills:** stacked cut card with a torn lip.

## State you can see

| State | Look |
| --- | --- |
| Waiting at a signal | The engine puffs slowly, semaphore arm down |
| Out of fuel | Engine sags on its springs, no puffs, crawls |
| Flagged | A brick-red paper flag on a toothpick above the engine, with the line number |
| Industry starved | Its moving feature stops and droops |
| Goods piling up | Stacks grow on the platform |
| Town satisfied | Order tags all standing, small paper bunting |

## Motion

- Building pops up out of the table, parts following from low to high, in about a second.
- Removing folds flat and sweeps away.
- Trains lean very slightly into curves, wagons following like a paper chain. Steam is small crumpled paper balls.
- Loading: cargo pieces hop between platform and wagon.
- **Opening a sheet** is the big moment: the camera pulls back, the sheet flips, hills and towns unfold pop-up style, and a ribbon banner names the town.
- Milestone: a sticker is unwrapped, showing what it gave, with a short burst of paper confetti. Finishing research gets a burst too.

## Interface

Cut card panels with clipped eight-sided corners: cream cards for information, navy panels for tool trays, mustard for the chosen item, brick red for removal. Hand-made icons readable at 32 pixels. Few words.

- **Bottom:** building tray (track, signals, structures, remove).
- **Top left:** money and fuel warnings. **Top right:** menu and train list.
- **Right side, when a train is selected:** its card, with wagons, fuel gauge and routine.
- **On the board:** town order tags, flags, coin pop-ups.

Built for a PC with a mouse and keyboard, with rebindable keys.

## Sound

Everything sounds like paper, card, wood and string: card wheels clicking over joints, a soft folded-paper chuff, a wooden whistle, a rubber stamp for payment, a long unfolding rustle for a new sheet. Calm music that doesn't tire over hours. With thousands of trains, only what is near the camera is heard, mixed down to a quiet bustle when zoomed out.
