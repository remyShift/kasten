'use client';

import type { ReactNode } from 'react';
import type { OpenedNote } from './opened-note';
import { NotePeek } from './NotePeek';
import type { PanelText } from './panel-text';
import { ProjectHeader } from './ProjectHeader';
import type { BoardView } from './projects-data';
import type { ProjectView } from './projects-host';
import { TaskPeek } from './TaskPeek';

export interface ProjectPageProps {
  board: BoardView;
  /** The task or note open in the panel (ADR 0015). */
  opened: OpenedNote | null;
  /** Of the note open in the panel, null when the note is not text. */
  text: PanelText | null;
}

/** On a page too narrow for both (`max-lg`), the panel takes the place of the board or the timeline. */
const BESIDE_PANEL =
  'mt-5 grid grid-cols-[minmax(0,1fr)_minmax(380px,520px)] items-start gap-5 max-lg:grid-cols-[minmax(0,1fr)]';
const ALONE = 'mt-5 grid grid-cols-1 items-start gap-5';

export function ProjectPage({
  board,
  view,
  opened,
  text,
  children,
}: ProjectPageProps & { view: ProjectView; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <ProjectHeader board={board} view={view} opened={opened?.kind === 'note' ? opened.note.path : null} />
      <div className={opened ? BESIDE_PANEL : ALONE}>
        <div className={opened ? 'min-w-0 max-lg:hidden' : 'min-w-0'}>{children}</div>
        {opened && <Panel board={board} view={view} opened={opened} text={text} />}
      </div>
    </main>
  );
}

/** Keyed by the note alone: new data only changes its props, so a conflict keeps what the user typed. */
function Panel({
  board,
  view,
  opened,
  text,
}: {
  board: BoardView;
  view: ProjectView;
  opened: OpenedNote;
  text: PanelText | null;
}) {
  const place = { project: board.name, view };
  if (opened.kind === 'note')
    return (
      <NotePeek key={opened.note.path} place={place} note={opened.note} projectNote={opened.projectNote} text={text} />
    );
  return (
    <TaskPeek
      key={opened.card.path}
      place={place}
      card={opened.card}
      columns={board.columns.map((column) => column.name)}
      text={text}
    />
  );
}
