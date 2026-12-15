#!/usr/bin/env node
// Checks the registry's index for a pull request, as Kasten will read it (Kasten's ADR 0033): every
// field of every entry, then for each entry added or changed, its archive downloaded, read, hashed as
// Kasten's `bundleHash` hashes a plugin folder, and its manifest read against the entry.
//
//   node scripts/check-entries.mjs plugins.json [base-plugins.json]
//   node scripts/check-entries.mjs --hash plugin.tar.gz   (prints the hash to put in an entry)
//   node scripts/check-entries.mjs --entry entry.json plugin.tar.gz   (checks an entry against its archive, offline)
//
// No dependency: it runs on any Node with `fetch`. Kasten's own tests run it against Kasten's reader,
// so the two hash the same files the same way.
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

const MAX_PLUGIN_BYTES = 52_428_800;
const DOWNLOAD_TIMEOUT_MS = 60_000;
const BLOCK = 512;
const OCTAL = 8;
const NAME_END = 100;
const SIZE_START = 124;
const SIZE_END = 136;
const CHECKSUM_START = 148;
const CHECKSUM_END = 156;
const MAGIC_START = 257;
const MAGIC_END = 263;
const PREFIX_START = 345;
const PREFIX_END = 500;
const SPACE = 0x20;
const PLUGIN_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const SHA_256 = /^[0-9a-f]{64}$/;
const TEXT_FIELDS = ['name', 'author', 'description', 'version'];
const PINNED_FIELDS = ['version', 'apiVersion', 'archive', 'hash'];
// As Kasten's manifest.ts: the API versions Kasten speaks, raised here when Kasten adds one.
const KNOWN_API_VERSIONS = [1];
const SETTING_KEY = /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/;
const TAB_KEYS = new Set(['tabLabel', 'folder']);

const [, script, ...args] = process.argv;
// Compared as Node names this module: a URL, percent-encoded, links resolved.
if (script && import.meta.url === pathToFileURL(realpathSync(script)).href) await main(args);

async function main(args) {
  if (args[0] === '--hash') {
    const files = readPluginArchive(readFileSync(args[1]));
    if (!files) fail(`${args[1]} does not read as a plugin archive.`);
    console.log(hashOfFiles(files));
    return;
  }
  if (args[0] === '--entry') {
    const files = readPluginArchive(readFileSync(args[2]));
    report(files ? bundleProblems(readJson(args[1]), files) : [`${args[2]} does not read as a plugin archive.`]);
    return;
  }
  report(await checkIndex(readJson(args[0]), args[1] ? readJson(args[1]) : { plugins: [] }));
}

function report(problems) {
  for (const problem of problems) console.error(`✗ ${problem}`);
  if (problems.length > 0) process.exit(1);
  console.log('✓ Nothing here that Kasten would refuse.');
}

/** Every problem found, each naming its entry; none means the index is ready to merge. */
export async function checkIndex(index, base) {
  if (!index || !Array.isArray(index.plugins)) return ['The index has no "plugins" list.'];
  const problems = index.plugins.flatMap((entry, at) => fieldProblems(entry, at));
  const ids = index.plugins.map((entry) => entry?.id);
  ids.filter((id, at) => ids.indexOf(id) !== at).forEach((id) => problems.push(`${id}: listed twice.`));
  if (problems.length > 0) return problems;
  const before = new Map((base.plugins ?? []).map((entry) => [entry.id, entry]));
  const changed = index.plugins.filter((entry) => !samePin(entry, before.get(entry.id)));
  for (const entry of changed) problems.push(...(await archiveProblems(entry, before.get(entry.id))));
  return problems;
}

/** An entry whose archive, version or hash moved is checked again, whichever of them moved. */
function samePin(entry, previous) {
  return PINNED_FIELDS.every((field) => previous?.[field] === entry[field]);
}

