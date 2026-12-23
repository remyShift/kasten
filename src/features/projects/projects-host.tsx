'use client';

import { createContext, useContext, type AnchorHTMLAttributes, type ComponentType } from 'react';
import type { DateNotation } from '@/shared/dates';
import type { Properties, PropertyValue } from '@/vault-index/frontmatter';
import type { TextEditorProps } from './panel-text';

export type ProjectView = 'board' | 'timeline';

/**
 * What the project pages need from whoever draws them (ADR 0041): the site (`SiteProjectsHost.tsx`),
 * or the Obsidian plugin, which has neither Next nor routes to call.
 */
export interface ProjectsHost {
  Link: ComponentType<LinkProps>;
  links: ProjectLinks;
  /** How the vault writes its dates (ADR 0048): the timeline reads them so, and the panel writes a new one so. */
  dateNotation: DateNotation;
  /** Goes to one of the links; `scroll` as on a `Link`. */
  open: (href: string, options?: { scroll: boolean }) => void;
  actions: ProjectActions;
  /** Asked before changes not saved yet are lost: the answer decides whether the click goes on, so it cannot wait. */
  confirm: (question: string) => boolean;
  /** Called with the panel open, and again when `unsaved` changes; gives back how to stop following it. */
  followPanel: (panel: OpenPanel) => () => void;
  /** Called when a modal dialog opens; gives back what to call once it is closed. */
  followDialog?: () => () => void;
  /** Edits a note's text in the panel; without it, the panel links to the note instead. */
  TextEditor?: ComponentType<TextEditorProps>;
}

type AnchorProps = 'className' | 'style' | 'draggable' | 'children' | 'aria-label' | 'aria-current';

export interface LinkProps extends Pick<AnchorHTMLAttributes<HTMLAnchorElement>, AnchorProps> {
  href: string;
  /** False where the page stays as far down as it was: the link opens or closes something beside what is read. */
  scroll?: boolean;
}

export interface ProjectLinks {
  projects: string;
  /** Where the general task template is chosen. */
  settings: string;
  project: (name: string, view: ProjectView) => string;
  /** The project's page with one of its tasks or notes open in the panel. */
  peek: (name: string, view: ProjectView, path: string) => string;
  note: (path: string) => string;
  /** Opens a note or a Bases file in Obsidian. */
  obsidian: (path: string) => string;
}

/** The keys are the caller's to listen to: each function says whether the key was the panel's, which keeps it from anything else. */
export interface OpenPanel {
  /** ⌘S: saves when the focus is in the panel. */
  save: () => boolean;
  /** Escape: closes the panel, unless the focus is in a field or a dialog, which keep the key. */
  close: () => boolean;
  unsaved: boolean;
}

export type Outcome<Refusal extends string> = { ok: true } | { ok: false; refused: Refusal };

/**
 * Each answers once the pages are drawn from data that holds its effect, or the change that made it
 * refuse: what the user sees never goes back a step.
 */
export interface ProjectActions {
  moveTask: (move: TaskMove) => Promise<Outcome<'conflict' | 'gone' | 'unreadable' | 'failed'>>;
  createTask: (task: NewTask) => Promise<Outcome<'exists' | 'invalid' | 'template-broken' | 'failed'>>;
  saveNote: (save: NoteSave) => Promise<SaveOutcome>;
  /**
   * Asks the user first. Null when the note open in the panel offers no deletion. It may answer before
   * the pages know: the panel then closes, on a page read again.
   */
  deleteTask: ((task: { path: string; title: string }) => Promise<Outcome<DeletionRefusal>>) | null;
  saveColumns: (
    change: { project: string } & PropertyChange,
  ) => Promise<Outcome<'conflict' | 'invalid' | 'unreadable' | 'failed'>>;
  /** The name may come back cleaned: it is the project's folder. The caller of the action then opens its board. */
  createProject: (name: string) => Promise<{ ok: true; name: string } | { ok: false; refused: ProjectRefusal }>;
  createObsidianView: (project: string) => Promise<Outcome<CreationRefusal>>;
  createTaskTemplate: (project: string) => Promise<Outcome<CreationRefusal>>;
  createGeneralTemplate: () => Promise<Outcome<CreationRefusal>>;
}

export type DeletionRefusal = 'cancelled' | 'conflict' | 'gone' | 'has-subtasks' | 'trash-changed' | 'failed';
export type ProjectRefusal = 'exists' | 'invalid' | 'failed';
export type CreationRefusal = 'exists' | 'failed';

export interface TaskMove {
  path: string;
  /** The status the user saw, as the note has it. */
  from: PropertyValue;
  to: string;
}

export interface NewTask {
  project: string;
  status: string;
  title: string;
  parent?: string;
}

/** Null removes a property; each one is checked against the value the user saw (ADR 0010). */
export interface PropertyChange {
  set: Record<string, PropertyValue | null>;
  expect: Record<string, PropertyValue | null>;
}

export interface NoteSave extends PropertyChange {
  path: string;
  /** Only from a `TextEditor`, against the version it was read at (ADR 0015). */
  body?: { text: string; version: string };
}

export type SaveOutcome =
  | Outcome<'gone' | 'unreadable' | 'body-reads-as-properties' | 'failed'>
  | { ok: false; refused: 'conflict'; now: SaveConflict };

/** What changed meanwhile, as it is now. */
export type SaveConflict = { properties: Properties } | { body: string; bodyVersion: string };

const HostContext = createContext<ProjectsHost | null>(null);

export const ProjectsHostProvider = HostContext.Provider;

export function useProjectsHost(): ProjectsHost {
  const host = useContext(HostContext);
  if (!host) throw new Error('The project pages are drawn inside a ProjectsHostProvider (ADR 0041)');
  return host;
}
