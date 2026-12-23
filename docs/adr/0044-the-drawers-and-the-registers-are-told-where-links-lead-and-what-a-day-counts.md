# The drawers and the registers are told where links lead and what a day counts

The Obsidian plugin will show the drawers and the registers as the site does. `Drawer` and `Registers` draw them from props: what `drawerView` and `getRegistersData` worked out, the texts, and `VaultLinks` (`src/features/shell/link.ts`), which draws a link and says where a note and a folder lead. On the site, `DrawerPage` and `RegistersPage` read the index and give Next's link and the routes.

The calendar and the records of the registers count notes per day. The site counts the notes touched, from the history of git when there is one. The plugin starts no program, and a file keeps the date of its last change only: each edit would take a note off the day it was on before. The plugin counts the notes created instead, as its desk does. `Registers` is told which of the two it draws (`counted`), and takes the words from `registers.days`, so that a page never says "visits" of notes that were created.

## Considered Options

- **A context, as for the projects (ADR 0041):** rejected. Both pages only read, and a context would make them client components: the site draws them on the server, and sends no code for them.
- **The texts through `useSharedMessages`, as in the corkboard:** rejected for the same reason.
- **The notes changed per day, in the plugin:** rejected. The past empties as notes are edited, and the calendar would show the last weeks only.
- **The registers without their calendar, in the plugin:** rejected. It is most of what the page says about time.

## Consequences

- `plugin-imports.test.ts` follows the imports of both pages, which reach React and dayjs only, and those of their data, which reach what the plugin may bundle.
- The texts of both pages are among the shared ones (ADR 0008).
- In a vault that was copied or cloned, every file may have been created the same day, and the calendar of the plugin shows that day alone.
- A pinned tab, which only the site has, draws its folder with the same `FolderContents` as the drawers.
