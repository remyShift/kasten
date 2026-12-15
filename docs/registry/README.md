# Kasten plugins

The plugins [Kasten](https://github.com/remyShift/kasten) offers to install from its settings page. Kasten reads `plugins.json` from this repository's `main` branch; everything it installs is listed here, and nothing gets listed without a review.

## How it works

Each entry in `plugins.json` pins one version of a plugin to the exact files that were reviewed: an archive's address and the hash of its files. Kasten downloads the archive, hashes the files in memory, and writes nothing unless the hash matches the entry and the manifest inside has the entry's id and version. An update is a new entry version with a new archive and a new hash, reviewed like the first: nothing an author changes after a merge reaches anyone until the next merge.

Installing a plugin only puts its files in Kasten's `plugins/` folder. Users still activate it on the settings page, which is where it gets its tab and the one vault folder it may read and change. A plugin runs in a sandboxed frame that cannot reach the network, Kasten's pages or the rest of the vault (Kasten's ADR 0031).

## Submitting a plugin

1. Build your plugin: a folder with its `manifest.json` (see Kasten's README, "Plugins") and the files its tab loads.
2. Pack the built folder so its files sit at the archive's root:

   ```sh
   tar -czf my-plugin.tar.gz -C dist .
   ```

3. Attach the archive to a release of your plugin's repository, under a tag that points at the source it was built from.
4. Get its hash with this repository's script (Node 22 or later, no install needed):

   ```sh
   node scripts/check-entries.mjs --hash my-plugin.tar.gz
   ```

5. Open a pull request that adds your entry to `plugins.json`:

   ```json
   {
     "id": "my-plugin",
     "name": "My plugin",
     "author": "Your name",
     "description": "What its tab shows, in a sentence or two.",
     "repository": "https://github.com/you/my-plugin",
     "version": "1.0.0",
     "apiVersion": 1,
     "archive": "https://github.com/you/my-plugin/releases/download/v1.0.0/my-plugin.tar.gz",
     "hash": "<what the script printed>"
   }
   ```

The `id` is the plugin's folder name and the `id` of its manifest: lower case letters, digits and dashes. `version` and `apiVersion` are those of the manifest: a Kasten that does not speak the plugin's API shows it as needing a newer Kasten, without downloading anything. Keep entries in id order.

## Updating a plugin

Publish a new release with its own archive, then open a pull request that changes your entry's `version`, `archive` and `hash`, and `apiVersion` if the manifest's changed. Never replace the file behind an address already listed: the hash would no longer match, and every install would be refused.

## What the check does

`.github/workflows/check.yml` runs on every pull request. It checks every entry's fields, then, for each entry added or changed, downloads its archive, reads it the way Kasten does (regular files only, no link, no path leaving the archive; hidden files are left out), hashes it the way Kasten does, and reads its manifest against the entry. A changed hash needs a new version.

## What the review checks

The check proves the archive is the one the entry names. The review is about what is inside:

- The archive is built from the source at the release's tag, and the repository says how to build it. A minified bundle with no source is refused.
- The plugin does what its description says, on the notes of its folder, and nothing else. It sends nothing anywhere: its frame cannot fetch, but it could still try to carry data out in a link it opens or a page it navigates to.
- It talks to Kasten only through the documented messages, and asks for no setting it does not use.
- An update's diff since the last reviewed version reads clearly.

A pull request that does not pass the check, or that changes more than its own entry, is not reviewed.
