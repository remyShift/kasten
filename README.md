# Kasten

**Your Obsidian vault, filed like an old library card catalogue.**

Kasten is a local companion to an Obsidian vault. It reads the vault, shows it as a drawer of index cards (a morning desk, folders, a corkboard of links, project boards, statistics) and answers questions about it through an archivist backed by a local model or Claude. It runs on your machine, for you alone, and only writes to the vault when you ask it to.

https://github.com/user-attachments/assets/aa34b818-18f5-4921-93e9-d172d2899650

<p align="center"><sub>52 seconds on a demo vault: the desk, a search for a card, the corkboard, a task dragged across a project board and a question answered by the archivist. <a href="docs/media/demo.mp4">Download the video</a>.</sub></p>

The app knows nothing about a specific vault: everything vault-specific lives in a config file outside the repository, or is read from Obsidian's own settings.

## A tour of the cabinet

Every screenshot below comes from a fictional demo vault.

### The desk

What matters this morning: a question card for the archivist, today's daily note, the notes you touched last, the one you wrote six months ago, the most cited ones, the orphans waiting for a link, the shelves you keep an eye on (an overdue item turns red), and a loan card stamped with the notes you created each month of the last year.

<img src="docs/media/desk-light.png" alt="The desk, Kasten's home page">

### Notes and the corkboard

A note reads like an index card, with its backlinks and outgoing links beside it, and can be edited in place. The corkboard pins it in the middle of its links, as many hops away as you like, or among the notes of its folder and the folders above, up to the whole vault; drag and zoom to wander around, as in Obsidian's graph view, and a click recentres on a neighbour.

<table>
  <tr>
    <td width="50%">
      <img src="docs/media/note-light.png" alt="A note page with its backlinks">
    </td>
    <td width="50%">
      <img src="docs/media/corkboard-light.png" alt="The corkboard, a graph of links centred on one note">
    </td>
  </tr>
</table>

### Projects

A project is a folder, a task is a note with a `status` property: no database, nothing Obsidian cannot read. Each project gets a board whose columns you name and colour, and a timeline drawn from the tasks' dates. Dragging a card writes its new status to the note.

<table>
  <tr>
    <td width="50%">
      <img src="docs/media/board-light.png" alt="A project board with coloured columns">
    </td>
    <td width="50%">
      <img src="docs/media/timeline-light.png" alt="A project timeline">
    </td>
  </tr>
</table>

