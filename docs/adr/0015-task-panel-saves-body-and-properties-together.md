# A task's panel saves its body and its properties in one write

A task opens in a panel beside its board, its address in the page's URL (`?peek=<path>`), where its properties and its body (the note without its frontmatter) are both edited and saved by one action. The two checks already in place cannot run one after the other: a property change rewrites the file, so a body saved next against the note's **Version** (ADR 0007) would always conflict. One write does both, through the single writer (ADR 0002): each changed property is checked against the value the user saw (ADR 0010), and the body against its own version, the sha-256 of the body as read. The frontmatter is kept byte for byte apart from the changed properties, the body is replaced whole, and the note must read back with exactly the properties asked for and the body sent, or nothing is written. A body changed on disk since it was read refuses the save, and the answer gives the body as it is now; a property changed meanwhile that the user did not touch does not.

## Considered Options

- **Two saves, properties then body, the second against the version the first returned:** rejected. A failure between the two leaves half a save on disk, and the user asked for one.
- **The note's whole Version for the body too:** rejected. Moving the card on the board, or a status changed in Obsidian, would refuse a body edit that touches neither.
- **Saving as the user types, as Notion does:** rejected by ADR 0002, which writes only after an explicit action.
- **Editing the whole note, frontmatter included, as the note page does:** rejected for the panel. Its properties are fields already; the same values in raw YAML below them would be two places to edit one thing.
- **A client-side panel fed by a JSON route:** rejected. The page renders the panel on the server from the URL, so the body is shown with the note page's own rendering and links, and a copied address opens the same task.

## Consequences

- The body's version covers only the body: a property changed in Obsidian while the panel is open is not reported on save, unless the user changed that same property.
- A body that would read as a frontmatter (a note without one whose new text starts with `---`) changes the properties, so the read-back check refuses it.
- The note page keeps editing the whole note against its Version: the panel's check is for the panel only.
