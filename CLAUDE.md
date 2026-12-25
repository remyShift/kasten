@AGENTS.md

# Kasten

A local, single-user Next.js site over an Obsidian vault: it reads the vault, shows it as a filing cabinet ("Le Fichier": drawers, index cards, corkboard) and answers questions through an archivist. `README.md` covers setup and config keys, `GLOSSARY.md` the domain words: name things with its terms.

## Invariants

Each one has its ADR in `docs/adr/`; read it before touching the area.

- **Vault-agnostic**: no path, folder, date format or person name in code. Everything vault-specific comes from the user config, then `.obsidian/` settings, then defaults (0003).
- **Single writer**: every vault write goes through `src/authoring/writer.ts`, the config file's through `src/settings/config-writer.ts`; both only after an explicit user action, refused if the file changed since it was read (0002, 0007, 0018). Git is read-only (`git log` for stats).
- **Loopback only**: bound to 127.0.0.1, `src/proxy.ts` checks Host and Origin (0005).
- **No daemon**: startup rebuilds the index, a watcher keeps it fresh (0001).

A new architectural decision gets its own ADR, next number, same shape as the existing ones (decision as title, a paragraph, `## Considered Options`, `## Consequences` when there are some).

## Architecture

CQRS with vertical slices, no tactical DDD (0004). Vault files are the write model, the SQLite index in `src/vault-index/` the read model, `src/authoring/` the write side, `src/archivist/` the question answering. Projects read their tasks from note properties in the index (`src/vault-index/projects.ts`) and change them through `src/authoring/properties.ts` (0010); projects, tasks, task templates and Bases files are created through `src/authoring/projects.ts` (0013, 0014). Both reach the vault through the access their caller gives (`src/authoring/vault-access.ts`), the site's being `site-vault.ts`, over the single writer (0040). Each page is a slice in `src/features/<page>/` (data function, page component, its parts, their tests); `src/app/` routes stay thin and call into slices. The desk is also drawn by the Obsidian plugin, which builds from the sources the npm package ships: `Desk.tsx` and what it imports stay free of Next, Node and the index, and get their strings and links as props (0038). It draws the projects too, with `NamePlate`, `TabStrip`, `ProjectsView`, `ProjectBoard`, `ProjectTimeline` and what they import, which take their links, actions and keys from a `ProjectsHost`: a request or a route goes in the site's, `SiteProjectsHost.tsx` (0041). A text is edited there with `PanelTextEditor`, which takes `MarkdownEditor` from its caller: the site loads it in `SiteTextEditor.tsx` (0052). And the corkboard, with `Corkboard` and `corkboardView`, which take their links, router and layout from their caller: the site's are in `SiteCorkboard.tsx` and `CorkboardPage.tsx` (0042). And the drawers and the registers, with `Drawer` and `Registers`, which take their links and what a day counts from their caller, and draw on the server too: no hook that needs the client (0044). And a pinned tab, with `PinnedFolder`, by the same rules (0045). And the archivist, with `Archivist` and `AskCard`, whose `ArchivistHost` draws the answers, asks and files: the site's is in `SiteArchivist.tsx`; what answers, in `src/archivist/`, takes from its caller what touches the disk (0047). And Kasten's own plugins, whose requests `plugin-answers.ts` and `plugin-host.ts` in `src/plugins/` answer without zod nor Node's file system; the zod check of what a frame sends stays in `plugin-requests.ts` and `plugin-bridge.ts` (0049). And a capture, with `CaptureDialog`, which its caller opens and gives a way to file, over `captureNote`, which takes its vault from its caller: the site's is in `SiteCaptureDialog.tsx` (0051). And the git history, read by `src/vault-index/git-history.ts` with the program its caller names: every git command goes through its `askGit`, which turns off the settings of a repository that start programs (0050). Code shared by fewer than three slices stays duplicated; at three it moves to `src/shared/`.

