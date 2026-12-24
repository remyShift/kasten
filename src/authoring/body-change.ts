import { BodyConflictError, bodyOf, type BodyChange, type EditableBody } from './properties';

/**
 * A text that differs whenever the body does (ADR 0015). The caller gives it: the site hashes the body,
 * the Obsidian plugin asks nothing of Node for one (ADR 0049).
 */
export type VersionOf = (body: string) => string;

/** A body's new text, refused when the body it replaces is no longer at the version the user started from. */
export function bodyChange({ text, version }: { text: string; version: string }, versionOf: VersionOf): BodyChange {
  return {
    text,
    checkReplaced: (path, raw) => {
      const current = editableBody(raw, versionOf);
      if (current.version !== version) throw new BodyConflictError(path, current);
    },
  };
}

export function editableBody(raw: string, versionOf: VersionOf): EditableBody {
  const body = bodyOf(raw);
  return { body, version: versionOf(body) };
}