Any folder can also be pinned as a header tab of its own, a drawer of just that folder. What you follow over time (job offers, clients, leads) gets more from a plugin: its notes by arrival day, their history and the ones due for a follow-up. See [Pinned projects](#pinned-projects) and [Plugins](#plugins).

<img src="docs/media/pinned-light.png" alt="A folder seen by day of arrival, as the Tracking plugin shows it">

### The archivist

Ask a question in plain words. The archivist searches the vault, answers with links to the notes it used, and lists its sources, cited or only consulted. It answers by search alone, with a local model (any OpenAI-compatible endpoint, such as Ollama) or with Claude through `claude -p` on your own subscription; only the modes you configure are offered.

<img src="docs/media/archivist-light.png" alt="The archivist answering a question with linked sources">

### The registers

The statistics: cards, words, links, orphans, a calendar of every day you touched the vault (from its git history when it has one, else from modification times), and an inventory by drawer.

<img src="docs/media/registers-light.png" alt="The registers, Kasten's statistics page">

Also in the header: a search over every card (<kbd>⌘</kbd> <kbd>K</kbd>), a quick capture into your capture folder, the settings page, the lamp (dark mode) and a French / English toggle.

## How it stays out of your way

- **Local only.** The server binds to 127.0.0.1 and refuses any request whose Host is not a loopback name, or that tries to write from another site's page (`docs/adr/0005-loopback-only.md`).
- **The vault stays the source of truth.** Kasten keeps a SQLite index it can rebuild at any start; it writes to the vault only on an explicit action, and refuses to save over a note that changed on disk since you opened it (see [Writing to the vault](#writing-to-the-vault)).
- **No model you did not ask for.** Without an `archivist` block the archivist only searches. With Claude, the excerpts it found are sent through your own `claude` CLI; with a local model they only go to the endpoint you configured (`docs/adr/0006-default-archivist.md`).
- **Any vault.** No folder name, date format or language is baked in: drawers, daily notes and templates come from your config, then from Obsidian's own settings.

## Getting started

### Requirements

- Node 26 or later, on macOS or Linux (Windows is not supported yet)
- An Obsidian vault on the same machine
- Optional: the `claude` CLI signed in to your own subscription, or any OpenAI-compatible endpoint such as Ollama, for the archivist to answer with a model, and an MCP server for semantic search (see Configuration). Without them the archivist answers by search alone.

### Start

```bash
npx @remyshift/kasten
```

Then open http://127.0.0.1:3141. `--port` picks another port (`npx @remyshift/kasten --port 4000`), and `npm install -g @remyshift/kasten` keeps a `kasten` command installed. Kasten listens on this machine only and runs until Ctrl+C.

On a first run there is no config file yet: every page shows a dialog that asks for the vault folder, the one you open in Obsidian (it holds `.obsidian/`), and cannot be closed until one is given. Kasten checks the folder, writes `~/.config/kasten/config.json` with it (creating the file and its folder), and opens the vault without a restart. The same dialog comes back when the config names no vault, or a folder that is no longer there. Everything else is set on the settings page, or by hand from `config.example.json` (see `docs/adr/0023-a-missing-vault-is-chosen-in-a-dialog-that-cannot-be-dismissed.md`). A config file that is not valid JSON is left to you: every page says which file to fix and why.

`KASTEN_CONFIG` overrides the config path, `KASTEN_CACHE_DIR` the index location (default `~/.cache/kasten`), `KASTEN_DATA_DIR` where the archivist's history is kept (default `~/.local/share/kasten`); a relative path is read from the folder you start Kasten in. `KASTEN_TODAY` (`YYYY-MM-DD`) sets the day a project's timeline is drawn around instead of today; the e2e suite sets it so the timeline of its fixture vault stays the same as time passes.

### Where it keeps things

Outside the vault, Kasten keeps three things: its config (`~/.config/kasten/config.json`), the index (`~/.cache/kasten`, rebuilt at every start) and the archivist's history (`~/.local/share/kasten`). An update keeps them (see `docs/adr/0030-a-later-version-reads-what-an-earlier-one-wrote.md`). To remove Kasten, delete these three and, if you installed it, run `npm uninstall -g @remyshift/kasten`; the notes it wrote into the vault stay there, as notes of your own.

## Configuration

The settings page (`/settings`, the sliders in the header; its Plugins and Advanced tabs open from `?tab=plugins` and `?tab=advanced`) edits this file and applies it without a restart, except `vaultDir`, which waits for the next start. The keys that run a command, pick what it runs or send the vault elsewhere (`semanticSearch.command`, `args`, `tool`, `queryArgument` and `limitArgument`, `archivist.claude.command`, `archivist.local.url`) are only changed by hand (see `docs/adr/0018-settings-page-writes-the-config.md`).

| Key | Meaning | Default |
|---|---|---|
| `vaultDir` | Vault folder, relative to the config file or absolute | required |
| `owner` | Name shown on the header's plate, after KASTEN | empty |
| `locale` | Locale of the vault's file names, e.g. month names in daily note paths (`en`, `fr`); not the interface language | `en` |
| `drawers` | `"auto"` (one per top-level folder) or a list of `{ label, folder, key }` | `"auto"` |
| `exclude` | Glob patterns of notes to ignore | Obsidian's templates |
| `daily` | `{ folder, pathFormat }` for daily notes, in Obsidian date tokens | Periodic Notes or Daily notes settings |
| `captureFolder` | Where captures and accepted drafts land | Obsidian's new note folder |
| `captureTemplate` | Vault path of a template (Obsidian's `{{title}}`, `{{date}}`, `{{time}}` syntax) that captures and accepted drafts start from; the text follows it after a blank line | none |
| `shelves` | Lists shown on the desk: `{ label, folder, dateFormat }` | none |
| `projects` | `{ folder, columns, template, templateMode, timeline, tasksFolder }`: the folder whose subfolders are projects (a task is a note inside one with a `status` property, see `docs/adr/0010-tasks-are-notes.md`); the columns of every board, ten at most, unless a project note lists its own in a `columns` property (a board shows ten of them at most, see `docs/adr/0027-a-board-shows-ten-columns-at-most.md`; the property may give a column its colour in a `colors` list, each item `Status: colour` with a colour of the status palette (orange, blue, green, purple, grey, ochre, teal, red), see `docs/adr/0020-a-project-colours-its-columns-in-its-project-note.md`); the vault path of the general template every new task starts from, else the note `Task template` (`Modèle de tâche` in a French vault) at the root of the projects folder when there is one; `templateMode`, `merged` to complete it with the one a project note links in a `template` property, whose values win, or `single` to use the general one alone (`docs/adr/0014-task-template.md`, `docs/adr/0022-a-setting-picks-one-task-template-or-a-template-per-project.md`); `timeline: { start, end }`, the names of the date properties that place a task on the timeline; and `tasksFolder`, the folder of each project a task created from the board goes into, `""` for the project itself (tasks are read at any depth of the project wherever they sit, see `docs/adr/0017-tasks-folder.md`) | the shallowest folder named `projects` or `projets`; columns To do, In progress, Done in the vault's `locale`; the default general template when it exists, `merged`; `start` and `due`; `Tasks`, or `Tâches` when `locale` is French |
| `projects.pinned` | Folders shown as header tabs of their own, each a drawer of its folder, see [Pinned projects](#pinned-projects): a list of `{ label, folder }`. `folder` is any folder of the vault, inside the projects folder or not (see `docs/adr/0012-pinned-projects.md`). The config refuses `view`, `followUp` and `colors` on a tab: they belong to the folder's project note, where the Tracking plugin reads them (see `docs/adr/0021-a-pinned-tab-is-only-a-folder.md`) | none |
| `pluginRegistry` | The address of the plugin registry's index the settings page installs from, see [Plugins](#plugins). Only changed by hand: the page shows it and leaves it alone (`docs/adr/0033-plugins-are-installed-from-a-registry-the-owner-reviews.md`) | `https://raw.githubusercontent.com/remyShift/kasten-plugins/main/plugins.json` |
| `plugins` | The plugins activated on the settings page, by id: `{ tabLabel, folder, hash, settings }`, written there when you activate one, see [Plugins](#plugins) | none |
| `tabs` | The header tabs' order and the ones hidden, set on the settings page: `{ order, hidden }`, two lists of tab ids, `desk`, `drawer`, `corkboard`, `projects`, `archivist`, `registers`, `pinned:<folder>` and `plugin:<id>`. A tab `order` does not name comes after those it names; a hidden tab still opens from its address, and the settings button stays in the header (see `docs/adr/0032-the-config-orders-and-hides-the-header-tabs-by-id.md`) | every tab, sections first, then pinned folders, then plugins |
| `activity` | Where the desk and registers count from: `auto`, `git` (read-only `git log`) or `mtime` (modification and birth times of the files) | `auto` |
| `semanticSearch` | An MCP server exposing a search tool that returns text mentioning note paths: `{ command, args, tool, queryArgument, limitArgument }` (argument names default to `query` and `limit`) | disabled |
| `archivist` | How the archivist answers: `defaultMode` (`search`, `local` or `claude`), `local: { url, model, options }` for any OpenAI-compatible chat completions endpoint (`options` are extra request fields, e.g. `{ "reasoning_effort": "none" }` so a reasoning model served by Ollama answers without thinking first; they may change `temperature`, 0.2 by default, while `model`, `stream` and `messages` stay the app's), `claude: { model, command }` for `claude -p` on your own subscription (`command` defaults to `claude`). `instructions` is free text added to the system prompt of every mode, e.g. a tone or a form of address. A mode without its block is not offered; `search` only shows the notes found, without a model | `search` only |

The interface is in French or English. It follows the browser (French if it prefers French over English, English otherwise) until the FR/EN toggle in the header picks one, which a cookie then keeps (see `docs/adr/0008-interface-language.md`).

## Writing to the vault

The app writes only on an explicit action: a capture from the header, an accepted archivist draft, today's daily note from the desk, an edit saved from a note page, or a change on the projects pages (a card moved, a task created in its project's tasks folder, its properties edited or the task deleted where Obsidian's "Deleted files" setting sends it (`docs/adr/0019-a-task-is-deleted-the-way-obsidian-deletes-a-note.md`), a project created, its columns, its task template or its Obsidian view, the general task template at its default place). New daily notes start from the template set in Obsidian's Daily notes (or Periodic Notes) settings and fill it as the Daily notes plugin does: `{{date}}` and `{{title}}` are the note's name (when the daily format includes folders, such as `YYYY/MMMM/YYYY-MM-DD`, only its last segment is used, so no folder path ends up in the note), `{{time}}` is `HH:mm`, `{{date:FORMAT}}` formats the note's date, and `{{yesterday}}`, `{{tomorrow}}`, `{{date+1d:FORMAT}}` or `{{date-1w:FORMAT}}` shift it. The capture template follows the Templates plugin instead: `{{date}}` and `{{time}}` use the formats of Obsidian's Templates settings. An edit is refused when the note changed on disk since it was opened (see `docs/adr/0007-edit-conflicts.md`): reload the note or copy your text, nothing is merged.

On the projects pages, a change to a task is checked property by property: it is refused when one of the properties it changes was changed in Obsidian since the board was shown, and the board reloads. A project without a projects folder starts one, named `Projects` or `Projets` after the vault's `locale`. Each project can get an Obsidian Bases file (`<project>/<project>.base`, a kanban view grouped by `status` and a table of every task) when it is created or from its board; the app writes it once and never changes it afterwards (see `docs/adr/0013-writer-creates-bases-files.md`). Bases kanban views need Obsidian 1.14 or later.

## Pinned projects

A folder the config pins under `projects.pinned` gets a header tab of its own, at `/pinned/<label as a slug>`: a drawer of that folder, its notes and its subfolders, nothing above it (`docs/adr/0031-a-plugin-is-a-tab-run-in-a-sandboxed-frame-that-reads-only-its-folder.md`). A pinned folder with no note yet says so. `folder` is matched as written, case included, as for shelves. Following its notes over time is a plugin's: see [Plugins](#plugins).

## Plugins

A plugin is a folder in `plugins/<id>/` under Kasten's data folder (`~/.local/share/kasten`, or `KASTEN_DATA_DIR`), with its `manifest.json` and its files, installed from the registry or put there by hand. The settings page lists every plugin found there and why one cannot run; activating one there gives it a header tab, a label and the one vault folder it may read and change, and records a hash of its files: a plugin whose files change afterwards is not served until you accept them on the same page (`docs/adr/0031-a-plugin-is-a-tab-run-in-a-sandboxed-frame-that-reads-only-its-folder.md`).

The settings page also installs plugins from a registry, a repository whose every plugin, and every version of it, was read through before being listed (`docs/adr/0033-plugins-are-installed-from-a-registry-the-owner-reviews.md`). Open it from the page's plugin marketplace: Kasten then fetches the registry's index, and nothing before. Installing downloads the plugin's archive, checks its files against the hash the registry pinned and writes nothing unless they match; the plugin then shows with the others, still to activate. The marketplace updates and removes only the plugins it installed, and only while their files are those it wrote: a folder you put or changed by hand is yours. A plugin is removed once deactivated. To submit a plugin, see the registry's README: [remyShift/kasten-plugins](https://github.com/remyShift/kasten-plugins).

A plugin runs in a sandboxed frame: it cannot reach Kasten's pages, the rest of the vault, the config or the network, and it changes the notes of its folder only through Kasten, refused when a note changed meanwhile. Most plugins change properties only; one that also rewrites the text of notes and creates new ones says so on its card before you activate it (`docs/adr/0035-a-version-2-plugin-writes-the-text-of-its-folder-s-notes-and-creates-new-ones.md`). What it reads of its folder, though, it could carry away: only activate a plugin whose code you trust.

### The Tracking plugin

A small CRM over one folder: job offers, clients, leads, anything that arrives, moves through statuses and needs a follow-up, one note each.

Kasten comes with no plugin installed. On the settings page's Plugins tab, open the registry, install "Tracking", activate it on the folder that holds what you follow, and save. Its tab has three views:

- **By arrival day**: every task under the day it arrived, the date of the first entry of its `history`, else the day its note was last modified (marked `≈`). It filters by status and by the value of any of the tasks' own properties (all but `status`, `history` and `parent`).
- **History**: every status change of every task, day by day, read from `history`. A status changed outside the app has no entry: it shows on the day the note was last modified, marked `≈`.
- **Follow-ups**, offered once the project note sets `followUp`: the tasks still in one of its statuses after that many days, counted from the last entry of their `history` when it names that status, else from the day the note was last modified (no history, or a status changed outside the app).

A note of the folder with no `status`, or one that is neither a text nor a number, is left out: the tab says how many there are, and lists them. The counts and the status filter show every column you named, in the project note or the config; with Kasten's default columns, only the statuses in use. The plugin knows these defaults by their names: if the config's `projects.columns` starts with the same three (`To do`, `In progress`, `Done`, or `À faire`, `En cours`, `Fait`), name the columns in the project note to keep the empty ones in view.

Each task is a card behind a tab of its status colour: a click on it pulls out its properties, typed on ruled lines, and the dates of its status changes. Its status can be changed from the tab, among the board's columns: the change is written to the note, dated at the end of its `history`, and refused when the status changed on disk meanwhile.

The plugin reads its folder as any project (`docs/adr/0010-tasks-are-notes.md`): one note per thing followed, with a `status` property naming one of the columns, which the project note `<folder>/<folder name>.md` lists in a `columns` property. The same note sets how the plugin reads the folder (`docs/adr/0021-a-pinned-tab-is-only-a-folder.md`), each property optional: `view`, the view the tab opens on (`arrivals`, the default, `history`, or `followUps` once `followUp` is set); `followUp`, a list of `Status: days` items, the days a task may stay in a status before it is due for a follow-up; `colors`, a list of `Status: colour` items, the board's column colours (`docs/adr/0020-a-project-colours-its-columns-in-its-project-note.md`), which the plugin's statuses take too, a status without one taking the colour of its position. Items split at their last colon; one that does not read is left out. Any other property is the user's own and can be filtered on. A tool that writes these notes (a script, a scheduled routine) should create each one once, with its first `history` entry, and leave it alone afterwards: from then on its status and history are the user's.

For example, a job search where a routine files one note per offer in `Routines/Offers/`:

```json
"projects": {
  "pinned": [{ "label": "Job search", "folder": "Routines/Offers" }]
}
```

`Routines/Offers/Offers.md`, the project note:

```markdown
---
columns:
  - Found
  - Applied
  - Followed up
  - Interview
  - Rejected
view: arrivals
followUp:
  - "Applied: 7"
  - "Followed up: 7"
colors:
  - "Interview: green"
  - "Rejected: red"
---
```

`Routines/Offers/Acme - Frontend developer.md`, one offer:

```markdown
---
status: Found
company: Acme
position: Frontend developer
location: Lyon
category: Lyon
link: https://example.com/jobs/acme-frontend
history:
  - 2026-12-12 Found
---
What the offer says, in a few lines.
```

- **File name**: `<company> - <position>.md`, unique in the folder (it is the task's title), without the characters a file name or an Obsidian link cannot hold (`/ \ : * ? " < > | # ^ [ ]`).
- **`status`**: the first column (`Found`), written exactly as the project note writes it.
- **`history`**: one entry `YYYY-MM-DD <status>`, the day the offer was found; the plugin adds the next ones. Without it, the offer's arrival follows the note's last change, and its first status change from the plugin becomes its arrival.
- **Other properties** (`company`, `position`, `location`, `category`, `link`...) are free: any of them can be filtered on, and a property whose whole value is an `http` or `https` address is shown as a link.

Its source is in this repository, in `plugins/tracking/`. To run your own build from a clone (see [Development](#development)) instead of the registry's:

```bash
pnpm --filter @kasten-plugins/tracking build
rm -rf ~/.local/share/kasten/plugins/tracking
mkdir -p ~/.local/share/kasten/plugins
cp -R plugins/tracking/dist ~/.local/share/kasten/plugins/tracking
```

The same steps update it after a new build: the old files go first, so none is left behind, and the settings page then asks you to accept the new ones.

## Development

From a clone of the repository, with Node 26 (see `mise.toml`) and pnpm:

```bash
pnpm install
pnpm dev         # http://127.0.0.1:3000, reloading as you edit
pnpm build && pnpm start   # the server the npm package ships, run by its `kasten` command
```

Next.js 16, React 19, TypeScript, SQLite (`node:sqlite`, see `docs/adr/0028-the-index-runs-on-node-s-own-sqlite.md`) for the index, Tailwind CSS v4 for styling.

```bash
pnpm lint
pnpm format:check  # Prettier; `pnpm format` applies it
pnpm typecheck
pnpm test        # unit tests (Vitest)
pnpm e2e         # end-to-end tests (Playwright): the first run, then the suite, each on a copy of the fixture vault
```

The first run (`e2e/first-run.spec.ts`) needs a server with no config file: `playwright.first-run.config.ts` runs it on its own server, before the suite's. The e2e server listens on port 3100; `KASTEN_E2E_PORT=3101 pnpm e2e` runs the suite on another port, for instance while another checkout runs its own.

CI runs the same five on every pull request, and installs the packed tarball on Linux and macOS to run the first run against it (`.github/workflows/package.yml`). The README's screenshots and demo video live in `docs/media/`, taken from a fictional demo vault. Architecture decisions live in `docs/adr/`, the project's vocabulary in `GLOSSARY.md`, the design system (tokens, primitives, dark mode) in `docs/design-system.md`. Interface text is in `src/shared/i18n/` (`fr.ts` and `en.ts`, same keys). `CLAUDE.md` sums up the rules for coding agents.

### Releasing

A release is a pull request that raises `version` in `package.json`, then, once it is merged, a tag of that version on main: `git tag v0.2.0 && git push origin v0.2.0`. The tag stages the package on npm and opens a GitHub release whose notes list the pull requests merged since the last one; the version goes public once a maintainer approves it in the Staged Packages tab of npmjs.com, with 2FA. npm trusts `.github/workflows/publish.yml` to stage it (trusted publishing), so no token is stored anywhere, and the version carries its provenance.

## License

[MIT](LICENSE). Copies and forks keep the copyright notice.
