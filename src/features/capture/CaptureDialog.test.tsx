// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Filed } from '@/features/archivist/archivist-host';
import type { LinkProps } from '@/features/shell/link';
import { fr } from '@/shared/i18n/fr';
import { CaptureDialog, type CaptureDialogProps } from './CaptureDialog';

const PlainLink = (props: LinkProps) => <a {...props} />;
const filed: Filed = { ok: true, path: 'Inbox/Idea.md', href: '#Inbox/Idea' };

beforeEach(() => {
  // jsdom has no modal dialogs: opening one only needs to show it, and closing it to say so.
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
});

afterEach(cleanup);

/** A host that opens the dialog from elsewhere, as a command does. */
function Host({ onClose = () => {}, ...given }: Partial<CaptureDialogProps>) {
  const [isOpen, setIsOpen] = useState(given.isOpen ?? true);
  const close = () => {
    onClose();
    setIsOpen(false);
  };
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)}>
        command
      </button>
      <CaptureDialog Link={PlainLink} file={async () => filed} {...given} isOpen={isOpen} onClose={close} />
    </>
  );
}

const shown = () => screen.queryByRole('dialog', { name: fr.capture.dialog });
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

async function fileIdea() {
  await userEvent.type(screen.getByLabelText(fr.capture.title), 'Idea');
  await click(fr.capture.file);
}

describe('a dialog its host opens', () => {
  it('shows only while it is open', async () => {
    const onClose = vi.fn();
    render(<Host isOpen={false} onClose={onClose} />);
    expect(shown()).toBeNull();
    await click('command');
    expect(shown()).not.toBeNull();
    await click(fr.capture.cancel);
    expect(shown()).toBeNull();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('files the card through its host, then closes on the link to it', async () => {
    const file = vi.fn(async () => filed);
    render(<Host file={file} />);
    await fileIdea();
    expect(file).toHaveBeenCalledExactlyOnceWith({ title: 'Idea', text: '' });
    await userEvent.click(await screen.findByRole('link', { name: 'Inbox/Idea.md' }));
    expect(shown()).toBeNull();
  });

  it.each([
    ['exists', fr.capture.exists],
    ['invalid-title', fr.capture.invalidTitle],
    ['failed', fr.capture.failed],
  ] as const)('says why the card was refused: %s, and no more once opened again', async (refused, message) => {
    render(<Host file={async () => ({ ok: false, refused })} />);
    await fileIdea();
    expect((await screen.findByRole('alert')).textContent).toBe(message);
    await click(fr.capture.cancel);
    await click('command');
    expect(screen.queryByRole('alert')).toBeNull();
    expect((screen.getByLabelText(fr.capture.title) as HTMLInputElement).value).toBe('Idea');
  });

  it('is followed by its host from its opening to its closing, the page leaving included', async () => {
    const closed = vi.fn();
    const followDialog = vi.fn(() => closed);
    const { unmount } = render(<Host isOpen={false} followDialog={followDialog} />);
    expect(followDialog).not.toHaveBeenCalled();
    await click('command');
    expect(followDialog).toHaveBeenCalledOnce();
    await click(fr.capture.cancel);
    expect(closed).toHaveBeenCalledOnce();
    await click('command');
    unmount();
    expect(closed).toHaveBeenCalledTimes(2);
  });
});
