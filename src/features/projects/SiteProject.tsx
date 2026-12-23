import { basename } from 'node:path';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { NoteBody } from '@/features/note/NoteBody';
import type { VaultSettings } from '@/settings/settings';
import type { Messages } from '@/shared/i18n/fr';
import { getMessages } from '@/shared/i18n/server';
import { projectFromSegment } from '@/shared/routes';
import { vaultDatesOf } from '@/vault-index/date-format';
import { getIndex } from '@/vault-index/index-service';
import type { PanelText } from './panel-text';
import { peekView, type PeekView } from './peek-data';
import type { ProjectPageProps } from './ProjectPage';
import { boardView } from './projects-data';
import { SiteProjectsHost } from './SiteProjectsHost';
import { siteSource } from './site-source';

/** What a project's route names: its folder, and the note `peek` opens in the panel (ADR 0015). */
export interface ProjectRoute {
  segment: string;
  peek: string | null;
}

/** A project's page on the site, drawn from what its route names, its note rendered on the server. */
export async function SiteProject({
  route,
  draw,
}: {
  route: ProjectRoute;
  draw: (page: ProjectPageProps, settings: VaultSettings) => ReactNode;
}) {
  const messages = await getMessages();
  await connection();
  const index = getIndex();
  const { settings } = index;
  const board = await boardView(siteSource(), projectFromSegment(route.segment));
  if (!board) notFound();
  const peek = route.peek ? await peekView(index, board, route.peek) : null;
  const text = peek && panelText(peek, messages, settings);
  return (
    <SiteProjectsHost
      vaultName={basename(settings.vaultDir)}
      dateNotation={vaultDatesOf(settings, index.dateFormat)}
      deletion={peek?.deletion ?? null}
    >
      {draw({ board, opened: peek?.opened ?? null, text }, settings)}
    </SiteProjectsHost>
  );
}

function panelText({ body, markdown }: PeekView, messages: Messages, settings: VaultSettings): PanelText | null {
  if (!body || markdown === null) return null;
  const rendered = (
    <NoteBody
      markdown={markdown}
      strictLineBreaks={settings.strictLineBreaks}
      missingLinkTitle={messages.note.missingLink}
      dataview={{ text: messages.note.dataview, jsKeyword: settings.dataviewJsKeyword }}
    />
  );
  return { rendered, blank: body.body.trim() === '', editable: body };
}
