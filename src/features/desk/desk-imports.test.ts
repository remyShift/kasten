import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const { options } = ts.parseJsonConfigFileContent(
  ts.readConfigFile(`${ROOT}tsconfig.json`, ts.sys.readFile).config,
  { ...ts.sys, readDirectory: () => [] },
  ROOT,
);

interface Import {
  name: string;
  /** The module of Kasten it names, null for a package or a module of Node. */
  ownFile: string | null;
}

/** What a module imports once compiled: the imports that only bring types are gone. */
function importsOf(file: string): Import[] {
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: options, fileName: file });
  return ts.preProcessFile(outputText, true, true).importedFiles.map(({ fileName: name }) => {
    const resolved = ts.resolveModuleName(name, file, options, ts.sys).resolvedModule?.resolvedFileName;
    return { name, ownFile: resolved?.startsWith(`${ROOT}src/`) ? resolved : null };
  });
}

/** Every package or module of Node reached from a module of this folder, through any number of Kasten's own. */
function packagesReachedFrom(entry: string): string[] {
  const modules = new Set([`${ROOT}src/features/desk/${entry}`]);
  for (const file of modules) {
    importsOf(file).forEach(({ ownFile }) => ownFile && modules.add(ownFile));
  }
  return [...modules].flatMap((file) =>
    importsOf(file)
      .filter(({ ownFile }) => ownFile === null)
      .map(({ name }) => `${name} (${relative(ROOT, file)})`),
  );
}

describe('what the desk imports', () => {
  it('is React and dayjs only, so it draws outside Next, with no index open and no Node (ADR 0038)', () => {
    const drawsAnywhere = /^(react|dayjs)(\/| )/;
    expect(packagesReachedFrom('Desk.tsx').filter((name) => !drawsAnywhere.test(name))).toEqual([]);
  });

  it('is followed through the modules between: the page reaches Next and, through the index, SQLite', () => {
    const reached = packagesReachedFrom('DeskPage.tsx');
    expect(reached).toContain('next/server (src/features/desk/DeskPage.tsx)');
    expect(reached).toContain('node:sqlite (src/vault-index/sqlite.ts)');
  });
});
