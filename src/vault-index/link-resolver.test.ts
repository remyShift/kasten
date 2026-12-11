import { describe, expect, it } from 'vitest';
import { createLinkResolver } from './link-resolver';

const paths = [
  'Knowledge/Architecture/CQRS.md',
  'Knowledge/Architecture/Repository.md',
  'Knowledge/Blind spots.md',
  'Logs/Repository.md',
];
const resolve = createLinkResolver(paths);

describe('createLinkResolver', () => {
  it('resolves by file name, case-insensitively', () => {
    expect(resolve('cqrs')).toBe('Knowledge/Architecture/CQRS.md');
  });

  it('accepts a target with the .md extension', () => {
    expect(resolve('CQRS.md')).toBe('Knowledge/Architecture/CQRS.md');
  });

  it('picks the shortest path when the name is ambiguous', () => {
    expect(resolve('Repository')).toBe('Logs/Repository.md');
  });

  it('honours a partial path', () => {
    expect(resolve('Architecture/Repository')).toBe('Knowledge/Architecture/Repository.md');
  });

  it('does not match a folder that merely ends the same way', () => {
    expect(resolve('ture/Repository')).toBeNull();
  });

  it('returns null for a missing note or a non-markdown file', () => {
    expect(resolve('Missing')).toBeNull();
    expect(resolve('diagram.png')).toBeNull();
  });
});

describe('createLinkResolver with paths relative to the linking note', () => {
  const from = 'Knowledge/Architecture/CQRS.md';

  it('resolves ./ and ../ against the folder of the linking note', () => {
    expect(resolve('./Repository', from)).toBe('Knowledge/Architecture/Repository.md');
    expect(resolve('../Blind spots', from)).toBe('Knowledge/Blind spots.md');
  });

  it('resolves a leading / from the vault root', () => {
    expect(resolve('/Logs/Repository', from)).toBe('Logs/Repository.md');
  });

  it('returns null when a relative path leaves the vault or misses', () => {
    expect(resolve('../../../Outside', from)).toBeNull();
    expect(resolve('./Missing', from)).toBeNull();
  });
});

describe('createLinkResolver and Unicode', () => {
  it('matches decomposed file names with composed link targets', () => {
    const nfd = 'Café.md'.normalize('NFD');
    expect(createLinkResolver([nfd])('Café'.normalize('NFC'))).toBe('Café.md'.normalize('NFC'));
  });
});

