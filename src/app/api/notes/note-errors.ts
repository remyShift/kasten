import { NotACheckboxError } from '@/authoring/checkboxes';
import { InvalidNotePathError, NoteEncodingError, NoteNotFoundError } from '@/authoring/writer';

/** The HTTP status for an error the request caused, or null for a server failure. */
export function noteErrorStatus(error: unknown): number | null {
  if (error instanceof NoteNotFoundError) return 404;
  if (error instanceof InvalidNotePathError) return 400;
  // Not text, or not the checkbox the page showed: nothing the note can be changed into from here.
  if (error instanceof NoteEncodingError || error instanceof NotACheckboxError) return 422;
  const code = (error as NodeJS.ErrnoException | null)?.code;
  if (code === 'ENAMETOOLONG' || code === 'ELOOP' || code === 'EINVAL') return 400;
  if (code === 'EACCES' || code === 'EPERM') return 403;
  return null;
}
