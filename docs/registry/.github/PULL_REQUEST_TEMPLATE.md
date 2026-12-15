## Plugin

<!-- Its name, and what its tab shows in a sentence or two. -->

## Checklist

- [ ] One entry added or changed in `plugins.json`, nothing else.
- [ ] The archive is attached to a release of the plugin's repository, and its `manifest.json` sits at its root.
- [ ] `hash` is what `node scripts/check-entries.mjs --hash <archive>` prints.
- [ ] An update raises `version`, here and in the manifest.
- [ ] `apiVersion` is the manifest's.
- [ ] The release's tag points at the source the archive was built from, and the repository says how to build it.
