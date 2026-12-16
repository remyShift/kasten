// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActionButton } from './ActionButton';

afterEach(cleanup);

type Answer = Awaited<ReturnType<React.ComponentProps<typeof ActionButton>['act']>>;

function show(act: () => Promise<Answer>) {
  render(<ActionButton act={act} label="Create" exists="Exists" failed="Failed" />);
  return { user: userEvent.setup(), button: screen.getByRole('button', { name: 'Create' }) as HTMLButtonElement };
}

describe('ActionButton', () => {
  it('acts once at a time, and can act again once it was answered', async () => {
    let answer: (outcome: Answer) => void;
    const act = vi.fn(() => new Promise<Answer>((resolve) => (answer = resolve)));
    const { user, button } = show(act);
    await user.click(button);
    expect(button.disabled).toBe(true);
    await user.click(button);
    expect(act).toHaveBeenCalledTimes(1);
    answer!({ ok: true });
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['exists', 'Exists'],
    ['failed', 'Failed'],
  ] as const)('says why it was refused (%s)', async (refused, message) => {
    const { user, button } = show(async () => ({ ok: false, refused }));
    await user.click(button);
    expect((await screen.findByRole('alert')).textContent).toBe(message);
  });
});
