import { createHash } from 'node:crypto';
import { BodyConflictError, bodyOf, type BodyChange, type EditableBody } from './properties';

/**
 * The version of a body (ADR 0015), kept apart from `properties.ts`: only the site edits bodies, and
 * the Obsidian plugin, which takes `properties.ts`, does not ask Node for `crypto` (ADR 0040).
 */

/** A body's new text, refused when the body it replaces is no longer at the version the user started from. */
export function bodyChange({ text, version }: { text: string; version: string }): BodyChange {
  return {
    text,
    checkReplaced: (path, raw) => {
      const current = editableBody(raw);
      if (current.version !== version) throw new BodyConflictError(path, current);
    },
  };
}

export function editableBody(raw: string): EditableBody {
  const body = bodyOf(raw);
  return { body, version: bodyVersion(body) };
}

/** The sha-256 of the body's text, so any change to it, from anyone, gives a new one. */
export const bodyVersion = (body: string) => createHash('sha256').update(body).digest('hex');
