'use client';

import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { Board } from './Board';
import { ProjectPage, type ProjectPageProps } from './ProjectPage';

/** A project's board and its panel: the site's page, and the one the Obsidian plugin draws (ADR 0041). */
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
