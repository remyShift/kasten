import Link from 'next/link';
import type { Messages } from '@/shared/i18n/fr';
import { projectHref, projectTimelineHref } from '@/shared/routes';
import { ActionButton } from './ActionButton';
import { ColumnsEditor } from './ColumnsEditor';
import type { BoardView } from './projects-data';

/** A project's name, its two views, and its settings: columns, task template, Obsidian view. */
export function ProjectHeader({
  messages,
  board,
  view,
}: {
  messages: Messages;
  board: BoardView;
  view: 'board' | 'timeline';
}) {
  const copy = messages.projects;
  return (
    <header>
      <Link href="/projects" className="text-14">
        {copy.allProjects}
      </Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <h1 className="font-grotesk text-32 font-bold tracking-tight">{board.name}</h1>
        <nav aria-label={copy.viewsLabel} className="flex gap-1.5">
          <Link
            href={projectHref(board.name)}
            aria-current={view === 'board' ? 'page' : undefined}
            className="btn btn-sm hover:no-underline aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-on-accent"
          >
            {copy.boardView}
          </Link>
          <Link
            href={projectTimelineHref(board.name)}
            aria-current={view === 'timeline' ? 'page' : undefined}
            className="btn btn-sm hover:no-underline aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-on-accent"
          >
            {copy.timelineView}
          </Link>
        </nav>
      </div>
      <ProjectSettings messages={messages} board={board} />
    </header>
  );
}

function ProjectSettings({ messages, board }: { messages: Messages; board: BoardView }) {
  const copy = messages.projects;
  return (
    <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-2.5 border-y border-line py-2.5 text-13">
      <ColumnsEditor project={board.name} columns={board.ownColumns} setting={board.columnsSetting} />
      <TemplateSetting messages={messages} board={board} />
      {board.obsidianView ? (
        <a href={board.obsidianView.uri} className="font-grotesk font-bold">
          {copy.openObsidianView}
        </a>
      ) : (
        <ActionButton
          url="/api/projects/obsidian-view"
          body={{ project: board.name }}
          label={copy.createObsidianView}
          conflict={copy.obsidianViewExists}
          failed={copy.actionFailed}
        />
      )}
    </div>
  );
}

/** The template new tasks start from, one that cannot be found, or a button to write one. */
function TemplateSetting({ messages, board }: { messages: Messages; board: BoardView }) {
  const copy = messages.projects;
  const { template } = board;
  if (template?.missing) return <span className="text-accent-text">{copy.templateMissing(template.name)}</span>;
  if (template) return <span className="text-muted">{copy.template(template.name)}</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="text-muted">{copy.noTemplate}</span>
      <ActionButton
        url="/api/projects/template"
        body={{ project: board.name }}
        label={copy.createTemplate}
        conflict={copy.templateExists}
        failed={copy.actionFailed}
      />
    </span>
  );
}
