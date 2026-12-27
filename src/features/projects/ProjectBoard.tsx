'use client';

import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { Board } from './Board';
import { ProjectPage, type ProjectPageProps } from './ProjectPage';

export function ProjectBoard({ board, opened, text }: ProjectPageProps) {
  const copy = useSharedMessages().projects;
  return (
    <ProjectPage board={board} view="board" opened={opened} text={text}>
      <div aria-label={copy.boardLabel(board.name)} role="group">
        <Board
          project={board.name}
          columns={board.columns}
          colors={board.columnColors}
          opened={opened?.kind === 'task' ? opened.card.path : null}
        />
      </div>
    </ProjectPage>
  );
}
