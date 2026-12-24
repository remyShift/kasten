# What the plugin takes reads no file, starts no program and evaluates no code

Obsidian's review of the plugin that builds from Kasten's sources (ADR 0038) warns about three things its bundle can do: read files outside Obsidian, start programs, and run code made from text. All three came from Kasten. The modules the plugin takes now do none of them, and the site, which needs the first two, keeps them in modules of its own.

- **Obsidian's settings** are worked out by `obsidianSettingsFrom`, which gets each file's text from a reader its caller gives. The site's reader reads the disk (`readObsidianSettings`); the plugin's asks Obsidian.
- **Creations without git** are counted by `creationsByFileDate` in `src/vault-index/day-counts.ts`, from the birth times the index keeps. The site still reads the git history first and falls back on this count (ADR 0026); the plugin has only this count, unless its user names a git (ADR 0050). `activity.ts`, which looks for the history on the disk, is the site's alone.
- **YAML** is read by `readYaml` in `src/vault-index/yaml.ts`, with js-yaml 4. gray-matter, which it replaces, brings a JavaScript engine that calls `eval`, reads files, and depends on js-yaml 3, which builds functions from text. js-yaml 4 follows YAML 1.2 for numbers, where notes have always been read as YAML 1.1: `12:30` in base 60, `017` in octal, `1_000` as a thousand. `readYaml` gives it back the older numbers, so a note's properties do not change with the parser.

## Considered Options

- **Hiding the calls from the review** (names built at run time, code split up): rejected. The warnings are right, and the point is that the plugin cannot do these things.
- **Replacing the modules when the plugin is built:** rejected, as in ADR 0038.
- **js-yaml 5:** tried, and rejected. Its parser is a new one: it refuses a template whose variables are not filled in (`title: {{title}}`) and an inline list closed at the start of its own line. Both were read until now.
- **The `yaml` package:** rejected. It is under the ISC licence, and the plugin's build accepts only MIT.
- **YAML 1.2's numbers, js-yaml 4's own:** rejected here. `12:30` would read as text, which is better in itself, but properties would change type in existing notes; it is a change to make for its own sake, if at all.

## Consequences

- `plugin-imports.test.ts` follows the imports of the modules the plugin reads the vault with, and fails if one reaches `fs` or `child_process`. `obsidian-settings.ts` still imports `fs` for the site: the plugin's build drops that import with the function that uses it.
- `@types/js-yaml` is a dependency, not a development one: the plugin type-checks the sources the package ships.
- In a vault with a git history, the loan card can stamp other numbers in the plugin than on the site: a clone or a copy gives every file a new birth time, and a deleted note is no longer counted.
- js-yaml 4 is stricter on YAML that was never valid, and the whole frontmatter then cannot be read: a property indented with a tab (`<tab>due: ...`), an empty item in an inline list (`[a,, b]`), a lone `?` as a value (`rating: ?`), two properties on one line (`title: "a" tags: b`), or more than 100 levels of nesting.
- It reads some YAML better: quoted text over several lines keeps one space, not two, where a line ended with one; an anchor or a tag can come before a property's name; an alias to an empty value is empty.
- js-yaml 4 is the maintained `v4-legacy` line, not the latest.
