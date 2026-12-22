'use client';

import { useSharedMessages } from '@/shared/i18n/I18nProvider';

export function ParentLabel({ title }: { title: string }) {
  const copy = useSharedMessages().projects;
  return (
    <>
      <span aria-hidden="true">{copy.subtaskOf(title)}</span>
      <span className="sr-only">{copy.subtaskOfSpoken(title)}</span>
    </>
  );
}
