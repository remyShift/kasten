# A pinned tab names only a folder; how its views read the folder lives in the project note

A pinned tab (ADR 0012) carried in the config, next to its folder, the view it opens on, the days before a follow-up by status and a colour by status (ADR 0016). The code knows no status by name, but the settings page made those three choices look like the settings of a job search, and they described the folder's content from outside the vault. A pinned tab in the config is now only `{ label, folder }`. What the views make of the folder is the folder's own business, written in its project note (`<folder>/<name>.md`), where `columns` already lives (ADR 0010): `view`, the view the tab opens on; `followUp`, the days a task may stay in a status before it is due, a list of text with one `Status: days` per entry (`"Applied: 7"`), split at the last colon so Obsidian's properties panel shows and edits it; and `colors`, the list ADR 0020 already reads to colour the board's columns, so one property colours a folder's statuses on its board and on its tab. A project note without them gets the defaults: the arrivals view, no follow-ups, each status coloured by its position.

This is the first step towards views described by data rather than by code. Kasten is self-hosted, one instance per user as Obsidian is, so a user whose folder needs another view gets it from parameters in the vault, never from code written for one user. A view that no parameter can express becomes a new view type, offered to every vault.

ADR 0031 brings in plugins: the views below moved into the job search plugin, which reads `view`, `followUp` and `colors` from the same project note, and a view made for one use is now written as a plugin rather than a core view type. The core reads neither `view` nor `followUp`; `colors` stays the board's (ADR 0020), and the config still refuses the three on a pinned tab.

## Considered Options

- **Keeping the three settings in the config, edited from the settings page:** rejected. They describe one folder's content, not the app, and the page presented them as the settings of every pinned tab.
- **Keeping them in the config, changed by hand only:** rejected. The settings page exists so the config is not edited by hand (ADR 0018), and it would hold keys the page hides.
- **A page made for one user's job search:** rejected again by ADR 0003, as ADR 0012 did.
- **Views written as code plugins, or in a fork:** not now. A self-hosted instance could run its owner's plugins, but no second user has yet asked for a view the parameters cannot give, and a plugin interface would have to be kept stable from its first version.
- **YAML maps in the project note (`colors: { Rejected: red }`):** rejected. Obsidian keeps them but its properties panel cannot edit a nested object, so the settings would be editable only in the source view.

## Consequences

- ADR 0012's `{ label, folder, view, followUp }` and ADR 0016's `colors` in the config no longer hold: the config refuses `view`, `followUp` and `colors` on a pinned tab when it loads, with a message that names the project note, rather than dropping them unseen. A config written before has to be moved by hand once; the settings page shows the refusal in the tab's card.
- Any project note may carry these properties. A board reads `colors` (ADR 0020) and ignores `view` and `followUp`; a pinned tab reads all three, so ADR 0020's last consequence, that a pinned project's statuses take their colours from the config, no longer holds.
- They are edited in Obsidian. A form on the pinned page can come later, through the property writer (ADR 0010).
- A status with a colon in its name still works, since entries split at the last colon. An entry with no colon, a number of days that is not a whole number above zero, or a colour outside the palette is left out, as ADR 0020 does for `colors`: the note belongs to the user, so it is never refused the way a config is.
