// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TagStamps } from './TagStamps';

afterEach(cleanup);

describe('TagStamps', () => {
  it('stamps each tag on its own, in the drawer colour', () => {
    render(<TagStamps tags={['ddd', 'projet/kasten']} color="var(--color-drawer-2)" />);
    const stamps = [screen.getByText('#ddd'), screen.getByText('#projet/kasten')];
    for (const stamp of stamps) {
      expect(stamp.className).toContain('status-stamp');
      expect(stamp.closest<HTMLElement>('[style]')?.style.getPropertyValue('--status')).toBe('var(--color-drawer-2)');
    }
  });

  it('stamps nothing when the note has no tag', () => {
    const { container } = render(<TagStamps tags={[]} color="var(--color-drawer-2)" />);
    expect(container.innerHTML).toBe('');
  });
});
