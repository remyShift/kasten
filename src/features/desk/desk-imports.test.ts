import { describe, expect, it } from 'vitest';
import { packagesReachedFrom } from '@/testing/imports';

describe('what the desk imports', () => {
  it('is React and dayjs only, so it draws outside Next, with no index open and no Node (ADR 0038)', () => {
    const drawsAnywhere = /^(react|dayjs)(\/| )/;
    expect(packagesReachedFrom('features/desk/Desk.tsx').filter((name) => !drawsAnywhere.test(name))).toEqual([]);
  });

  it('is followed through the modules between: the page reaches Next and, through the index, SQLite', () => {
    const reached = packagesReachedFrom('features/desk/DeskPage.tsx');
    expect(reached).toContain('next/server (src/features/desk/DeskPage.tsx)');
    expect(reached).toContain('node:sqlite (src/vault-index/sqlite.ts)');
  });
});
