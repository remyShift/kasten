export interface VaultAccess {
  readNote: (path: string) => Promise<string | null>;
  /**
   * `change` may be called again on a newer text: it only computes. The text comes without its byte order mark, which
   * stays on disk: a frontmatter is only seen at the very start of a text. Nothing is written when `change` throws. A
   * note that is not UTF-8 is refused with a NoteEncodingError, a missing one with a NoteNotFoundError.
   */
  changeNote: (path: string, change: (text: string) => string) => Promise<void>;
  /**
   * A name already taken, whatever its case, is refused with a NoteExistsError; a path outside the vault or in a
   * hidden folder with an InvalidNotePathError.
   */
  createNote: (path: string, text: string) => Promise<string>;
  createBase: (path: string, text: string) => Promise<string>;
  findPath: (path: string) => Promise<string | null>;
}

export interface NoteEditingAccess extends VaultAccess {
  readForEdit: (path: string) => Promise<string>;
}

export class InvalidNotePathError extends Error {
  constructor(path: string) {
    super(`Not a note path inside the vault: ${path}`);
  }
}

export class NoteExistsError extends Error {
  constructor(path: string) {
    super(`A note already exists at ${path}`);
  }
}

export class NoteNotFoundError extends Error {
  constructor(path: string) {
    super(`No note at ${path}`);
  }
}

/** The note is not valid UTF-8: editing it as text would silently damage it. */
export class NoteEncodingError extends Error {
  constructor(path: string) {
    super(`Not a UTF-8 text note: ${path}`);
  }
}
