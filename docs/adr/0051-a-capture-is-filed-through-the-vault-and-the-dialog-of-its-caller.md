# A capture is filed through the vault, and the dialog, of its caller

The Obsidian plugin will file a **Capture** as the site does: a title and a text, into the capture folder, after the capture template. `captureNote` (`src/authoring/capture.ts`) now takes the vault it reads and writes from its caller, as the projects do (ADR 0040). `CaptureDialog` (`src/features/capture/`) is drawn by both: its caller gives the link to the new note, `file`, which makes the note and answers with where it is or why it was refused, as for the archivist's drafts (ADR 0047), and `followDialog`, as for the projects (ADR 0041). `SiteCaptureDialog` is the site's: its button in the header, its API, and the page read again once a card is filed.

The caller opens and closes the dialog, with `isOpen` and `onClose`. On the site a button does; in Obsidian a command can, with nothing of Kasten's on screen.

## Considered Options

- **The button inside the shared dialog:** rejected. A command would have to draw a button to click it.
- **Obsidian's own modal, with a form of its own:** rejected. The card would be laid out and worded twice.
- **A dialog that exists only while it is open:** rejected. What was typed is kept when the dialog is closed, and found again when it opens.

## Consequences

- The texts of the dialog are among the shared ones (ADR 0008).
- `LinkProps` has an optional `onClick`, by which the dialog closes on the link to the new note. A link that ignored it would leave the dialog open over the note.
- `plugin-imports.test.ts` follows the imports of `capture.ts` and `CaptureDialog`.
