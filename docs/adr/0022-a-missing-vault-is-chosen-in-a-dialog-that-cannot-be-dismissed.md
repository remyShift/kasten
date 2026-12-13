# A missing vault is chosen in a dialog that cannot be dismissed

A first run had no way in: with no config file, a config without `vaultDir`, or a `vaultDir` that leads nowhere, the startup rebuild (ADR 0001) failed, the desk printed the raw error and told the user to edit `~/.config/kasten/config.json` by hand and restart, and every other page answered 500. The app now starts without a vault. While none is open, every page renders the vault dialog in its place: a modal `<dialog>` that Escape and a click outside do not close (`closedby="none"`, the `cancel` event refused, and opened again if a browser closes it anyway), whose page and header are inert, so focus stays in it. It asks for the vault folder and sends it to `POST /api/vault`, which checks it is an absolute path to an existing folder holding `.obsidian/`, names it in the config file through the config writer (ADR 0018), creating the file and its folder when there is none, then starts the index and the watcher on it. The page reloads without the dialog, with no restart. Routes that need the vault answer 503 with a message that says so until one is open.

## Considered Options

- **A setup page the app redirects to:** rejected. Every URL would have to remember where it was going, and a page leaves the header's links free to wander off to pages with nothing to show.
- **Deciding in the proxy:** rejected. Next keeps the proxy apart from the render code and warns against sharing state with it, and the proxy is the loopback guard (ADR 0005), not the place for the app's state. Each page that reads the vault instead renders nothing while none is open, and the site layout shows the dialog in its place: a layout that leaves out its page does not stop Next from rendering it.
- **Writing a default config, or guessing the vault:** rejected. The vault is the one thing the app cannot invent (ADR 0003), and a guess at the wrong folder would index it.
- **Letting the dialog change a vault that is open:** rejected. It only answers while no vault is open; changing the vault is the settings page's, and still needs a restart (ADR 0018).
- **Requiring `.obsidian/` at startup as well:** rejected. A config that worked keeps working: at startup only a folder that is not there counts as missing. The dialog is stricter, so a typo or the folder above the vault is caught before it is written.

## Consequences

- The config writer gains a second entry point, `writeVaultDir`. With no file it creates one, readable by its owner alone, through a temporary file and a hard link, so a file that appeared meanwhile is never overwritten; otherwise it sets `vaultDir` in the file as written, refused if the file changed since the dialog was shown, as a save from the settings page is.
- The config path stays `KASTEN_CONFIG`, else `~/.config/kasten/config.json`, outside any checkout, and the dialog creates its folder: an install outside the repository needs no step before the first run.
- A config file that is not JSON, or that names a vault but is refused for another key, is not the dialog's to fix: every page shows why the app could not start and which file to fix, where only the desk did and the other pages answered 500. The settings page still shows its form below, so a value the schema refuses is fixed there, then applied by a restart (ADR 0018). A config that names no vault and is refused for another key gets the dialog, which shows the refusal when it tries to write.
- A missing vault folder no longer reaches the index: it is the dialog's. When the first rebuild fails for another reason, the startup closes the index database it opened.
- The e2e suite runs the first run on a server of its own, before the main suite: two `next dev` cannot share the build folder.
