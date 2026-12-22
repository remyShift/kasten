# A large corkboard is laid out once on the server, and drawn as pins until zoomed in

The corkboard showed one note's neighbours at depth 1 or 2, at most 40 cards, because a hub's board turned into a ball of string; it could neither show a folder nor the whole vault. It now pans and zooms (drag, wheel or pinch, `+`/`-`/`0` and the arrow keys, three buttons) and reaches further in two modes: by links, one link more at each step, then the whole vault once links reach no further note; by folders, the centre's folder, then each folder above it up to the vault root. The address keeps both (`?depth=3`, `?by=folders&depth=2`, `?depth=all`). Measured on synthetic vaults whose notes link with preferential attachment, as a vault's hubs do (4 vCPU Xeon at 2.1 GHz, Node 26, headless Chromium without a GPU), the layout and the strings set the limits, not the query: the layout made for 40 cards took 2 s for 500 notes and 41 s for 4,000, a string drawn as an SVG line each fell to 22 fps at 2,000 notes. So:

- **Layout on the server, cached by its notes and links.** Up to 40 notes keep the card layout (rings around the centre, cards apart, 300 ticks); past that, notes are laid out as pins a string's length apart, without collision, cooled in 150 ticks, the centre pinned on a board of links. A board is laid out once per set of notes and links (a SHA-1 of both, the last eight kept in memory), so a recentre on the same folder or the whole vault from either mode is a cache hit; an edit that changes no link changes nothing. The whole vault, 2,000 notes shown: 1.7 s laid out, 33 ms from the cache; 1,000 notes: 0.8 s.
- **2,000 notes on a board at most** (`MAX_NOTES`, replacing `MAX_CARDS`): the centre, then the closest and most linked, the rest counted. With every string in two SVG paths, dragging 2,000 pins draws at 60 fps (p95 17 ms) and a wheel zoom across the levels at 43 fps (p95 50 ms); with 4,000 notes, a static board in the same paths fell to 28 fps.
- **Level of detail, as Obsidian's graph does.** Zoomed out, a note is a pin in its drawer's colour, larger when cited more; titles appear once neighbours stand 32 px apart, cards once they stand a card's width apart and a card is at least 64 px wide; how far apart is measured on the board, as the distance to its nearest neighbour that three notes in four exceed. Pins and titles keep their size on screen; a card zooms with the board up to its own size, then stays at it while the notes spread apart. Past 40 notes, titles and cards are drawn only for the notes on screen, the bare pins are out of the tab order except the centre, and a pan does not redraw them.

## Considered Options

- **Layout in the browser, in a worker:** rejected. Each tab would load d3 and run the same seconds again, the board would be empty until it settles, and its tests would need a worker. The server lays out a board once for every centre that shares it, and the page draws it from its first paint.
- **Laying out at startup or after each index rebuild:** rejected for now. It would add the whole vault's layout to every rebuild, for a board the owner may never open (ADR 0001); the cache covers the boards actually opened.
- **Canvas or WebGL instead of SVG:** rejected for now. SVG keeps every note a link the keyboard, the browser and the tests can reach; within the cap it stays smooth once the strings share two paths.
- **No cap:** rejected. Past a few thousand notes a cold layout takes several seconds and pins lose their frame rate, for a board too dense to read anyway; a folder is the way into a larger vault.

## Consequences

- A cold whole-vault board on a large vault answers in one to two seconds; the next ones come from the cache until a link changes.
- The page sends every note shown, about 560 KB of props for 2,000 notes, which the server's compression shrinks on the way.
- On the whole vault reached by links, no narrower step is offered: the depth that first reached every linked note is not kept.
- A touch screen drags the board with one finger; pinching on it is not handled, the buttons zoom.
- The Obsidian plugin has no server: it lays the same board out in steps, between frames on the thread of Obsidian's interface (ADR 0043).
