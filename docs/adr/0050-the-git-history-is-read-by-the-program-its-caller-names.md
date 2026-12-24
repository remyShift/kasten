# The git history is read by the program its caller names

The Obsidian plugin counts the notes of each day from the dates of their files (ADR 0039), which a `git clone` or a sync can make all the same. It will offer to count them from the vault's git history instead, for a user who turns that on and gives the whole path of their git. What reads the history was in `activity.ts`, which also looks for a `.git` on the disk and started `git` by its bare name. It is now in `src/vault-index/git-history.ts`, which asks Node for `child_process` and `util` alone: `readGitActivity`, `readGitCreations` and `readGitHead` take the program and the time they may take, and `gitDays` keeps the days read until the next commit. The site names no program and gets `git`, found in its `PATH` as before. The caller can also give git its environment, stop it, and bound its answer.

A repository has settings of its own, in the `.git/config` a synced or downloaded vault brings with it, and some name programs: with `log.showSignature` on, `git log` starts the `gpg.program` it finds there on each signed commit. A partial clone goes further: `git log -M` fetches the texts it lacks, from an address that can itself name a program. Every command therefore turns off the settings that start a program or fetch from an address, for the site as for the plugin.

## Considered Options

- **Looking for git in the `PATH` in the plugin too:** rejected. An app opened from the Dock has a short one, and on a Mac without Apple's developer tools `git` opens a window to install them. A path the user typed starts nothing they did not choose.
- **A copy of the parsing in the plugin:** rejected, as in ADR 0038. Both must count a note once a day, and a moved note only once.
- **Reading the repository's settings before trusting them:** rejected. The list of those that start a program grows with git, and the options of the command win over them.
- **The cache left to the site:** rejected. A vault with automatic commits is as slow to read in Obsidian, and the cache touches no file.

## Consequences

- `gitDays` fails when git cannot be started or the folder has no history, and gives null when the history cannot be read or takes more than 5 seconds. The caller falls back on the dates of the files in both cases, as `activity.ts` does.
- A history too slow to read is not tried again before the next commit, even with another program. One whose caller stopped it is: a caller waiting on that same reading starts its own.
- Whether the vault has a history is asked of git, in `gitDays`: only the site looks for a `.git` first, for its `auto` setting (ADR 0026).
- A partial clone that lacks the texts of moved notes has its creations counted by the dates of the files: git may not fetch them here.
- `plugin-imports.test.ts` fails if the module asks Node for anything else.
