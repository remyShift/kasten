# The index runs on Node's own SQLite

Kasten is meant to be installed with `npx`, from a build made once (the package task). The read model and the archivist's history ran on `better-sqlite3`, a native module: Next.js's standalone output copies the binary compiled for the machine that built it, so a package built on macOS fails on Linux, and every new Node version needs a new binary. Node 26, the version Kasten already requires, ships SQLite as `node:sqlite`. The index (`graph.db`) and the history (`archivist.db`) now open through it, behind `src/vault-index/sqlite.ts`: `openDatabase` opens a file, `selectAll` and `selectOne` give rows in the shape their caller names (SQLite does not type a row), `pluck` gives the first column of each row as `better-sqlite3`'s `pluck()` did, and `inTransaction` wraps a write in `BEGIN`/`COMMIT` and rolls it back on an error. The files on disk are the same SQLite files, so nothing is migrated.

## Considered Options

- **Keep `better-sqlite3`, installed on the user's machine:** rejected. The package would leave it out of the standalone copy and depend on it, so `npx` would download a prebuilt binary or compile one on every install, and fail on a platform or Node version without a prebuilt binary and without build tools.
- **One package per platform, each with its binary:** rejected. A release would build on every platform it supports, for a dependency Node now replaces.
- **A SQLite compiled to WebAssembly:** rejected. A larger download and slower queries, for nothing `node:sqlite` lacks; FTS5 and `bm25`, which the search uses, are in Node's build.

## Consequences

- `node:sqlite` is a release candidate in Node 26 (stability 1.2), not yet stable: a change to its API would reach Kasten with a Node update, and only `sqlite.ts` and the queries' parameters should need to follow.
- Node 26.11 renamed `DatabaseSync` to `Database` and kept the old name as an alias; `sqlite.ts` keeps the old name until `@types/node` knows the new one.
- Rows come back as objects without a prototype; nothing in the app relies on a row's prototype.
- No package needs a native build any more, so `pnpm-workspace.yaml` allows none.
