# The project pages take their links, their actions and their keys from their host

The Obsidian plugin will show the projects as the site does: list, board, timeline, panel, and the plate and tabs above them. ADR 0038 shared the desk by giving it its links as props. The project pages also change the vault, listen to keys and ask questions, and on the site they are client components, which a server page cannot hand functions to. What they need now comes from a React context, `ProjectsHost` (`src/features/projects/projects-host.tsx`): how a link is drawn and where it leads, the actions (move, create, save, delete, set the columns), the question asked before changes are lost, the panel's keys, the opening and closing of a dialog, and an editor of text if there is one. `SiteProjectsHost` is the site's, over Next's router and the API; the plugin will give its own, over Obsidian's.

`ProjectsView`, `ProjectBoard` and `ProjectTimeline` are the three pages. Each gets its data as props, and the text of the note open in the panel already rendered: by the site's markdown on the server, by Obsidian's in the plugin. The data comes from the index and a `VaultAccess` (ADR 0040), and from a function that says whether a file is there. `NamePlate` and `TabStrip`, in the shell, take their link component as a prop, as the header is drawn on the server.

Three rules of the interface are written where it is declared:

- **An action answers once the pages are drawn from data that holds its effect**, or the change that made it refuse. A card dropped in a column never goes back for an instant, and a second move expects the status the first one wrote. On the site that is when Next has put the page it drew again on screen.
- **The host listens to the keys, the panel decides.** The panel asks its document or its shadow root which element has the focus, and answers whether the key was its own. Seen from the window, a key typed in a shadow root comes from the element that holds it, so the panel took none for its own.
- **A refusal is a word, not a status code.** `conflict`, `gone` or `exists` mean the same for an API that answers 409 and for an error of Obsidian's, and each page keeps its sentence for it.

On a page 900px wide or less, the panel takes the place of the board or the timeline, on the site too: a pane of Obsidian is often that narrow, and a panel beside a board left a column and a half of it in sight.

## Considered Options

- **Everything as props, as for the desk:** rejected. The form of a new task sits in each column and in the panel: its action would go through five components that do not use it, and the site's pages could not give it without a client component in between.
- **The plugin answering to `/api` itself:** rejected. It would be a second server that imitates the first, broken by any route renamed here.
- **`findPath` to look for the Bases file:** rejected. It ignores the case everywhere, the site's check only on a disk that does: on Linux, the board would show another view than the one it looks for.
- **Reading `composedPath()` in the key listeners:** rejected. Obsidian sends the keys of a detached window to the main one as copies, without their path. The focus is right in both.
- **A question that may answer later (a dialog of Obsidian's):** rejected for leaving the panel, as the click has to be stopped or let through at once. A deletion asks inside its own action, which can wait.
- **The site's editor in the plugin:** rejected by the owner. CodeMirror and the site's markdown weigh 700 KB, more than the rest of the plugin, and Obsidian already has both. Since 0052, the plugin takes the editor, without the site's rendering.

## Consequences

- `plugin-imports.test.ts` follows the imports of the three pages, the plate and the tabs, and fails if one reaches anything but React and dayjs: no Next, no Node, no index, and neither the editor nor the markdown. The editor is given to them by their host.
- The tests of the pages' parts run them in the site's host, with `fetch` answering for the API. `ProjectBoard.test.tsx` draws in a shadow root, in the main window and in another, with a host that is not the site's.
- On the site, "Saving…" and the columns dialog stay until the page is drawn again, where they used to leave as soon as the API had answered.
- A dragged card carries a type of its own, no longer its path as text: dropped on a note open beside the board, it wrote that path there.
- The panel is as tall as the window, or as `--view-height` when a host sets it.
- Nothing here checks that the plugin's host keeps to the interface: its tests are in its own repository.
