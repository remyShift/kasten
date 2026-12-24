# A plugin's requests are answered over a vault the caller gives

The Obsidian plugin will show Kasten's two official plugins, Tracking and Timetable, in its own pane, without a frame. Their requests must get there the answers the site gives: the same folder, the same API version, the same refusals (ADR 0031, 0035). What answers them was tied to zod, which checks what a frame sends, and to the site's writer, so to the disk. It is now in three modules:

- **`src/plugins/plugin-answers.ts`** answers a typed request. `answerPlugin` takes the index, the settings, a vault access (ADR 0040) and what makes the version of a body, and holds the request to the plugin's folder and API version. It reaches neither zod nor Node's file system.
- **`src/plugins/plugin-host.ts`** is what a host does with a request before that: those about notes go to what answers them, `openNote`, `openWikilink` and `openLink` are the host's own. `openLink` opens `http` and `https` addresses only, and a plugin never hears where a link led.
- **`src/plugins/plugin-requests.ts`** stays the site's: it checks the shape of what a frame sent with zod, then answers over `siteVault`. `plugin-bridge.ts` does the same for the messages of the frame's port.

A plugin's request needs two things authoring did not:

- **Reading a note to edit it.** `readNote` gives null for a note that is gone and for one it cannot read, and a damaged text for one that is not UTF-8, where a plugin is answered 404 or 422. `NoteEditingAccess` adds `readForEdit` to the access, which refuses a note as `changeNote` does.
- **The version of a body** (ADR 0015). The site hashes it with `node:crypto`, which the Obsidian plugin does not ask Node for. The caller gives the function, `versionOf`: a version only has to differ when the body does.

## Considered Options

- **`readForEdit` as an optional function of `VaultAccess`:** rejected. An access without it would need a fallback, which would show a damaged text and answer it as a good one. As a type of its own, an access that lacks it still serves the projects, and does not compile here.
- **Reading through `changeNote`, with a change that gives the same text back:** rejected. It has the right refusals, but a read would take the path of a write: the Obsidian plugin saves the open editors first.
- **A sha-256 written in JavaScript:** rejected. It is code to keep for a value nobody reads.
- **The web's `crypto.subtle`:** rejected. It is asynchronous, and the body is compared inside the change of a note, which is synchronous (ADR 0040).
- **zod in the Obsidian plugin too:** rejected. There a request comes from code built with the plugin and checked by its types, not from a frame. zod would only add weight.

## Consequences

- The API version is held by `answerPlugin`, not by the schema: a v1 plugin that sends a v2 request is refused with the same answer as before, on the site and elsewhere.
- The limits on a request's size (the length of a text, the number of properties) and on the names of properties are the site's check alone. A caller without it relies on its types, and on the note being read back before a write (ADR 0010).
- A note that changes again while its write starts over is refused by the site's writer alone, so `plugin-requests.ts` answers that conflict.
- `vaultSegments` stays in `src/shared/vault-path.ts`, now free of the file system; what follows links on the disk is in `resolve-vault-path.ts`.
- `plugin-imports.test.ts` follows the imports of both modules.
