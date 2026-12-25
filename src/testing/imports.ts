import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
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
  // A method named `define`, as in `HighlightStyle.define([...])`, would be read as AMD's, and its texts as imports.
  const withoutMethods = outputText.replaceAll('.define(', '.defined(');
  return ts.preProcessFile(withoutMethods, true, true).importedFiles.map(({ fileName: name }) => {
    const resolved = ts.resolveModuleName(name, file, options, ts.sys).resolvedModule?.resolvedFileName;
    return { name, ownFile: resolved?.startsWith(`${ROOT}src/`) ? resolved : null };
  });
}

/** Every module of Kasten's reached from a module of `src`, itself included, by its path from the root. */
export function modulesReachedFrom(entry: string): string[] {
  return filesReachedFrom(entry).map((file) => relative(ROOT, file));
}

/** Every package or module of Node reached from a module of `src`, through any number of Kasten's own. */
export function packagesReachedFrom(entry: string): string[] {
  return filesReachedFrom(entry).flatMap((file) =>
    importsOf(file)
      .filter(({ ownFile }) => ownFile === null)
      .map(({ name }) => `${name} (${relative(ROOT, file)})`),
  );
}

function filesReachedFrom(entry: string): string[] {
  const modules = new Set([`${ROOT}src/${entry}`]);
  for (const file of modules) {
    importsOf(file).forEach(({ ownFile }) => ownFile && modules.add(ownFile));
  }
  return [...modules];
}
