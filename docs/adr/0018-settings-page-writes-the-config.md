# The settings page writes the config file, and the app reloads it

The config file (ADR 0003) is edited by hand and read once at startup, so changing a pinned project's colours or the archivist's instructions means opening a JSON file and restarting the app. A settings page at `/settings` now edits it. A second writer, `src/settings/config-writer.ts`, writes that one file and nothing else, on the single writer's terms (ADR 0002, 0007): only after the user saves, refused when the file's sha-256 changed since the page read it, through a temporary file and a rename. It changes the JSON as it is on disk, not the parsed config, and checks the result against the config schema before writing. Once written, the app reloads its settings (the config, then `.obsidian/`) and rebuilds the index, so the change shows without a restart. `vaultDir` is the exception: the page saves it, and says the app must restart to use it.

## Considered Options

- **Writing through `src/authoring/writer.ts`:** rejected. Its guard that every path stays inside the vault is the point of it; a hole for one file outside the vault would weaken it for every caller.
- **Writing the parsed config back:** rejected. The schema drops keys it does not know and fills in defaults, so a save would lose what a newer version or the user added, and write defaults nobody chose.
- **Moving the config into the vault, so the existing writer handles it:** rejected. It moves a file every install already has, and a vault synced or versioned would carry the commands the config runs.
- **A restart after every save:** rejected. Settings are read per request from the index state, so swapping them is cheap; only the vault folder holds a watcher and a database.
- **Letting the page edit the keys that run something or send the vault elsewhere** (`semanticSearch.command` and `args`, `archivist.claude.command`, `archivist.local.url`): rejected. The page would turn any script injected into the app, by a note for example, into a command run on the machine. The page shows them and says where to change them. The search's `tool`, `queryArgument` and `limitArgument` are locked with them: the tool name picks which of the server's tools runs on every question, a reindex or a delete as well as a search, and a wrong argument name makes every search fail without a word, the archivist falling back on full-text search.

## Consequences

- ADR 0002 now has two writers, each confined to its own target: the vault for one, the config file for the other.
- A save rewrites the file with two-space indentation. Key order and keys the schema does not know are kept; JSON has no comments to lose.
- Saves run one at a time, and a reload never overlaps an index rebuild: the watcher rebuilds with the settings in effect, not the ones it started with.
- The config file is not watched: a change made by hand still needs a restart, or is applied with the next save from the page. Obsidian settings changed since startup are picked up the same way.
- A save whose reload fails is still a save: the file is written, and the page is not told to save again.
