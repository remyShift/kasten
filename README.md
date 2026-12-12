# Kasten

A local companion to an Obsidian vault. It reads the vault, shows it as a drawer of index cards (a morning desk, folders, a corkboard graph, statistics) and answers questions about it through an archivist backed by a local model or Claude.

The app knows nothing about a specific vault: everything vault-specific lives in a config file outside the repository, or is read from Obsidian's own settings.

## Requirements

- Node 22 (see `mise.toml`) and pnpm
- An Obsidian vault on the same machine

## Setup

```bash
pnpm install
mkdir -p ~/.config/kasten
cp config.example.json ~/.config/kasten/config.json   # then edit vaultDir and the rest
pnpm dev
```

`KASTEN_CONFIG` overrides the config path, `KASTEN_CACHE_DIR` the index location (default `~/.cache/kasten`), `KASTEN_DATA_DIR` where the archivist's history is kept (default `~/.local/share/kasten`).

## Configuration

| Key | Meaning | Default |
|---|---|---|
| `vaultDir` | Vault folder, relative to the config file or absolute | required |
| `owner` | Name shown on the drawer plate | empty |
| `locale` | Locale of the vault's file names, e.g. month names in daily note paths (`en`, `fr`); not the interface language | `en` |
| `drawers` | `"auto"` (one per top-level folder) or a list of `{ label, folder, key }` | `"auto"` |
| `exclude` | Glob patterns of notes to ignore | Obsidian's templates |
| `daily` | `{ folder, pathFormat }` for daily notes, in Obsidian date tokens | Periodic Notes or Daily notes settings |
| `captureFolder` | Where captures and accepted drafts land | Obsidian's new note folder |
| `captureTemplate` | Vault path of a template (Obsidian's `{{title}}`, `{{date}}`, `{{time}}` syntax) that captures and accepted drafts start from; the text follows it after a blank line | none |
| `shelves` | Lists shown on the desk: `{ label, folder, dateFormat }` | none |
| `projects` | `{ folder, columns, template, timeline }`: the folder whose subfolders are projects (a task is a note inside one with a `status` property, see `docs/adr/0010-tasks-are-notes.md`); the columns of every board unless a project note lists its own in a `columns` property; the vault path of the template every new task starts from unless a project note links its own in a `template` property (`docs/adr/0012-task-template.md`); and `timeline: { start, end }`, the names of the date properties that place a task on the timeline | the shallowest folder named `projects` or `projets`; columns To do, In progress, Done in the vault's `locale`; no template; `start` and `due` |
| `activity` | `auto`, `git` (read-only `git log`) or `mtime` | `auto` |
| `semanticSearch` | An MCP server exposing a search tool that returns text mentioning note paths: `{ command, args, tool, queryArgument, limitArgument }` (argument names default to `query` and `limit`) | disabled |
| `archivist` | How the archivist answers: `defaultMode` (`search`, `local` or `claude`), `local: { url, model, options }` for any OpenAI-compatible chat completions endpoint (`options` are extra request fields, e.g. `{ "reasoning_effort": "none" }` so a reasoning model served by Ollama answers without thinking first; they may change `temperature`, 0.2 by default, while `model`, `stream` and `messages` stay the app's), `claude: { model, command }` for `claude -p` on your own subscription (`command` defaults to `claude`). `instructions` is free text added to the system prompt of every mode, e.g. a tone or a form of address. A mode without its block is not offered; `search` only shows the notes found, without a model | `search` only |

The interface is in French or English. It follows the browser (French if it prefers French over English, English otherwise) until the FR/EN toggle in the header picks one, which a cookie then keeps (see `docs/adr/0008-interface-language.md`).

## Writing to the vault

The app writes only on an explicit action: a capture from the header, an accepted archivist draft, today's daily note from the desk, an edit saved from a note page, or a change on the projects pages (a card moved, a task created or its properties edited, a project created, its columns, its task template or its Obsidian view). New daily notes start from the template set in Obsidian's Daily notes (or Periodic Notes) settings and fill it as the Daily notes plugin does: `{{date}}` and `{{title}}` are the note's name (when the daily format includes folders, such as `YYYY/MMMM/YYYY-MM-DD`, only its last segment is used, so no folder path ends up in the note), `{{time}}` is `HH:mm`, `{{date:FORMAT}}` formats the note's date, and `{{yesterday}}`, `{{tomorrow}}`, `{{date+1d:FORMAT}}` or `{{date-1w:FORMAT}}` shift it. The capture template follows the Templates plugin instead: `{{date}}` and `{{time}}` use the formats of Obsidian's Templates settings. An edit is refused when the note changed on disk since it was opened (see `docs/adr/0007-edit-conflicts.md`): reload the note or copy your text, nothing is merged.

On the projects pages, a change to a task is checked property by property: it is refused when one of the properties it changes was changed in Obsidian since the board was shown, and the board reloads. A project without a projects folder starts one, named `Projects` or `Projets` after the vault's `locale`. Each project can get an Obsidian Bases file (`<project>/<project>.base`, a kanban view grouped by `status` and a table of every task) when it is created or from its board; the app writes it once and never changes it afterwards (see `docs/adr/0011-writer-creates-bases-files.md`). Bases kanban views need Obsidian 1.14 or later.

## Development

Next.js 16, React 19, TypeScript, SQLite (better-sqlite3) for the index, Tailwind CSS v4 for styling.

```bash
pnpm lint
pnpm typecheck
pnpm test        # unit tests (Vitest)
pnpm e2e         # end-to-end tests (Playwright) on a copy of the fixture vault
```

CI runs the same four on every pull request. Architecture decisions live in `docs/adr/`, the project's vocabulary in `GLOSSARY.md`, the design system (tokens, primitives, dark mode) in `docs/design-system.md`. Interface text is in `src/shared/i18n/` (`fr.ts` and `en.ts`, same keys). `CLAUDE.md` sums up the rules for coding agents.