## Interface text and styling

- Every string the site shows lives in its page's module, in both `src/shared/i18n/fr/` and `en/`; the English one is typed against the French, so a key added to one only compiles once added to the other. Server components use `getMessages()`, client components `useMessages()`, those the Obsidian plugin draws too `useSharedMessages()`, which has the texts of the shared pages only; a component rendered on both sides takes its strings as props (0008). Write the English in the same playful tone, adapted rather than translated.
- Styling is Tailwind v4 with the "Le Fichier" design system: read `docs/design-system.md` before styling anything. Tokens and primitives only, class strings as complete literals.

## Clean code

`eslint.config.mjs` enforces the owner's clean code rules; code written before them sits in `eslint-suppressions.json`, a baseline that only shrinks (0011).

- New code passes every rule. When a rule blocks a change, say so in your answer and leave the call to the owner; an `eslint-disable` carries `-- reason`, and adding to the baseline is the owner's decision.
- After fixing a baselined violation, `pnpm lint` fails on the stale entry: run `pnpm exec eslint --prune-suppressions` and keep the smaller baseline in the change. A moved or renamed file loses its entries, so its old violations come back.
- Split a long function into functions you can each name in one sentence, each at one level of abstraction. Name a constant after its meaning (`SESSION_TIMEOUT_MS`), never after its value.
- Beyond the linter: order a file top-down, callers above the functions they call (`no-use-before-define` stays off); talk to direct collaborators only, reaching through plain data structures is fine (Law of Demeter).
- Comment only what the code cannot say: why (a constraint, a workaround, an invariant), a rule from Obsidian or the domain the reader would not guess, a pointer to an ADR. No comment that restates a name or a signature, no JSDoc on a prop or a field whose name is clear, no narration of what the JSX draws. Most functions need none.
- Tests run real code over a vault they build in a temp folder (`src/testing/temp-vault.ts`), e2e specs over a copy of the fixture vault; never over the fixture itself. A mock or stub only stands at a boundary the test cannot cross (the network, the Next router, the system trash, a disk failure to provoke), and a test asserts what the user or caller gets, not how the code got there.

## Working

- TDD: the test comes first, next to the file (`*.test.ts(x)`, Vitest). E2E specs in `e2e/` run on a copy of the fixture vault that `e2e/prepare.mjs` rebuilds in `.cache-e2e/` on every run, so anything left there is wiped. Specs that write into the vault go in `vault-writes.spec.ts`, which runs after the others. `first-run.spec.ts` starts from no config at all, on a server of its own (`playwright.first-run.config.ts`, `.cache-e2e-first-run/`), before the others.
- Done means `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and `pnpm e2e` all pass: CI runs the same five. `pnpm format` applies Prettier.
- `pnpm dev` reads `~/.config/kasten/config.json`, the owner's real vault. QA there is browse-only; anything that writes points `KASTEN_CONFIG` at a config targeting a copy of `test/fixtures/vault`.
- Code, tests, ADRs and docs are in English.
- A PR body follows `.github/PULL_REQUEST_TEMPLATE.md`. Its Visuals section shows the change with real captures taken on a copy of the fixture vault, never the owner's real vault (the repo is public): screenshots for a static change, a recording for anything that moves (hover, drag, dialog, flow). Text goes there only when nothing changes on screen, in one line; if a capture is impossible in the session, say so to the owner instead of describing the screen.
- Captures reach the PR through `gh`'s `--attach` (2.99 and later), on `gh pr create`, `edit` and `comment`: save them with Playwright next to the body file, outside the repo, since a browser pane screenshot stays in the conversation and leaves no file to attach. Reference each one in the body as `![what it shows](./board.png)`, alone in its paragraph for a video and with no alt text (`![](./drag.webm)`), and pass `--attach <path>` once per file: `gh` swaps the path for the uploaded URL. Images and GIFs stop at 10 MB, so does a video on a free plan.
