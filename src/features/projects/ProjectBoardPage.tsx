import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { projectFromSegment, projectHref } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { Board } from './Board';
import { peekView } from './peek-data';
import { PeekSlot } from './PeekSlot';
import { ProjectHeader } from './ProjectHeader';
import { boardView } from './projects-data';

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
            colors={board.columnColors}
            opened={opened?.kind === 'task' ? opened.card.path : null}
          />
        </div>
        {opened && (
          <PeekSlot
            messages={messages}
            board={board}
            opened={opened}
            strictLineBreaks={index.settings.strictLineBreaks}
            closeHref={projectHref(board.name)}
          />
        )}
      </div>
    </main>
  );
}
