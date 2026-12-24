/**
 * How authoring reaches a vault (ADR 0040). The caller gives it: the site goes through its single
 * writer (`site-vault.ts`), the Obsidian plugin through Obsidian's own API. Paths are vault paths.
 */
export interface VaultAccess {
  /** A note's text, without its byte order mark; null when there is no such note or it cannot be read. */
  readNote: (path: string) => Promise<string | null>;
  /**
   * Replaces a note's text with what `change` makes of it, only if the note is still the one `change`
   * was given. Nothing is written when `change` throws, and the caller gets that same error, nor when
   * it gives the same text back. `change` may be called again on a newer text: it only computes.
   *
   * The text comes without its byte order mark, which stays on disk: a frontmatter is only seen at
   * the very start of a text. A note that is not UTF-8 is refused with a NoteEncodingError, a missing
   * one with a NoteNotFoundError.
   */
  changeNote: (path: string, change: (text: string) => string) => Promise<void>;
  /**
   * Creates a note and the folders it needs, and gives the path written to, which keeps the case of
   * the folders already there. A name already taken, whatever its case, is refused with a
   * NoteExistsError; a path outside the vault or in a hidden folder with an InvalidNotePathError.
   */
  createNote: (path: string, text: string) => Promise<string>;
  /** Creates an Obsidian Bases file on the same terms (ADR 0013). */
  createBase: (path: string, text: string) => Promise<string>;
  /** A file or a folder found whatever the case of its path, as the vault spells it; null when there is none. */
  findPath: (path: string) => Promise<string | null>;
}

/** An access that also gives a note to be edited, which a plugin's requests need (ADR 0049). */
export interface NoteEditingAccess extends VaultAccess {
  /**
   * A note's text as `changeNote` gives it, and refused as it refuses it: a NoteNotFoundError or a
   * NoteEncodingError where `readNote` gives null or a damaged text.
   */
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