function fieldProblems(entry, at) {
  const name = typeof entry?.id === 'string' ? entry.id : `entry ${at}`;
  const problems = [];
  if (!PLUGIN_ID.test(entry?.id ?? '')) problems.push('"id" is lower case letters, digits and dashes.');
  for (const field of TEXT_FIELDS)
    if (typeof entry?.[field] !== 'string' || entry[field] === '') problems.push(`"${field}" is missing.`);
  if (!isHttps(entry?.repository)) problems.push('"repository" is an https address.');
  if (!isHttps(entry?.archive)) problems.push('"archive" is an https address.');
  if (!SHA_256.test(entry?.hash ?? '')) problems.push('"hash" is a sha-256 in lower case hex.');
  if (!KNOWN_API_VERSIONS.includes(entry?.apiVersion))
    problems.push(`"apiVersion" is one Kasten speaks (${KNOWN_API_VERSIONS.join(', ')}).`);
  return problems.map((problem) => `${name}: ${problem}`);
}

async function archiveProblems(entry, previous) {
  const problems = [];
  if (previous && previous.hash !== entry.hash && previous.version === entry.version)
    problems.push('new files need a new version.');
  const bytes = await download(entry.archive);
  const files = bytes && readPluginArchive(bytes);
  if (!bytes) problems.push(`its archive does not download from ${entry.archive}.`);
  else if (!files) problems.push('its archive does not read: a .tar.gz of regular files, no link.');
  else problems.push(...bundleProblems(entry, files));
  return problems.map((problem) => `${entry.id}: ${problem}`);
}

function bundleProblems(entry, files) {
  const problems = [];
  const hash = hashOfFiles(files);
  if (hash !== entry.hash) problems.push(`its files hash to ${hash}, not to the entry's hash.`);
  const manifest = parseJson(files.get('manifest.json'));
  if (!manifest) return [...problems, 'its archive has no manifest.json at its root.'];
  return [...problems, ...manifestProblems(manifest, entry), ...tabProblems(manifest, files)];
}

/** As Kasten's `readManifest`, which refuses a manifest as a whole: what it refuses, this names. */
function manifestProblems(manifest, entry) {
  const problems = [];
  if (manifest.id !== entry.id) problems.push(`its manifest's id is "${manifest.id}".`);
  if (typeof manifest.name !== 'string' || manifest.name === '') problems.push('its manifest has no "name".');
  if (manifest.version !== entry.version) problems.push(`its manifest's version is "${manifest.version}".`);
  if (!KNOWN_API_VERSIONS.includes(manifest.apiVersion))
    problems.push(`its manifest's "apiVersion" is not one Kasten speaks (${KNOWN_API_VERSIONS.join(', ')}).`);
  else if (manifest.apiVersion !== entry.apiVersion)
    problems.push(`its manifest's "apiVersion" is ${manifest.apiVersion}, not the entry's.`);
  // Only a missing key means no settings, as for Kasten: `null` is refused.
  const settings = manifest.settings === undefined ? [] : manifest.settings;
  if (!Array.isArray(settings) || !settings.every(isSetting))
    problems.push('its manifest\'s "settings" are not a list of { key, label }, keys other than tabLabel and folder.');
  return problems;
}

function isSetting(setting) {
  if (!SETTING_KEY.test(setting?.key ?? '') || TAB_KEYS.has(setting.key)) return false;
  const label = setting.label;
  if (label === undefined || (typeof label === 'string' && label !== '')) return true;
  return typeof label === 'object' && label !== null && Object.values(label).every((text) => typeof text === 'string');
}

function tabProblems(manifest, files) {
  const contributions = manifest.contributions;
  const tab = Array.isArray(contributions) && contributions.length === 1 ? contributions[0] : undefined;
  if (tab?.type !== 'tab') return ['its manifest has not exactly one contribution, a tab.'];
  return files.has(tab.entry) ? [] : ["its manifest's tab names no file of the archive."];
}

