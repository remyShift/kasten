'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { NoteBody } from '@/features/note/NoteBody';
import { wikilinksToMarkdown } from '@/features/note/wikilink-markdown';
import { useMessages } from '@/shared/i18n/use-messages';
import { noteHref } from '@/shared/routes';
import { Archivist, type ArchivistProps } from './Archivist';
import type { AnswerTextProps, ArchivistHost, AskedQuestion, Filed, FilingRefusal } from './archivist-host';
import type { Draft } from './draft';
import { readEvents } from './events';

interface AnswerSettings {
  strictLineBreaks: boolean;
  dataviewJsKeyword: string;
}

/** The archivist over the site's routes and its API (ADR 0047). */
export function SiteArchivist({
  strictLineBreaks,
  dataviewJsKeyword,
  ...page
}: Omit<ArchivistProps, 'host'> & AnswerSettings) {
  const host = useMemo(
    (): ArchivistHost => ({
      Link,
      noteHref,
      answerHref,
      AnswerText: (props) => <SiteAnswerText {...props} {...{ strictLineBreaks, dataviewJsKeyword }} />,
      ask,
      // Rereading the page shows this answer instead of asking again.
      onAnswered: (id) => window.history.replaceState(null, '', answerHref(id)),
      file,
    }),
    [strictLineBreaks, dataviewJsKeyword],
  );
  return <Archivist host={host} {...page} />;
}

const answerHref = (id: number) => `/archivist?h=${id}`;

function SiteAnswerText({
  markdown,
  resolveNote,
  strictLineBreaks,
  dataviewJsKeyword,
}: AnswerTextProps & AnswerSettings) {
  const { note } = useMessages();
  return (
    <NoteBody
      markdown={wikilinksToMarkdown(markdown, { resolveNote, resolveAttachment: () => null })}
      strictLineBreaks={strictLineBreaks}
      missingLinkTitle={note.missingLink}
      dataview={{ text: note.dataview, jsKeyword: dataviewJsKeyword }}
      imagesFromVaultOnly
    />
  );
}

async function* ask(asked: AskedQuestion, signal: AbortSignal) {
  const response = await post('/api/archivist', asked, signal);
  if (!response.ok || !response.body) throw new Error(`${response.status}`);
  yield* readEvents(response.body);
}

const CREATED = 201;
const REFUSALS: Record<number, FilingRefusal> = { 400: 'invalid-title', 409: 'exists' };

async function file(draft: Draft): Promise<Filed> {
  const response = await post('/api/drafts', draft).catch(() => null);
  if (response?.status !== CREATED) return { ok: false, refused: REFUSALS[response?.status ?? 0] ?? 'failed' };
  const { path, href } = (await response.json()) as { path: string; href: string };
  return { ok: true, path, href };
}

const post = (url: string, body: unknown, signal?: AbortSignal) =>
  fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: signal ?? null,
  });
