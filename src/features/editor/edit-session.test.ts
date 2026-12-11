import { describe, expect, it } from 'vitest';
import { editSession, type EditState } from './edit-session';

const editing: EditState = { mode: 'editing', text: 'Mine', version: 'v1', status: 'idle' };

describe('editSession', () => {
  it('starts editing from the content read and its version', () => {
    expect(editSession({ mode: 'loading' }, { type: 'loaded', body: 'Disk', version: 'v1' })).toEqual({ mode: 'editing', text: 'Disk', version: 'v1', status: 'idle' });
  });

  it('keeps what the user types', () => {
    expect(editSession(editing, { type: 'changed', text: 'Mine, more' })).toMatchObject({ text: 'Mine, more' });
  });

  it('goes back to reading once saved or cancelled', () => {
    expect(editSession({ ...editing, status: 'saving' }, { type: 'saved' })).toEqual({ mode: 'viewing' });
    expect(editSession(editing, { type: 'cancelled' })).toEqual({ mode: 'viewing' });
  });

  it('keeps the text of the user on a conflict, with what the disk holds now', () => {
    const state = editSession({ ...editing, status: 'saving' }, { type: 'conflict', body: 'Theirs', version: 'v2' });
    expect(state).toEqual({ ...editing, status: 'conflict', disk: { body: 'Theirs', version: 'v2' } });
  });

  it('reloads the disk content, dropping the text of the user, and saves from that version', () => {
    const conflict: EditState = { ...editing, status: 'conflict', disk: { body: 'Theirs', version: 'v2' } };
    expect(editSession(conflict, { type: 'reloaded' })).toEqual({ mode: 'editing', text: 'Theirs', version: 'v2', status: 'idle' });
  });

  it('reports a deleted note or a failed save, keeping the text', () => {
    expect(editSession(editing, { type: 'deleted' })).toEqual({ ...editing, status: 'deleted' });
    expect(editSession(editing, { type: 'failed' })).toEqual({ ...editing, status: 'failed' });
  });

  it('stays on the note when it cannot be read for editing', () => {
    expect(editSession({ mode: 'loading' }, { type: 'failed' })).toEqual({ mode: 'viewing', failed: true });
    expect(editSession({ mode: 'loading' }, { type: 'deleted' })).toEqual({ mode: 'viewing', failed: true });
  });

  it('ignores a save while one is under way', () => {
    const saving: EditState = { ...editing, status: 'saving' };
    expect(editSession(saving, { type: 'saving' })).toBe(saving);
  });
});