async function download(address) {
  try {
    const response = await fetch(address, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    return bytes.length <= MAX_PLUGIN_BYTES ? bytes : null;
  } catch {
    return null;
  }
}

/** As Kasten's `hashOfFiles`: each path, its length and its bytes, in path order. */
export function hashOfFiles(files) {
  const hash = createHash('sha256');
  for (const path of [...files.keys()].toSorted()) {
    const content = files.get(path);
    hash.update(`${path}\0${content.length}\0`).update(content);
  }
  return hash.digest('hex');
}

/** As Kasten's `readPluginArchive`: null for anything it would refuse. */
export function readPluginArchive(gzipped) {
  let tar;
  try {
    tar = new Uint8Array(gunzipSync(gzipped, { maxOutputLength: MAX_PLUGIN_BYTES }));
  } catch {
    return null;
  }
  return readEntries(tar);
}

function readEntries(tar) {
  const files = new Map();
  const folders = new Map();
  const places = new Set();
  let pendingName = null;
  for (let at = 0; at + BLOCK <= tar.length;) {
    const block = tar.subarray(at, at + BLOCK);
    if (block.every((byte) => byte === 0)) return files;
    const header = readHeader(block);
    const start = at + BLOCK;
    if (!header || start + header.size > tar.length) return null;
    const content = tar.slice(start, start + header.size);
    at = start + Math.ceil(header.size / BLOCK) * BLOCK;
    const read = readEntry(header, content, { pendingName, files, folders, places });
    if (read === null) return null;
    pendingName = read;
  }
  return null;
}

/** The name the next entry takes ('' for its own), or null to refuse the archive. */
function readEntry(header, content, { pendingName, files, folders, places }) {
  if (header.type === 'L') return cString(content);
  if (header.type === 'x') return paxPath(content) ?? pendingName ?? '';
  if (header.type === 'g' || header.type === '5') return '';
  if (header.type !== '0' && header.type !== '\0') return null;
  return addFile({ files, folders, places }, pendingName || header.name, content) ? '' : null;
}

function addFile({ files, folders, places }, rawPath, content) {
  const path = rawPath.replace(/^(\.\/)+/, '');
  if (path.startsWith('/') || path.includes('\\')) return false;
  const segments = path.split('/');
  if (segments.some((segment) => segment === '' || segment === '..')) return false;
  if (segments.some((segment) => segment.startsWith('.'))) return true;
  // As on a macOS disk, which ignores case and Unicode normalisation: one place, one spelling.
  const placeOf = (exact) => exact.normalize('NFC').toLowerCase();
  const parents = segments.slice(0, -1).map((_, at) => segments.slice(0, at + 1).join('/'));
  const fits = (parent) => !places.has(placeOf(parent)) && (folders.get(placeOf(parent)) ?? parent) === parent;
  if (places.has(placeOf(path)) || folders.has(placeOf(path)) || !parents.every(fits)) return false;
  for (const parent of parents) folders.set(placeOf(parent), parent);
  places.add(placeOf(path));
  files.set(path, content);
  return true;
}

function readHeader(block) {
  const recorded = octal(block.subarray(CHECKSUM_START, CHECKSUM_END));
  const inChecksum = (at) => at >= CHECKSUM_START && at < CHECKSUM_END;
  const sum = block.reduce((total, byte, at) => total + (inChecksum(at) ? SPACE : byte), 0);
  const size = octal(block.subarray(SIZE_START, SIZE_END));
  if (recorded !== sum || size === null) return null;
  const name = cString(block.subarray(0, NAME_END));
  const posix = cString(block.subarray(MAGIC_START, MAGIC_END)) === 'ustar' && block[MAGIC_END - 1] === 0;
  const prefix = posix ? cString(block.subarray(PREFIX_START, PREFIX_END)) : '';
  return { type: String.fromCharCode(block[CHECKSUM_END]), name: prefix ? `${prefix}/${name}` : name, size };
}

function octal(field) {
  const digits = cString(field).trim();
  return /^[0-7]+$/.test(digits) ? Number.parseInt(digits, OCTAL) : null;
}

function cString(bytes) {
  const end = bytes.indexOf(0);
  return new TextDecoder().decode(end === -1 ? bytes : bytes.subarray(0, end));
}

function paxPath(content) {
  let path = null;
  for (let at = 0; at < content.length;) {
    const space = content.indexOf(SPACE, at);
    const length = Number.parseInt(new TextDecoder().decode(content.subarray(at, space)), 10);
    if (space === -1 || !Number.isInteger(length) || length <= 0) return path;
    const record = new TextDecoder().decode(content.subarray(space + 1, at + length - 1));
    if (record.startsWith('path=')) path = record.slice('path='.length);
    at += length;
  }
  return path;
}

function isHttps(address) {
  try {
    return new URL(address).protocol === 'https:';
  } catch {
    return false;
  }
}

function readJson(path) {
  return parseJson(readFileSync(path));
}

function parseJson(bytes) {
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
