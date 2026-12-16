# The npm package ships Kasten's sources for the Obsidian plugin

An Obsidian plugin is planned in its own repository, starting with the desk. It must show the same cards and read the vault by the same rules as the site, so it builds from Kasten's code instead of rewriting it. The npm package therefore holds `src`, without the tests and `src/testing`, next to the built server `npx @remyshift/kasten` runs (ADR 0029). The plugin depends on `@remyshift/kasten` at an exact version, bundles the modules it needs into its own file, and takes a newer Kasten when its author decides to.

This is not a stable API. Nothing in `src` is promised to keep its name, its place or its props from one version to the next, patch versions included; the exact version is what protects the plugin.

Sharing the desk takes a drawing that runs without Next. `DeskPage` stays the site's page: it reads the index and the messages, then hands them to `Desk` (`src/features/desk/Desk.tsx`), which draws. `Desk` and its cards are synchronous, since React refuses async components in a browser, and take their strings as props (ADR 0008). Where a note's link leads, the button that writes today's daily and the question card come from the caller: the site gives its routes, its own button and its form to the archivist; the plugin will give its own links and button, and no question card.

## Considered Options

- **Copying the desk into the plugin's repository:** rejected. Every fix would be made twice, and the two desks, or worse the two readings of the vault, would drift apart.
- **A separate "core" package:** rejected for now. It means a workspace, a second package to version and publish for each change, and a public boundary to draw before knowing what the plugin needs beyond the desk. It stays possible once that is known.
- **A git submodule of this repository in the plugin's:** rejected. It pins a commit as well, but brings the whole repository, leaves Kasten's dependencies to install by hand, and adds a step to every clone and CI job. npm already pins a version and installs what it needs.
- **Replacing the modules that need Next when the plugin is built:** tried, and rejected. It took five stand-ins and a function that ran the async components by hand, all of it tied to file names here and broken by any change to them without a test here failing.

## Consequences

- `desk-imports.test.ts` follows every import from `Desk.tsx`, through Kasten's own modules, and fails if it reaches a package other than React and dayjs: Next, a module of Node and the index all do. A lint rule would only see a card's direct imports. A new dependency in the desk is a choice to make for both callers.
- `bin/package-files.test.ts` asks npm what it would pack and compares it to `src`, so a source left out, or a test let in, fails the unit tests. A helper only tests use belongs in `src/testing`.
- The sources import each other as `@/...`, which the plugin's build has to resolve to the package's `src`.
- The sources add about 250 KB to a tarball of 2.9 MB. The site does not read them.
- Installing the package to build the plugin also installs Next and the rest of the site's dependencies; only what the plugin imports ends up in its bundle.
