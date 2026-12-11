# CQRS and vertical slices, no tactical DDD

The vault's markdown files are the write model and the only source of truth; the SQLite index is a read model rebuilt from them, and the writer is the only way to change them. Code is organised by feature (one vertical slice per page) on top of `vault-index` (read side), `authoring` (write side) and `archivist`. Ports are introduced only when a test or a second implementation needs them, never upfront. Shared code is duplicated up to three uses before being extracted into `shared/`.

## Considered Options

- **Hexagonal or Clean architecture with tactical DDD (aggregates, entities, repositories):** rejected. The domain has almost no business invariants to protect and the files are owned by Obsidian, so these building blocks would add layers without guarding anything.
- **Layers by technical role (`engine/`, `server/`):** rejected, it spreads every feature across folders and couples features horizontally.
