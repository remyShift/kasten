import Link from 'next/link';
import type { Messages } from '@/shared/i18n/fr';
import { NewProjectForm } from './NewProjectForm';
import type { ProjectsOverview } from './projects-data';

/** The projects of the vault as folders, or the invitation to start a first one; then the form for a new one. */
export function ProjectsView({ t, overview }: { t: Messages; overview: ProjectsOverview }) {
  const p = t.projects;
  return (
    <>
      {overview.root === null ? (
        <section className="paper ruled margin-rule mt-6 max-w-[46em] py-6 pr-8 pl-18 bg-position-[0_14px] leading-rule">
          <h2 className="font-grotesk text-24 font-bold">{p.inviteTitle}</h2>
          <p className="mt-2 text-15">{p.inviteBody(overview.createIn)}</p>
          <div className="mt-5">
            <NewProjectForm />
          </div>
        </section>
      ) : (
        <>
          {overview.projects.length === 0 ? (
            <p className="mt-6 text-15 text-muted">{p.noProjects(overview.root)}</p>
          ) : (
            <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
              {overview.projects.map((project) => (
                <li key={project.folder}>
                  <Link href={project.href} className="kraft flex flex-col gap-2 rounded-t-folder px-4 pt-3.5 pb-4 shadow-kraft hover:no-underline hover:shadow-lift">
                    <span className="font-grotesk text-20 font-bold">{project.name}</span>
                    <span className="flex items-baseline justify-between gap-3 text-13">
                      <span>{p.tasks(project.tasks)}</span>
                      <span className="text-muted">{p.done(project.done)}</span>
                    </span>
                    <span
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={project.tasks}
                      aria-valuenow={project.done}
                      aria-label={p.progressLabel(project.done, project.tasks)}
                      className="block h-1.5 w-full bg-kraft-line"
                    >
                      <span className="block h-full bg-accent" style={{ width: `${project.tasks === 0 ? 0 : (project.done / project.tasks) * 100}%` }} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-8">
            <NewProjectForm />
          </div>
        </>
      )}
    </>
  );
}
