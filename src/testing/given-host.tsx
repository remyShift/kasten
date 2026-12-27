import type { ReactNode } from 'react';
import { vi } from 'vitest';
import {
  ProjectsHostProvider,
  type LinkProps,
  type OpenPanel,
  type ProjectActions,
  type ProjectLinks,
  type ProjectsHost,
} from '@/features/projects/projects-host';

type Given = Partial<Omit<ProjectsHost, 'actions'>> & { actions?: Partial<ProjectActions> };

export function givenHost({ actions, ...given }: Given = {}) {
  const panels: OpenPanel[] = [];
  const host = {
    Link: PlainLink,
    links: LINKS,
    dateNotation: { format: 'YYYY-MM-DD', locale: 'en' },
    open: vi.fn(),
    confirm: vi.fn(() => true),
    followPanel: (panel: OpenPanel) => {
      panels.push(panel);
      return () => void panels.splice(panels.indexOf(panel), 1);
    },
    ...given,
    actions: { ...allDone(), ...actions },
  } satisfies ProjectsHost;
  return {
    host,
    panel: () => panels.at(-1),
    wrapper: ({ children }: { children: ReactNode }) => (
      <ProjectsHostProvider value={host}>{children}</ProjectsHostProvider>
    ),
  };
}

const PlainLink = ({ href, className, style, children, ...aria }: LinkProps) => (
  <a href={href} className={className} style={style} aria-label={aria['aria-label']}>
    {children}
  </a>
);

const LINKS: ProjectLinks = {
  projects: '#projects',
  settings: '#settings',
  project: (name, view) => `#${view}/${name}`,
  peek: (name, view, path) => `#${view}/${name}/${path}`,
  note: (path) => `#note/${path}`,
  obsidian: (path) => `#obsidian/${path}`,
};

function allDone() {
  const done = async () => ({ ok: true }) as const;
  return {
    moveTask: vi.fn(done),
    createTask: vi.fn(done),
    saveNote: vi.fn(done),
    deleteTask: null,
    saveColumns: vi.fn(done),
    createProject: vi.fn(async (name: string) => ({ ok: true, name }) as const),
    createObsidianView: vi.fn(done),
    createTaskTemplate: vi.fn(done),
    createGeneralTemplate: vi.fn(done),
  } satisfies ProjectActions;
}

export function shadowContainer(document: Document = globalThis.document): HTMLElement {
  const shadow = document.body.appendChild(document.createElement('div')).attachShadow({ mode: 'open' });
  return shadow.appendChild(document.createElement('div'));
}

export function otherWindowDocument(): Document {
  return document.body.appendChild(document.createElement('iframe')).contentDocument!;
}
