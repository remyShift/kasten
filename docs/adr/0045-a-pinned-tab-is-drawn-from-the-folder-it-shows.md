# A pinned tab is drawn from the folder it shows

The Obsidian plugin will give a folder a tab of its own, as the site does (ADR 0012, 0031). `PinnedFolder` draws it from props, as `Drawer` does (ADR 0044): what `pinnedView` worked out, the links and the texts. `pinnedView` takes the tab and a folder, and says there is nothing to show when that folder is not under the tab's.

Both name a tab and what it shows by folder. The address of a tab, a slug made from its label, is the site's alone: it stays in `pinned-data.ts`, with the package that makes slugs, and `PinnedPage` turns it into a folder.

## Considered Options

- **`Drawer` with a title, for both pages:** rejected. The drawers show every drawer of the vault above the folder, and a pinned tab shows nothing above its own.
- **The slug as the name of the tab in the plugin too:** rejected. It changes with the label, and a tab of Obsidian saved with the old one would open on nothing.

## Consequences

- The texts of the pinned tabs are among the shared ones (ADR 0008).
- `plugin-imports.test.ts` follows the imports of `PinnedFolder` and `pinnedView`.
