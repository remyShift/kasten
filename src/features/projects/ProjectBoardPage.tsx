import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { NoteBody } from '@/features/note/NoteBody';
import type { Messages } from '@/shared/i18n/fr';
import { getMessages } from '@/shared/i18n/server';
import { projectFromSegment, projectHref } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { Board } from './Board';
import { NotePeek } from './NotePeek';
import { peekView, type PeekView } from './peek-data';
import { ProjectHeader } from './ProjectHeader';
import { boardView, type BoardView } from './projects-data';
import { TaskPeek } from './TaskPeek';

/** A project's board, with the task or note `peek` names open in a panel beside it (ADR 0015). */
export async function ProjectBoardPage({ segment, peek }: { segment: string; peek: string | null }) {
  const messages = await getMessages();
  await connection();
  const index = getIndex();
  const board = await boardView(index.db, index.settings, projectFromSegment(segment));
  if (!board) notFound();
  const opened = peek ? await peekView(index, board, peek) : null;
  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <ProjectHeader
        messages={messages}
        board={board}
        view="board"
        opened={opened?.kind === 'note' ? opened.note.path : null}
      />
      <div className="mt-5 grid grid-cols-1 items-start gap-5 has-[aside]:grid-cols-[minmax(0,1fr)_minmax(380px,520px)]">
        <div aria-label={messages.projects.boardLabel(board.name)} role="group" className="min-w-0">
          <Board
            project={board.name}
            columns={board.columns}
            opened={opened?.kind === 'task' ? opened.card.path : null}
          />
        </div>
        {opened && (
          <Panel messages={messages} board={board} opened={opened} strictLineBreaks={index.settings.strictLineBreaks} />
        )}
      </div>
    </main>
  );
}

function Panel({
  messages,
  board,
  opened,
  strictLineBreaks,
}: {
  messages: Messages;
  board: BoardView;
  opened: PeekView;
  strictLineBreaks: boolean;
}) {
  const rendered = opened.markdown !== null && (
    <NoteBody
      markdown={opened.markdown}
      strictLineBreaks={strictLineBreaks}
      missingLinkTitle={messages.note.missingLink}
    />
  );
  const closeHref = projectHref(board.name);
  // Keyed by the note alone: a reload only changes its props, so a conflict keeps what the user typed.
  if (opened.kind === 'note') {
    return (
      <NotePeek
        key={opened.note.path}
        note={opened.note}
        projectNote={opened.projectNote}
        body={opened.body}
        closeHref={closeHref}
      >
        {rendered}
      </NotePeek>
    );
  }
  return (
    <TaskPanel board={board} opened={opened} closeHref={closeHref}>
      {rendered}
    </TaskPanel>
  );
}

function TaskPanel({
  board,
  opened,
  closeHref,
  children,
}: {
  board: BoardView;
  opened: Extract<PeekView, { kind: 'task' }>;
  closeHref: string;
  children: React.ReactNode;
}) {
  return (
    <TaskPeek
      key={opened.card.path}
      project={board.name}
      card={opened.card}
      columns={board.columns.map((column) => column.name)}
      body={opened.body}
      closeHref={closeHref}
    >
      {children}
    </TaskPeek>
  );
}
