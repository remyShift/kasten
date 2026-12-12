import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { NoteBody } from '@/features/note/NoteBody';
import type { Messages } from '@/shared/i18n/fr';
import { getMessages } from '@/shared/i18n/server';
import { projectFromSegment, projectHref } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { Board } from './Board';
import { taskPeekView, type TaskPeekView } from './peek-data';
import { ProjectHeader } from './ProjectHeader';
import { boardView, type BoardView } from './projects-data';
import { TaskPeek } from './TaskPeek';

/** A project's board, with the task `peek` names open in a panel beside it (ADR 0015). */
export async function ProjectBoardPage({ segment, peek }: { segment: string; peek: string | null }) {
  const messages = await getMessages();
  await connection();
  const index = getIndex();
  const board = await boardView(index.db, index.settings, projectFromSegment(segment));
  if (!board) notFound();
  const opened = peek ? await taskPeekView(index, board, peek) : null;
  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <ProjectHeader messages={messages} board={board} view="board" />
      <div className="mt-5 grid grid-cols-1 items-start gap-5 has-[aside]:grid-cols-[minmax(0,1fr)_minmax(380px,520px)]">
        <div aria-label={messages.projects.boardLabel(board.name)} role="group" className="min-w-0">
          <Board project={board.name} columns={board.columns} opened={opened?.card.path ?? null} />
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
  opened: TaskPeekView;
  strictLineBreaks: boolean;
}) {
  const { card, body, markdown } = opened;
  return (
    <TaskPeek
      // A save reloads the board: the panel starts again from the task as it now is.
      key={`${card.path}:${body?.version ?? ''}:${JSON.stringify(card.properties)}`}
      project={board.name}
      card={card}
      columns={board.columns.map((column) => column.name)}
      body={body}
      closeHref={projectHref(board.name)}
    >
      {markdown !== null && (
        <NoteBody
          markdown={markdown}
          strictLineBreaks={strictLineBreaks}
          missingLinkTitle={messages.note.missingLink}
        />
      )}
    </TaskPeek>
  );
}
