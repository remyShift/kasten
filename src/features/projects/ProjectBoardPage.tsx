import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { projectFromSegment } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { Board } from './Board';
import { ProjectHeader } from './ProjectHeader';
import { boardView } from './projects-data';

export async function ProjectBoardPage({ segment }: { segment: string }) {
  const t = await getMessages();
  await connection();
  const { db, settings } = getIndex();
  const board = await boardView(db, settings, projectFromSegment(segment));
  if (!board) notFound();
  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <ProjectHeader t={t} board={board} view="board" />
      <div aria-label={t.projects.boardLabel(board.name)} role="group" className="mt-5">
        <Board project={board.name} columns={board.columns} />
      </div>
    </main>
  );
}
