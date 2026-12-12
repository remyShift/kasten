# Every write goes through a single writer

Obsidian, its sync and possibly git touch the same files, so a write from the app must never overwrite a change made elsewhere. A single module writes to disk: it writes a temporary file then renames it, refuses to write if the file changed since it was read, refuses any path outside the vault or inside a hidden folder, and only writes after an explicit user action. The app never runs a git command that writes; reading `git log` is allowed for statistics.

The config file, outside the vault, has a writer of its own on the same terms (ADR 0018).
