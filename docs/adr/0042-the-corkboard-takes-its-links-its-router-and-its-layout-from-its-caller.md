# The corkboard takes its links, its router and its layout from its caller

The Obsidian plugin will show the corkboard as the site does: the board, its settings and its drawers. `Corkboard` (`src/features/corkboard/Corkboard.tsx`) draws all three from props: the view, the component that draws a link, and `open`, which goes to a board or a note after a click on a card. The view comes from `corkboardView`, whose caller says where a note and a board lead, and how a board is laid out.

On the site, `CorkboardPage` reads the index on the server, gives its routes and `cachedLayout`, and `SiteCorkboard`, a client component, adds Next's link and router, which a server page cannot hand over. The cache and its SHA-1 are the site's (`cached-layout.ts`, ADR 0034); the layout itself, `layoutBoard`, is shared.

On a page 900px wide or less, what steers the board makes two lines above it, and the drawers go under it, without the reminder of what a click or the wheel does. It used to pile up under the board, out of sight, and a pane of Obsidian is often that narrow (ADR 0041). The board is 78% of the window tall, or `--board-height` when a host sets it, since a pane is not the window.

## Considered Options

- **A context, as for the projects (ADR 0041):** rejected. The corkboard writes nothing, listens to no key outside its board, and hands its props down two or three components at most.
- **`cachedLayout` for both callers:** rejected. It needs `node:crypto`, and lays a board out in one go: on a large one that would freeze Obsidian, where the site only makes one request wait.
- **On a narrow page, the settings under the board, without the titles:** rejected by the owner on mockups. Changing the mode or the reach still took a scroll past the board and back.
- **The strip drawn as a second set of elements, shown on a narrow page only:** rejected. Every link and heading would be there twice, for the tests and for whoever changes one.

## Consequences

- `plugin-imports.test.ts` follows the imports of `Corkboard`, which reach React only, and those of `corkboardView` and `layoutBoard`, which reach what the plugin may bundle, d3-force included.
- What steers the board comes before it in the page, at every width, so the order read and tabbed through is the one a narrow page shows. On a wide page, the Tab key now reaches the settings on the right before the cards.
- A caller whose `open` changes at each render redraws every note with it: it has to be stable.
