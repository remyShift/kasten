import Link from 'next/link';
import type { Messages } from '@/shared/i18n/fr';
import { projectHref, projectTimelineHref } from '@/shared/routes';
import { ActionButton } from './ActionButton';
import { ColumnsEditor } from './ColumnsEditor';
import type { BoardView } from './projects-data';

/**
 * A project's name, its notes, its two views, and its settings: columns, task template, Obsidian
 * view. `opened` is the note open in the board's panel.
 */
export function ProjectHeader({
  messages,
  board,
  view,
  opened = null,
}: {
  messages: Messages;
  board: BoardView;
  view: 'board' | 'timeline';
  opened?: string | null;
}) {
  const copy = messages.projects;
  return (
    <header>
      <Link href="/projects" className="text-14">
        {copy.allProjects}
      </Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <h1 className="font-grotesk text-32 font-bold tracking-tight">{board.name}</h1>
        <NotesMenu
          messages={messages}
          board={board}
          opened={opened}
          here={view === 'board' ? projectHref(board.name) : projectTimelineHref(board.name)}
        />
        <ViewLinks messages={messages} name={board.name} view={view} />
      </div>
      <ProjectSettings messages={messages} board={board} />
    </header>
  );
}

/** The board and the timeline, the current one marked. */
function ViewLinks({ messages, name, view }: { messages: Messages; name: string; view: 'board' | 'timeline' }) {
  const copy = messages.projects;
  return (
    <nav aria-label={copy.viewsLabel} className="flex gap-1.5">
      <Link
        href={projectHref(name)}
        aria-current={view === 'board' ? 'page' : undefined}
        className="btn btn-sm hover:no-underline aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-on-accent"
      >
        {copy.boardView}
      </Link>
      <Link
        href={projectTimelineHref(name)}
        aria-current={view === 'timeline' ? 'page' : undefined}
        className="btn btn-sm hover:no-underline aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-on-accent"
      >
        {copy.timelineView}
      </Link>
    </nav>
  );
}

/** The project's notes that are not tasks, each opening in the panel of the page they are listed on, `here`. */
function NotesMenu({
  messages,
  board,
  opened,
  here,
}: {
  messages: Messages;
  board: BoardView;
  opened: string | null;
  here: string;
}) {
  const copy = messages.projects;
  return (
    <details aria-label={copy.notesLabel} className="relative mr-auto">
      <summary className="btn btn-sm cursor-pointer list-none">{copy.notes(board.notes.length)}</summary>
      <div className="popover left-0 w-80">
        {board.notes.length === 0 ? (
          <p className="text-13 text-muted">{copy.noNotes}</p>
        ) : (
          <ul className="dotted-rows *:last:border-b-0">
            {board.notes.map((note) => (
              <li key={note.path} className="py-1.5">
                <Link
                  href={`${here}?peek=${encodeURIComponent(note.path)}`}
                  scroll={false}
                  aria-current={note.path === opened || undefined}
                  className="block truncate text-14 aria-[current=true]:font-bold"
                >
                  {note.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}

function ProjectSettings({ messages, board }: { messages: Messages; board: BoardView }) {
  const copy = messages.projects;
  return (
    <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-2.5 border-y border-line py-2.5 text-13">
      <ColumnsEditor
        project={board.name}
        columns={board.ownColumns}
        setting={board.columnsSetting}
        colors={board.columnColors}
        colorsSetting={board.colorsSetting}
      />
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

/**
 * The project's own template and the shared one its tasks also start from (ADR 0014); when the
 * config sets no shared one, a word and a link to the setting that picks it.
 */
function TemplateSetting({ messages, board }: { messages: Messages; board: BoardView }) {
  const copy = messages.projects;
  const shared = board.sharedTemplate;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <OwnTemplate messages={messages} board={board} />
      {shared?.missing && <span className="text-accent-text">{copy.sharedTemplateMissing(shared.name)}</span>}
      {shared && !shared.missing && <span className="text-muted">{copy.sharedTemplate(shared.name)}</span>}
      {!board.sharedTemplateSet && (
        <span className="text-accent-text">
          {copy.noSharedTemplate}{' '}
          <Link href="/settings" className="font-grotesk font-bold">
            {copy.chooseSharedTemplate}
          </Link>
        </span>
      )}
    </span>
  );
}

/** The project's own template, one that cannot be found, or a button to write one, even beside a shared one. */
function OwnTemplate({ messages, board }: { messages: Messages; board: BoardView }) {
  const copy = messages.projects;
  const { template } = board;
  if (template?.missing) return <span className="text-accent-text">{copy.templateMissing(template.name)}</span>;
  if (template) return <span className="text-muted">{copy.template(template.name)}</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="text-muted">{copy.noOwnTemplate}</span>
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
