'use client';

import type { ReactNode } from 'react';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { MAX_COLUMNS } from '@/shared/limits';
import { ActionButton } from './ActionButton';
import { ColumnsEditor } from './ColumnsEditor';
import type { BoardView } from './projects-data';
import { useProjectsHost, type ProjectView } from './projects-host';

export function ProjectHeader({
  board,
  view,
  opened = null,
}: {
  board: BoardView;
  view: ProjectView;
  /** The note of the project open in the panel. */
  opened?: string | null;
}) {
  const copy = useSharedMessages().projects;
  const { Link, links } = useProjectsHost();
  return (
    <header>
      <Link href={links.projects} className="text-14">
        {copy.allProjects}
      </Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <h1 className="font-grotesk text-32 font-bold tracking-tight">{board.name}</h1>
        <NotesMenu board={board} view={view} opened={opened} />
        <ViewLinks name={board.name} view={view} />
      </div>
      <ProjectSettings board={board} />
      <TemplatesBlock board={board} />
      {board.hidden.columns > 0 && (
        <p role="status" className="kraft mt-3.5 px-3.5 py-2.5 text-14">
          {copy.hiddenColumns(MAX_COLUMNS, board.hidden.columns, board.hidden.tasks)}
        </p>
      )}
    </header>
  );
}

function ViewLinks({ name, view }: { name: string; view: ProjectView }) {
  const copy = useSharedMessages().projects;
  const { Link, links } = useProjectsHost();
  return (
    <nav aria-label={copy.viewsLabel} className="flex gap-1.5">
      <Link
        href={links.project(name, 'board')}
        aria-current={view === 'board' ? 'page' : undefined}
        className="btn btn-sm hover:no-underline aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-on-accent"
      >
        {copy.boardView}
      </Link>
      <Link
        href={links.project(name, 'timeline')}
        aria-current={view === 'timeline' ? 'page' : undefined}
        className="btn btn-sm hover:no-underline aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-on-accent"
      >
        {copy.timelineView}
      </Link>
    </nav>
  );
}

function NotesMenu({ board, view, opened }: { board: BoardView; view: ProjectView; opened: string | null }) {
  const copy = useSharedMessages().projects;
  const { Link, links } = useProjectsHost();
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
                  href={links.peek(board.name, view, note.path)}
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

function ProjectSettings({ board }: { board: BoardView }) {
  const copy = useSharedMessages().projects;
  const { links, actions } = useProjectsHost();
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
        <a href={links.obsidian(board.obsidianView)} className="font-grotesk font-bold">
          {copy.openObsidianView}
        </a>
      ) : (
        <ActionButton
          act={() => actions.createObsidianView(board.name)}
          label={copy.createObsidianView}
          exists={copy.obsidianViewExists}
          failed={copy.actionFailed}
        />
      )}
    </div>
  );
}

/** What a new task of the project starts from (ADR 0014, 0022). */
function TemplatesBlock({ board }: { board: BoardView }) {
  const copy = useSharedMessages().projects;
  const { Link, links } = useProjectsHost();
  const { templates } = board;
  const own = usedOwnTemplate(templates);
  return (
    <section aria-labelledby={TEMPLATES_TITLE_ID} className="mt-3 flex flex-col gap-2 text-13">
      <h2 id={TEMPLATES_TITLE_ID} className="eyebrow">
        {copy.templatesTitle}
      </h2>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        <GeneralSlot templates={templates} />
        {own !== undefined && (
          <>
            <span aria-hidden className="font-grotesk text-15 font-bold">
              +
            </span>
            <OwnSlot project={board.name} own={own} />
          </>
        )}
      </div>
      <p>{templatesOutcome(copy, templates, own)}</p>
      {templates.mode === 'single' && templates.own && templates.own.path !== templates.general?.path && (
        <p className="text-muted">{copy.ownIgnored(templates.own.name)}</p>
      )}
      <p className="text-muted">
        {copy.templateModes[templates.mode]} ·{' '}
        <Link href={links.settings} className="font-grotesk font-bold">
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
  copy: SharedMessages['projects'],
  templates: TemplatesView,
  own: TemplatesView['own'] | undefined,
): string {
  const readable = (template: TemplatesView['own'] | undefined) => Boolean(template && !template.missing);
  if (readable(templates.general) && readable(own)) return copy.templatesMerged;
  return readable(templates.general) || readable(own) ? copy.templateUsed : copy.noTemplateUsed;
}

function GeneralSlot({ templates }: { templates: TemplatesView }) {
  const copy = useSharedMessages().projects;
  const { Link, links, actions } = useProjectsHost();
  const { general } = templates;
  return (
    <TemplateSlot label={copy.generalSlot} template={general}>
      {general?.missing && (
        <Link href={links.settings} className="font-grotesk font-bold">
          {copy.fixGeneralTemplate}
        </Link>
      )}
      {!general && !templates.generalSet && (
        <>
          <ActionButton
            act={actions.createGeneralTemplate}
            label={copy.createGeneralTemplate(templates.generalDefault.name, templates.generalDefault.folder)}
            exists={copy.generalTemplateExists}
            failed={copy.actionFailed}
          />
          <Link href={links.settings} className="font-grotesk font-bold">
            {copy.chooseGeneralTemplate}
          </Link>
        </>
      )}
    </TemplateSlot>
  );
}

function OwnSlot({ project, own }: { project: string; own: TemplatesView['own'] }) {
  const copy = useSharedMessages().projects;
  const { actions } = useProjectsHost();
  return (
    <TemplateSlot label={copy.ownSlot} template={own}>
      {own?.missing && <span>{copy.fixOwnTemplate}</span>}
      {!own && (
        <ActionButton
          act={() => actions.createTaskTemplate(project)}
          label={copy.createOwnTemplate}
          exists={copy.templateExists}
          failed={copy.actionFailed}
        />
      )}
    </TemplateSlot>
  );
}

function TemplateSlot({
  label,
  template,
  children,
}: {
  label: string;
  template: TemplatesView['own'];
  children: ReactNode;
}) {
  const copy = useSharedMessages().projects;
  const { links } = useProjectsHost();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className={template && !template.missing ? FILLED_SLOT : EMPTY_SLOT}>
        <span className="text-muted">{label} ·</span>
        {template && !template.missing && (
          <a href={links.obsidian(template.path)} className="font-grotesk font-bold">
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
