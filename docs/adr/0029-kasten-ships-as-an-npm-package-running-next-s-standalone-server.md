# Kasten ships as an npm package running Next's standalone server

Kasten is opened to people who will not clone a repository: `npx @remyshift/kasten` starts it. The package holds Next's standalone output (`output: 'standalone'`), a server built once with the files it reads, and a `kasten` command, `bin/kasten.mjs`, that runs it. The command keeps the site on this machine (ADR 0005): it sets `HOSTNAME` to `127.0.0.1` whatever the environment says, and offers no option to listen elsewhere; `--port` picks the port, 3141 by default, clear of the 3000 local tools take first. It checks the Node version and the port before starting, says the address, and passes a stop signal on to the server, so nothing keeps running once it ends (ADR 0001). `pnpm build` makes the package's build (`scripts/package-build.mjs`): it copies `public` and `.next/static` next to the server, which Next leaves to a CDN; keeps only what the server runs on, because the vault, the config and `git log` are read at paths known only at run time, and the tracer copies whatever those reads could reach, up to the whole repository; and removes the traced `node_modules` with the rest, so that npm installs the package's dependencies on the user's machine, for their platform.

## Considered Options

- **A desktop app (Tauri or Electron):** not now. Signing, updates and a bundled Node for a demand not yet measured; the package tells whether there is one.
- **A PWA:** rejected as the way in. It still needs a server running, which is the part to make easy.
- **Shipping the traced `node_modules`:** rejected. It is built for the machine that ran the build (the image library's binary is), and `npm pack` drops nested `node_modules` and symlinks, which pnpm's layout is made of.
- **Building on the user's machine at the first start:** rejected. Slow, and it needs every build dependency installed.

## Consequences

- Turbopack loads the packages of `serverExternalPackages` (`chokidar`, `trash`, which runs a binary next to its code on macOS) through aliases named after them and a hash, symlinks into the repository's pnpm store that `npm pack` drops. The build script turns each into a module re-exporting the package npm installs; a new external package needs nothing more.
- An install weighs about 400 MB, most of it `next` and its compiler, which the server does not run; shipping a trimmed copy of `next` would bring that down, as a later change.
- `pnpm start` runs the same command as the package, on the last `pnpm build`.
- A CI job packs the tarball, installs it in an empty folder on Linux and macOS, and runs the first run against it; a tag `vX.Y.Z` on main stages that version on npm through trusted publishing, with provenance and no token, and it goes public once the owner approves it with 2FA (`.github/workflows/publish.yml`).
