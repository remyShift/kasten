# A board shows ten columns at most

A board read at a glance holds a handful of columns; nothing stopped one from holding hundreds, from a project note edited in Obsidian or from tasks whose statuses no column names, each of which opens its own (ADR 0010). A board now shows its first ten columns, `MAX_COLUMNS` in `src/shared/limits.ts`: its own columns first, then the stray statuses, as before, up to ten. The columns past the tenth and the tasks in them are drawn neither on the board nor on the timeline, and their panel does not open; the project's header says how many columns and tasks stay out of sight, and how to bring them back (fewer columns in the project note, or another status for those tasks). The tasks stay in the read model, so the API still finds them, as the parent of a new sub-task or for a deletion. Every write that sets columns refuses more than ten: the columns editor lists every column the project note names, stops adding rows at ten, and saves a change of columns only once ten at most are left, saying how many to remove; `PATCH /api/projects` answers 400, and the config's `projects.columns` is invalid past ten.

## Considered Options

- **A last "Others" column gathering the hidden tasks:** rejected by the owner. A column no card can be dropped in, holding tasks of many statuses, reads as one more column rather than as a board to fix.
- **No limit on reading, only on writing:** rejected. The project note is also written from Obsidian, so a board could still grow past anything the app writes.
- **Fifty columns, the earlier write limit:** rejected. Fifty columns of 240px no longer fit any screen; the owner set ten.

## Consequences

- The last column shown is the done column when the project note names more than ten: a task counts as done there, not in a column that is not drawn.
- The Obsidian view written from a board (ADR 0013) holds its ten columns.
- A pinned tab (ADR 0012) lists tasks rather than columns: it counts and filters every status of its tasks, past ten.
- A config naming more than ten columns no longer loads, with the same schema error as any invalid key.
