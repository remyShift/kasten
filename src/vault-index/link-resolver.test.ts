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
