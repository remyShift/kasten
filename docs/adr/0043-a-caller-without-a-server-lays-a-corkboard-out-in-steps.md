# A caller without a server lays a corkboard out in steps

The site lays a large corkboard out once, on its server (ADR 0034). The Obsidian plugin, which draws the same board (ADR 0042), has no server to wait on: it runs on the thread of Obsidian's interface, and laying out 1,400 notes at once would freeze it for 0.4 s. `layoutInSteps` is the same layout as a generator, one tick a step: the caller asks for the next step when it has the time, and drops the layout by asking no more. `layoutBoard`, which the site calls, runs it to its end, so both draw the same board, note for note.

On an Apple silicon Mac, Node 26, no step of a 2,000-note board takes more than 5 ms. Two reads that ran in one go were shortened for the same reason. How close the pins stand is measured by looking to each side of a note only as far as its nearest neighbour, instead of comparing every pair of notes. And a folder or the whole vault is read in two queries, its notes and the links that touch them, the citations counted in memory: 5 ms instead of 11 for 1,400 notes with 7 links each.

## Considered Options

- **A worker in the plugin:** rejected. Its code would have to be bundled a second time and its boards copied across, for a layout whose steps are short enough to run between frames.
- **A layout that yields to the interface by itself (a promise, a time budget):** rejected. When to give the thread back is the caller's to know: the site never needs to, and the plugin also has to stop when its tab closes or the note changes.
- **A quicker, rougher layout for the plugin:** rejected. The same notes would stand in other places in Obsidian than on the site.

## Consequences

- The plugin needs its own cache and its own message while a board is laid out: `cachedLayout` stays the site's (ADR 0042).
- A small folder is read a little slower, 1.2 ms instead of 0.3 for 70 notes, since its query goes through every link.
