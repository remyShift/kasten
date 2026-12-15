// Turns Next's standalone output into the server the npm package ships, run by `bin/kasten.mjs`.
import { cpSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const STANDALONE = join('.next', 'standalone');
const EXTERNAL_ALIASES = join(STANDALONE, '.next', 'node_modules');

// Next leaves these two to a CDN; Kasten serves them itself.
cpSync('public', join(STANDALONE, 'public'), { recursive: true });
cpSync(join('.next', 'static'), join(STANDALONE, '.next', 'static'), { recursive: true });

// Turbopack loads each package of `serverExternalPackages` through an alias, its name and a hash, which is a symlink
// into this repository's pnpm store that `npm pack` leaves out. Each alias becomes a module re-exporting the package
// npm installs with Kasten.
for (const alias of readdirSync(EXTERNAL_ALIASES)) {
  const aliasPath = join(EXTERNAL_ALIASES, alias);
  const { name } = JSON.parse(readFileSync(join(realpathSync(aliasPath), 'package.json'), 'utf8'));
  const exported = Object.keys(await import(name));
  rmSync(aliasPath, { recursive: true, force: true });
  mkdirSync(aliasPath);
  writeFileSync(
    join(aliasPath, 'package.json'),
    JSON.stringify({ name: alias, type: 'module', exports: './index.js' }),
  );
  const reexports = [`export * from '${name}';`];
  if (exported.includes('default')) reexports.push(`export { default } from '${name}';`);
  writeFileSync(join(aliasPath, 'index.js'), `${reexports.join('\n')}\n`);
}

// The vault, its config and `git log` are read at paths known only at run time, so the tracer copies whatever those
// reads could reach in the repository. `node_modules` goes too: the package's dependencies are installed with it,
// for the user's own platform, where a traced copy holds binaries built for this machine.
for (const copied of ['.git', 'src', 'test', 'plugins', 'node_modules']) {
  rmSync(join(STANDALONE, copied), { recursive: true, force: true });
}
