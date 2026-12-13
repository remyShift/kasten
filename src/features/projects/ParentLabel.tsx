'use client';

import { useMessages } from '@/shared/i18n/I18nProvider';

/** The parent of a sub-task: an arrow and its title on screen, the words read aloud. */
export function ParentLabel({ title }: { title: string }) {
  const copy = useMessages().projects;
  return (
    <>
      <span aria-hidden="true">{copy.subtaskOf(title)}</span>
      <span className="sr-only">{copy.subtaskOfSpoken(title)}</span>
    </>
  );
}
