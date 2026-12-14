# A later version reads what an earlier one wrote

Once Kasten is published (ADR 0029), people update it with `npx` and keep their config and their archivist's history from one version to the next. Of what Kasten keeps outside the vault, the index (`graph.db`) is rebuilt at every start and dropped when its tables changed, so only two files must survive an update. The config: a key a version does not know is left alone, ignored when read and kept when the settings page saves (ADR 0018), so a config written by a later version still loads; a value this version cannot read refuses the whole config with a message naming the file and the field, rather than a guess. When a key is renamed or its value changes shape, the version that does it reads the old form too and writes the new one at the next save, and the change says so in its pull request. The history (`archivist.db`): it cannot be rebuilt from the vault, so it carries the version of its schema in SQLite's `user_version`, `HISTORY_SCHEMA_VERSION` in `src/archivist/history.ts`; a change to its tables raises the number and migrates a history from the number it finds, a history with none having the first version's tables.

## Considered Options

- **A version number in the config file:** rejected. The config is written by hand too, and a number there would be one more thing to get wrong; the keys themselves say which form they are in.
- **Refusing a config with keys this version does not know:** rejected. It would break every config written by a later version, and the settings page already keeps such keys.
- **Dropping the history when its tables change, as the index does:** rejected. It holds the user's past questions and answers, which nothing else can give back.

## Consequences

- A version stamps only a history that carries no number, and never lowers one: running an earlier version once must not make a later one migrate its own tables again.
- Going back to an earlier version is not supported for the history: a version meeting a `user_version` higher than its own may fail to write to it.
- A key mistyped in the config is ignored like a key from a later version, without a warning.
