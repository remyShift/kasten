import { NotACheckboxError } from '@/authoring/checkboxes';
import { InvalidNotePathError, NoteEncodingError, NoteNotFoundError } from '@/authoring/vault-access';

export function noteErrorStatus(error: unknown): number | null {
  if (error instanceof NoteNotFoundError) return 404;
  if (error instanceof InvalidNotePathError) return 400;
  if (error instanceof NoteEncodingError || error instanceof NotACheckboxError) return 422;
  const code = (error as NodeJS.ErrnoException | null)?.code;
  if (code === 'ENAMETOOLONG' || code === 'ELOOP' || code === 'EINVAL') return 400;
  if (code === 'EACCES' || code === 'EPERM') return 403;
  return null;
}
