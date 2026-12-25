# The panel's text editor is shared, its CodeMirror comes from the host

The Obsidian plugin showed the text of a task and sent the user to the note to change it, since ADR 0041 left the site's editor out for its weight. The owner now wants to edit there, as on the site. Measured again, the weight is not the editor's: Obsidian gives its plugins its own CodeMirror, so only the markdown language is left to bundle, 185 KB with the HTML, CSS and JavaScript it colours inside a note, 46 without them.

`PanelTextEditor` holds what the panel needs around an editor: the sheet, the conflict with a text changed meanwhile, the line breaks of the note. It takes the editor itself, `MarkdownEditor`, from its host. The site loads it once the user edits (`SiteTextEditor`), the plugin has it in its one file.

## Considered Options

- **An editor written for the plugin:** rejected. The conflict, its two ways out and the line breaks would be written twice, and part ways.
- **`PanelTextEditor` importing the editor itself:** rejected. The site would load CodeMirror with every board.
- **Obsidian's own editor in the panel:** not possible. Its public API opens a note in a tab and gives no editor to put elsewhere.

## Consequences

- `plugin-imports.test.ts` holds that the editor reaches React and CodeMirror (its parser, Lezer, included) alone, and what is around it React alone.
- A host may draw the editor in a shadow root of its own. The panel then looks for the focus inside it, to leave Escape to the text.
- The editor colours the markdown with the cabinet's own tokens, on both sides. Code inside a note keeps one colour, since its languages are what weighs.
