import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Messages } from '@/shared/i18n/fr';
import { MAX_COLUMNS } from '@/shared/limits';
import { projectHref, projectTimelineHref } from '@/shared/routes';
import { ActionButton } from './ActionButton';
import { ColumnsEditor } from './ColumnsEditor';
import type { BoardView } from './projects-data';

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
      <TemplatesBlock messages={messages} board={board} />
      {board.hidden.columns > 0 && (
        <p role="status" className="kraft mt-3.5 px-3.5 py-2.5 text-14">
          {copy.hiddenColumns(MAX_COLUMNS, board.hidden.columns, board.hidden.tasks)}
        </p>
      )}
    </header>
  );
}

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

/** What a new task of the project starts from (ADR 0014, 0022). */
function TemplatesBlock({ messages, board }: { messages: Messages; board: BoardView }) {
  const copy = messages.projects;
  const { templates } = board;
  const own = usedOwnTemplate(templates);
  return (
    <section aria-labelledby={TEMPLATES_TITLE_ID} className="mt-3 flex flex-col gap-2 text-13">
      <h2 id={TEMPLATES_TITLE_ID} className="eyebrow">
        {copy.templatesTitle}
      </h2>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        <GeneralSlot messages={messages} templates={templates} />
        {own !== undefined && (
          <>
            <span aria-hidden className="font-grotesk text-15 font-bold">
              +
            </span>
            <OwnSlot messages={messages} board={board} own={own} />
          </>
        )}
      </div>
      <p>{templatesOutcome(copy, templates, own)}</p>
      {templates.mode === 'single' && templates.own && templates.own.path !== templates.general?.path && (
        <p className="text-muted">{copy.ownIgnored(templates.own.name)}</p>
      )}
      <p className="text-muted">
        {copy.templateModes[templates.mode]} ·{' '}
        <Link href="/settings" className="font-grotesk font-bold">
          {copy.changeTemplateMode}
        </Link>
      </p>
    </section>
  );
}

type TemplatesView = BoardView['templates'];

/** The block is once on a page: its title names it. */
const TEMPLATES_TITLE_ID = 'new-task-templates';

/**
 * The project's own template as a new task uses it: undefined when it has no place (single mode,
 * or the very note the general one is), null when the project has none yet.
 */
function usedOwnTemplate(templates: TemplatesView): TemplatesView['own'] | undefined {
  if (templates.mode === 'single') return undefined;
  if (templates.own && templates.own.path === templates.general?.path) return undefined;
  return templates.own;
}

function templatesOutcome(
  copy: Messages['projects'],
  templates: TemplatesView,
  own: TemplatesView['own'] | undefined,
): string {
  const readable = (template: TemplatesView['own'] | undefined) => Boolean(template && !template.missing);
  if (readable(templates.general) && readable(own)) return copy.templatesMerged;
  return readable(templates.general) || readable(own) ? copy.templateUsed : copy.noTemplateUsed;
}

function GeneralSlot({ messages, templates }: { messages: Messages; templates: TemplatesView }) {
  const copy = messages.projects;
  const { general } = templates;
  return (
    <TemplateSlot label={copy.generalSlot} template={general} messages={messages}>
      {general?.missing && (
        <Link href="/settings" className="font-grotesk font-bold">
          {copy.fixGeneralTemplate}
        </Link>
      )}
      {!general && !templates.generalSet && (
        <>
          <ActionButton
            url="/api/projects/general-template"
            body={{}}
            label={copy.createGeneralTemplate(templates.generalDefault.name, templates.generalDefault.folder)}
            conflict={copy.generalTemplateExists}
            failed={copy.actionFailed}
          />
          <Link href="/settings" className="font-grotesk font-bold">
            {copy.chooseGeneralTemplate}
          </Link>
        </>
      )}
    </TemplateSlot>
  );
}

function OwnSlot({ messages, board, own }: { messages: Messages; board: BoardView; own: TemplatesView['own'] }) {
  const copy = messages.projects;
  return (
    <TemplateSlot label={copy.ownSlot} template={own} messages={messages}>
      {own?.missing && <span>{copy.fixOwnTemplate}</span>}
      {!own && (
        <ActionButton
          url="/api/projects/template"
          body={{ project: board.name }}
          label={copy.createOwnTemplate}
          conflict={copy.templateExists}
          failed={copy.actionFailed}
        />
      )}
    </TemplateSlot>
  );
}

function TemplateSlot({
  label,
  template,
  messages,
  children,
}: {
  label: string;
  template: TemplatesView['own'];
  messages: Messages;
  children: ReactNode;
}) {
  const copy = messages.projects;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className={template && !template.missing ? FILLED_SLOT : EMPTY_SLOT}>
        <span className="text-muted">{label} ·</span>
        {template && !template.missing && (
          <a href={template.uri} className="font-grotesk font-bold">
            {template.name}
          </a>
        )}
        {template?.missing && <span className="text-accent-text">{copy.templateNotFound(template.name)}</span>}
        {!template && <span className="text-muted">{copy.noTemplate}</span>}
      </span>
      {children}
    </span>
  );
}

const FILLED_SLOT = 'card border border-line inline-flex items-baseline gap-1.5 px-2.5 py-1';
const EMPTY_SLOT = 'inline-flex items-baseline gap-1.5 border border-dashed border-line px-2.5 py-1';
