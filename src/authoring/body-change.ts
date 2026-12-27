import { BodyConflictError, bodyOf, type BodyChange, type EditableBody } from './properties';

export type VersionOf = (body: string) => string;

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
