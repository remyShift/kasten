import Link from 'next/link';
import type { Messages } from '@/shared/i18n/fr';
import { NewProjectForm } from './NewProjectForm';
import type { ProjectsOverview } from './projects-data';

/** The projects of the vault as folders, or the invitation to start a first one; then the form for a new one. */
export function ProjectsView({ messages, overview }: { messages: Messages; overview: ProjectsOverview }) {
  if (overview.root === null) return <Invitation messages={messages} folder={overview.createIn} />;
  return (
    <>
      {overview.projects.length === 0 ? (
        <p className="mt-6 text-15 text-muted">{messages.projects.noProjects(overview.root)}</p>
      ) : (
        <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
          {overview.projects.map((project) => (
            <li key={project.folder}>
              <ProjectFolder messages={messages} project={project} />
            </li>
          ))}
        </ul>
      )}
      {overview.notes.length > 0 && <RootNotes messages={messages} notes={overview.notes} />}
      <div className="mt-8">
        <NewProjectForm />
      </div>
    </>
  );
}

/**
 * The notes lying at the root of the projects folder, beside the projects: index cards, not
 * folders, each opening its note; the general template stamped as such (ADR 0022).
 */
function RootNotes({ messages, notes }: { messages: Messages; notes: ProjectsOverview['notes'] }) {
  const copy = messages.projects;
  return (
    <section aria-labelledby={ROOT_NOTES_TITLE_ID} className="mt-8">
      <h2 id={ROOT_NOTES_TITLE_ID} className="font-grotesk text-20 font-bold">
        {copy.rootNotesTitle}
      </h2>
      <p className="mt-1 text-14 text-muted">{copy.rootNotesHint}</p>
      <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
        {notes.map((note) => (
          <li key={note.path}>
            <Link
              href={note.href}
              className="card raised flex min-h-24 flex-col gap-1.5 border-t-6 border-t-accent px-4 pt-3 pb-3.5 hover:no-underline hover:shadow-lift"
            >
              <span className="eyebrow">{copy.rootNoteKind}</span>
              <span className="font-serif text-18 leading-snug">{note.title}</span>
              {note.generalTemplate && (
                <span className="stamp mt-auto -rotate-2 self-start px-1.5 text-12">{copy.generalTemplateStamp}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The section is once on the page: its title names it. */
const ROOT_NOTES_TITLE_ID = 'projects-root-notes';

/** A vault without a projects folder: what creating a first project will make, and the form for it. */
function Invitation({ messages, folder }: { messages: Messages; folder: string }) {
  return (
    <section className="paper ruled margin-rule mt-6 max-w-[46em] bg-position-[0_14px] py-6 pr-8 pl-18 leading-rule">
      <h2 className="font-grotesk text-24 font-bold">{messages.projects.inviteTitle}</h2>
      <p className="mt-2 text-15">{messages.projects.inviteBody(folder)}</p>
      <div className="mt-5">
        <NewProjectForm />
      </div>
    </section>
  );
}

function ProjectFolder({ messages, project }: { messages: Messages; project: ProjectsOverview['projects'][number] }) {
  const copy = messages.projects;
  const share = project.tasks === 0 ? 0 : (project.done / project.tasks) * 100;
  return (
    <Link
      href={project.href}
      className="kraft flex flex-col gap-2 px-4 pt-3.5 pb-4 shadow-kraft hover:no-underline hover:shadow-lift"
    >
      <span className="font-grotesk text-20 font-bold">{project.name}</span>
      <span className="flex items-baseline justify-between gap-3 text-13">
        <span>{copy.tasks(project.tasks)}</span>
        <span className="text-muted">{copy.done(project.done)}</span>
      </span>
      <span
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={project.tasks}
        aria-valuenow={project.done}
        aria-label={copy.progressLabel(project.done, project.tasks)}
        className="block h-1.5 w-full bg-kraft-line"
      >
        <span className="block h-full bg-accent" style={{ width: `${share}%` }} />
      </span>
    </Link>
  );
}
