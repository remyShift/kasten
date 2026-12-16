import { describe, expect, it } from 'vitest';
import { createLinkResolver } from './link-resolver';

const paths = [
  'Knowledge/Architecture/CQRS.md',
  'Knowledge/Architecture/Repository.md',
  'Knowledge/Blind spots.md',
  'Logs/Repository.md',
];
const resolve = createLinkResolver(paths);

describe('a link resolves like in Obsidian', () => {
  it('by file name, whatever the case', () => {
    expect(resolve('cqrs')).toBe('Knowledge/Architecture/CQRS.md');
  });

  it('with or without the .md extension', () => {
    expect(resolve('CQRS.md')).toBe('Knowledge/Architecture/CQRS.md');
  });

  it('to the shortest path when several notes share the name', () => {
    expect(resolve('Repository')).toBe('Logs/Repository.md');
  });

  it('through a partial path', () => {
    expect(resolve('Architecture/Repository')).toBe('Knowledge/Architecture/Repository.md');
  });

  it('not to a folder that merely ends the same way', () => {
    expect(resolve('ture/Repository')).toBeNull();
  });

  it('to nothing for a missing note or a non-markdown file', () => {
    expect(resolve('Missing')).toBeNull();
    expect(resolve('diagram.png')).toBeNull();
  });
});

describe('a relative link resolves from the linking note', () => {
  const from = 'Knowledge/Architecture/CQRS.md';

  it('./ and ../ start from the folder of the linking note', () => {
    expect(resolve('./Repository', from)).toBe('Knowledge/Architecture/Repository.md');
    expect(resolve('../Blind spots', from)).toBe('Knowledge/Blind spots.md');
  });

  it('a leading / starts from the vault root', () => {
    expect(resolve('/Logs/Repository', from)).toBe('Logs/Repository.md');
  });

  it('to the same note in whatever order the files are listed, when two paths differ only by case', () => {
    const twins = ['Logs/Day.md', 'Logs/day.md'];
    const targets = [twins, twins.toReversed()].map((listed) => createLinkResolver(listed)('./DAY', 'Logs/Index.md'));
    expect(targets[0]).not.toBeNull();
    expect(targets[0]).toBe(targets[1]);
  });

  it('to nothing when it leaves the vault or misses', () => {
    expect(resolve('../../../Outside', from)).toBeNull();
    expect(resolve('./Missing', from)).toBeNull();
  });
});

describe('a link and Unicode file names', () => {
  it('a composed link reaches a decomposed file name', () => {
    const nfd = 'Café.md'.normalize('NFD');
    expect(createLinkResolver([nfd])('Café'.normalize('NFC'))).toBe('Café.md'.normalize('NFC'));
  });
});
