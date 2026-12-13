# A project colours its columns in its project note

A board's columns were all kraft, so nothing told a column for work under way from a column of things dropped. A project may now give a column a colour, picked in the board's columns dialog and kept beside the columns, in the project note: a `colors` list property, one item per coloured column, `Status: colour`, split at the item's last colon. The colours are the pinned projects' palette (ADR 0016), standing for the site's tokens, so a picked colour follows the design system and the dark mode. A column without a colour stays kraft, as every column was before: a board nobody coloured does not change. The dialog writes the colours only when one of them changed, and the columns only when they differ from those the board showed, so a board that follows the config's columns keeps following them after a colour is picked. Each change is checked against the values the user saw, like any other change of the project note (ADR 0007), and the property is removed once nothing is left in it.

## Considered Options

- **A list of colours in the order of the columns (`colors: [blue, green]`):** rejected. Columns reordered in Obsidian, by hand, would shift every colour to another status, and the colour would mean nothing.
- **A map from status to colour (`colors: { Done: green }`), the shape of `projects.pinned[].colors`:** rejected. Obsidian's properties panel shows a nested object as a property of unknown type, and the index reads a note's properties as texts, numbers, booleans and lists only (ADR 0010).
- **A colour by position, as drawers and the pinned projects' statuses without one:** rejected, for ADR 0016's reason: a status's colour would depend on how many columns come before it.

## Consequences

- A column renamed in Obsidian without its item in `colors` loses its colour, as a status renamed in the notes loses its colour in the config of a pinned project.
- An item whose colour is not in the palette, or that does not read as `Status: colour`, is left out by the board without a word, and kept as written when the dialog saves the colours: the dialog never drops what it did not show. A `colors` that is not a list is kept as one such item once a colour is saved.
- The colour of a status outside the board's own columns, which the dialog does not list, is kept the same way.
- A pinned project's statuses still take their colours from the config: `colors` in its project note colours its board only.
