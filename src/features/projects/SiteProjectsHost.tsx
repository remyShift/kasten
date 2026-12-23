'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useTransition, type ReactNode } from 'react';
import type { DateNotation } from '@/shared/dates';
import { useMessages } from '@/shared/i18n/use-messages';
import { obsidianOpenUri } from '@/shared/obsidian-uri';
import { noteHref, projectHref, projectTimelineHref } from '@/shared/routes';
import type { TaskDeletion } from './peek-data';
import { ProjectsHostProvider, type OpenPanel, type ProjectLinks, type ProjectsHost } from './projects-host';
import { SiteTextEditor } from './SiteTextEditor';
import { siteActions } from './site-actions';

/** What the site gives the project pages (ADR 0041): its routes, and its API for every change. */
export function SiteProjectsHost({
  vaultName,
  dateNotation,
  deletion = null,
  children,
}: {
  vaultName: string;
  dateNotation: DateNotation;
  /** Of the task open in the panel. */
  deletion?: TaskDeletion | null;
  children: ReactNode;
}) {
  const { deleteConfirm } = useMessages().projects;
  const router = useRouter();
  const reload = useReload();
  const host = useMemo(
    (): ProjectsHost => ({
      Link,
      links: siteLinks(vaultName),
      dateNotation,
      open: (href, options) => (options ? router.push(href, options) : router.push(href)),
      actions: siteActions({
        reload,
        deletion,
        confirmDeletion: (trash, title) => confirm(deleteConfirm[trash](title)),
      }),
      confirm,
      followPanel,
      TextEditor: SiteTextEditor,
    }),
    [vaultName, dateNotation, deletion, router, reload, deleteConfirm],
  );
  return <ProjectsHostProvider value={host}>{children}</ProjectsHostProvider>;
}

const confirm = (question: string) => window.confirm(question);

const siteLinks = (vaultName: string): ProjectLinks => {
  const project: ProjectLinks['project'] = (name, view) =>
    view === 'board' ? projectHref(name) : projectTimelineHref(name);
  return {
    projects: '/projects',
    settings: '/settings',
    project,
    peek: (name, view, path) => `${project(name, view)}?peek=${encodeURIComponent(path)}`,
    note: noteHref,
    obsidian: (path) => obsidianOpenUri(vaultName, path),
  };
};

/** Has the server draw the page again, and answers once that page is on screen. */
function useReload(): () => Promise<void> {
  const router = useRouter();
  const [reloading, startReload] = useTransition();
  const waiting = useRef<(() => void)[]>([]);
  useEffect(() => {
    if (!reloading) waiting.current.splice(0).forEach((answer) => answer());
  }, [reloading]);
  return useCallback(
    () =>
      new Promise((answer) => {
        waiting.current.push(answer);
        startReload(() => router.refresh());
      }),
    [router],
  );
}

/** The window listens for the panel's keys, and the browser asks its own question before it leaves the page. */
function followPanel({ save, close, unsaved }: OpenPanel): () => void {
  function onKey(event: KeyboardEvent) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      if (save()) event.preventDefault();
    } else if (event.key === 'Escape' && !event.defaultPrevented) close();
  }
  const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
  window.addEventListener('keydown', onKey);
  if (unsaved) window.addEventListener('beforeunload', onUnload);
  return () => {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('beforeunload', onUnload);
  };
}
