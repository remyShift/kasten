'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMessages } from '@/shared/i18n/use-messages';
import { CaptureDialog, type Card } from './CaptureDialog';
import { fileCard } from './filing';

/** The header's "+ nouvelle fiche", filed through the site's API. */
export function SiteCaptureDialog({ className }: { className: string }) {
  const { header } = useMessages();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);

  async function file(card: Card) {
    const filed = await fileCard(card);
    if (filed.ok) router.refresh();
    return filed;
  }

  return (
    <>
      <button type="button" className={className} onClick={() => setIsOpen(true)}>
        {header.newNote}
      </button>
      <CaptureDialog isOpen={isOpen} onClose={() => setIsOpen(false)} Link={Link} file={file} />
    </>
  );
}
