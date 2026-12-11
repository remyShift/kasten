import { describe, expect, it } from 'vitest';
import { InvalidNotePathError, NoteEncodingError, NoteNotFoundError } from '@/authoring/writer';
import { noteErrorStatus } from './note-errors';

const fsError = (code: string) => Object.assign(new Error(code), { code });

describe('noteErrorStatus', () => {
  it('turns what the request got wrong into 4xx, and leaves the rest to the server', () => {
    expect(noteErrorStatus(new NoteNotFoundError('a.md'))).toBe(404);
    expect(noteErrorStatus(new InvalidNotePathError('a.md'))).toBe(400);
    expect(noteErrorStatus(new NoteEncodingError('a.md'))).toBe(422);
    expect(noteErrorStatus(fsError('ENAMETOOLONG'))).toBe(400);
    expect(noteErrorStatus(fsError('ELOOP'))).toBe(400);
    expect(noteErrorStatus(fsError('EACCES'))).toBe(403);
    expect(noteErrorStatus(fsError('EPERM'))).toBe(403);
    expect(noteErrorStatus(fsError('EIO'))).toBeNull();
  });
});
