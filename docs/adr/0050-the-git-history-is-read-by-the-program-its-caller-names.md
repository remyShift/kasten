# The git history is read by the program its caller names

The Obsidian plugin counts the notes of each day from the dates of their files (ADR 0039), which a `git clone` or a sync can make all the same. It will offer to count them from the vault's git history instead, for a user who turns that on and gives the whole path of their git. What reads the history was in `activity.ts`, which also looks for a `.git` on the disk and started `git` by its bare name. It is now in `src/vault-index/git-history.ts`, which asks Node for `child_process` and `util` alone: `readGitActivity`, `readGitCreations` and `readGitHead` take the program and the time they may take, and `gitDays` keeps the days read until the next commit. The site names no program and gets `git`, found in its `PATH` as before.

## Considered Options

- **Looking for git in the `PATH` in the plugin too:** rejected. An app opened from the Dock has a short one, and on a Mac without Apple's developer tools `git` opens a window to install them. A path the user typed starts nothing they did not choose.
- **A copy of the parsing in the plugin:** rejected, as in ADR 0038. Both must count a note once a day, and a moved note only once.
- **The cache left to the site:** rejected. A vault with automatic commits is as slow to read in Obsidian, and the cache touches no file.

## Consequences

- `gitDays` fails when git cannot be started or the folder has no history, and gives null when the history cannot be read or takes more than 5 seconds. The caller falls back on the dates of the files in both cases, as `activity.ts` does.
- A history too slow to read is not tried again before the next commit, even with another program.
- Whether the vault has a history is asked of git, in `gitDays`: only the site looks for a `.git` first, for its `auto` setting (ADR 0026).
- `plugin-imports.test.ts` fails if the module asks Node for anything else.
