'use client';

import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { NewProjectForm } from './NewProjectForm';
import type { ProjectsOverview } from './projects-data';
import { useProjectsHost } from './projects-host';

/** The projects page: the site's, and the one the Obsidian plugin draws (ADR 0041). */
export function ProjectsView({ overview }: { overview: ProjectsOverview }) {
  const copy = useSharedMessages().projects;
  return (
    <main className="mx-auto max-w-page px-gutter pt-6 pb-16">
      <h1 className="font-grotesk text-32 font-bold tracking-tight">{copy.title}</h1>
      <p className="mt-1 text-15 text-muted">{copy.subtitle}</p>
      {overview.root === null ? (
        <Invitation folder={overview.createIn} />
      ) : (
        <ProjectsFolder root={overview.root} overview={overview} />
      )}
    </main>
  );
}

function ProjectsFolder({ root, overview }: { root: string; overview: ProjectsOverview }) {
  const copy = useSharedMessages().projects;
  return (
    <>
      {overview.projects.length === 0 ? (
        <p className="mt-6 text-15 text-muted">{copy.noProjects(root)}</p>
      ) : (
        <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
          {overview.projects.map((project) => (
            <li key={project.folder}>
              <ProjectCard project={project} />
            </li>
          ))}
        </ul>
      )}
      {overview.notes.length > 0 && <RootNotes notes={overview.notes} />}
      <div className="mt-8">
        <NewProjectForm />
      </div>
    </>
  );
}

/** Notes at the root of the projects folder, the general template stamped as such (ADR 0022). */
function RootNotes({ notes }: { notes: ProjectsOverview['notes'] }) {
  const copy = useSharedMessages().projects;
  const { Link, links } = useProjectsHost();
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
              href={links.note(note.path)}
              className="card pressable flex min-h-24 flex-col gap-1.5 border-t-6 border-t-accent px-4 pt-3 pb-3.5 [--edge-top:6px]"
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

function Invitation({ folder }: { folder: string }) {
  const copy = useSharedMessages().projects;
  return (
    <section className="paper ruled margin-rule mt-6 max-w-[46em] bg-position-[0_14px] py-6 pr-8 pl-18 leading-rule">
      <h2 className="font-grotesk text-24 font-bold">{copy.inviteTitle}</h2>
      <p className="mt-2 text-15">{copy.inviteBody(folder)}</p>
      <div className="mt-5">
        <NewProjectForm />
      </div>
    </section>
  );
}

function ProjectCard({ project }: { project: ProjectsOverview['projects'][number] }) {
  const copy = useSharedMessages().projects;
  const { Link, links } = useProjectsHost();
  const share = project.tasks === 0 ? 0 : (project.done / project.tasks) * 100;
  return (
    <Link href={links.project(project.name, 'board')} className="kraft pressable flex flex-col gap-2 px-4 pt-3.5 pb-4">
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
