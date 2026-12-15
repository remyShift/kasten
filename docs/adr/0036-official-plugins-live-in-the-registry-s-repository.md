# Official plugins live in the registry's repository

Tracking's source stayed in this repository when the registry came (ADR 0033), in `plugins/tracking/`, and a second plugin was about to join it. Each made this repository heavier without being part of Kasten: its own dependencies, build, specs, releases among Kasten's, and pages of the README for a tab that Kasten does not ship. It also hid where plugins come from, since `remyShift/kasten-plugins` held a list and no plugin. The plugins written by Kasten's author now live there, in `plugins/<id>/`, next to the index that lists them, and are tagged and released from there. This repository holds the application and the plugin API alone. Anyone else's plugin keeps its source in its author's own public repository and adds only its entry to the index, as ADR 0033 set.

## Considered Options

- **Keeping them here:** rejected. A change in Kasten was tested against the plugins at once, but only against the ones its author writes, and against a Kasten no user had yet.
- **A repository for each plugin:** rejected. Each would need its own tooling and CI, for plugins by the same author that change together when the API does.
- **Everyone's plugins in the registry's repository, built by its CI:** rejected for now. The archive would surely come from the source reviewed, but the owner would host and maintain strangers' code, and its CI would build it, while nobody has submitted a plugin yet. Having an author's CI sign the archive it builds, and the check verify it, would give the same assurance without hosting the code; it can come with the first such plugin.

## Consequences

- The registry's repository runs its plugins in the Kasten published on npm, at the version it pins. A change here that breaks a plugin shows there once that version is raised, not in this repository's CI: the API's version is what protects a plugin meanwhile (ADR 0031, 0035).
- Two fixture plugins hold the API in this repository's specs: `fixture`, on v2, sends every request; `first-api`, on v1, is refused the v2 ones, and is bundled as a module script, as Vite builds one.
- Archives already listed keep their addresses: Tracking 1.1.0 and earlier stay attached to releases of this repository, under tags `tracking-v<version>`. No new plugin tag is made here.
- A plugin that needs a new version of the API waits for the Kasten that speaks it to be on npm.
