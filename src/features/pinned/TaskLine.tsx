'use client';

import Link from 'next/link';
import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { PropertyValue } from '@/vault-index/frontmatter';
import { historyDayLabel } from './day-label';
import { filterableProperties, propertyText } from './filters';
import type { PinnedTask } from './pinned-data';
import { colorOf } from './status-colors';
import { StatusSelect } from './StatusSelect';
import { historyEntries, type HistoryEntry } from './task-days';

const WEB_ADDRESS = /^https?:\/\/\S+$/;

interface TaskLineProps {
  task: PinnedTask;
  columns: string[];
  /** Each column's colour (ADR 0015); a status outside them takes the line colour. */
  colors: Record<string, string>;
  /** The page's day, for the year of the history's dates. */
  today: string;
  /** What the list adds after the title: a mark, the time waited. */
  children?: ReactNode;
}

/**
 * One task of a pinned project's lists, an index card behind a tab of its status colour. Folded,
 * its title, its web addresses and its status to change; a click on the row pulls out the card of
 * its own properties and of its history.
 */
export function TaskLine({ task, columns, colors, today, children }: TaskLineProps) {
  const detailsId = useId();
  const [open, setOpen] = useState(false);
  const properties = filterableProperties([task]);
  const history = historyEntries(task);
  const fold = properties.length > 0 || history.length > 0 ? { open, detailsId, toggle: () => setOpen(!open) } : null;
  return (
    <li
      aria-labelledby={`${detailsId}-title`}
      data-open={open || undefined}
      className="group card flex transition-[translate,rotate,box-shadow] duration-300 ease-out data-open:-translate-y-0.5 data-open:-rotate-[0.3deg] data-open:shadow-paper motion-reduce:transition-none"
      style={{ '--status': colorOf(colors, task.status) } as CSSProperties}
    >
      <span aria-hidden="true" className="w-3.5 shrink-0 bg-(--status)" />
      <div className="min-w-0 flex-1">
        <TaskHeader
          task={task}
          columns={columns}
          colors={colors}
          properties={properties}
          fold={fold}
          titleId={`${detailsId}-title`}
        >
          {children}
        </TaskHeader>
        {fold && (
          <TaskCard id={detailsId} open={open} task={task} properties={properties} history={history} today={today} />
        )}
      </div>
    </li>
  );
}

/**
 * The mark of a day read from the note's last change (an arrival without any history, or a status
 * that moved outside the app), with what it means in words.
 */
export function Undated({ label }: { label: string }) {
  return (
    <span title={label} className="ml-1.5 text-13 text-muted">
      <span aria-hidden="true">≈</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

interface Fold {
  open: boolean;
  detailsId: string;
  toggle: () => void;
}

/**
 * The row always shown: the fold button stretched under it, so a click anywhere unfolds, and above
 * it what keeps its own click (the title, the links, what the list adds, the status).
 */
function TaskHeader(props: {
  task: PinnedTask;
  columns: string[];
  colors: Record<string, string>;
  properties: string[];
  fold: Fold | null;
  titleId: string;
  children?: ReactNode;
}) {
  const { task, fold } = props;
  return (
    <div className="relative flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-3.5 py-2.5">
      {fold && <FoldToggle title={task.title} fold={fold} />}
      <div className="min-w-0 flex-1 *:relative">
        {fold && <Chevron />}
        <Link id={props.titleId} href={task.href} className="font-grotesk text-16 font-bold wrap-anywhere">
          {task.title}
        </Link>
        <WebLinks task={task} properties={props.properties} />
        {props.children}
      </div>
      <div className="relative">
        <StatusSelect
          path={task.path}
          title={task.title}
          status={task.status}
          rawStatus={task.rawStatus}
          columns={props.columns}
          colors={props.colors}
        />
      </div>
    </div>
  );
}

function FoldToggle({ title, fold }: { title: string; fold: Fold }) {
  const messages = useMessages();
  return (
    <button
      type="button"
      aria-expanded={fold.open}
      aria-controls={fold.detailsId}
      onClick={fold.toggle}
      className="absolute inset-0 cursor-pointer"
    >
      <span className="sr-only">{messages.pinned.details(title)}</span>
    </button>
  );
}

/** The mark that says the task unfolds, turned down once it has; clicks go through to the fold button. */
function Chevron() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none mr-1.5 inline-block text-13 text-muted transition-transform duration-300 ease-out group-data-open:rotate-90 motion-reduce:transition-none"
    >
      ▸
    </span>
  );
}

/** The task's web addresses, each a short link named after its property. */
function WebLinks({ task, properties }: { task: PinnedTask; properties: string[] }) {
  const links = properties.filter((key) => isWebAddress(task.properties[key]));
  return links.map((key) => (
    <a
      key={key}
      href={String(task.properties[key])}
      title={String(task.properties[key])}
      target="_blank"
      rel="noreferrer"
      className="ml-3 font-typewriter text-13"
    >
      {key} ↗
    </a>
  ));
}

/**
 * The index card pulled out of the row: ruled paper with its margin, the status stamped across it,
 * the properties typed on the lines, the history written by hand. Always rendered so it can slide
 * open; out of reach (`inert`) while folded.
 */
function TaskCard(props: {
  id: string;
  open: boolean;
  task: PinnedTask;
  properties: string[];
  history: HistoryEntry[];
  today: string;
}) {
  const { task, properties, history } = props;
  return (
    <div
      id={props.id}
      inert={!props.open}
      className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-300 ease-out group-data-open:grid-rows-[1fr] motion-reduce:transition-none"
    >
      <div className="overflow-hidden">
        <div className="ruled margin-rule relative mr-3.5 mb-3.5 -translate-y-2 opacity-0 transition-[opacity,translate] duration-300 ease-out [--margin-rule:8rem] group-data-open:translate-y-0 group-data-open:opacity-100 motion-reduce:transition-none">
          <span
            aria-hidden="true"
            data-status={task.status}
            className="status-stamp absolute top-4 right-4 -rotate-6 px-3 py-0.5 text-20 tracking-widest opacity-80 before:content-[attr(data-status)]"
          />
          {properties.length > 0 && <PropertyGrid task={task} properties={properties} />}
          {history.length > 0 && <HistoryLine entries={history} today={props.today} />}
        </div>
      </div>
    </div>
  );
}

/** Every property of the task's own: its name in the margin, its value typed on the line. */
function PropertyGrid({ task, properties }: { task: PinnedTask; properties: string[] }) {
  return (
    <dl className="grid grid-cols-[8rem_1fr] text-14 leading-rule">
      {properties.map((key) => (
        <div key={key} className="contents">
          <dt title={key} className="truncate pr-4 text-right text-12 tracking-wide text-muted uppercase">
            {key}
          </dt>
          <dd className="min-w-0 pl-4 wrap-anywhere">
            <PropertyValueText value={task.properties[key]} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The task's history, written by hand under its properties: `Applied on December 9`. */
function HistoryLine({ entries, today }: { entries: HistoryEntry[]; today: string }) {
  const messages = useMessages();
  return (
    <p className="pl-36 font-hand text-19 leading-rule text-muted">
      {entries
        .map((entry) => messages.pinned.historyEntry(entry.status, historyDayLabel(entry.day, today, messages)))
        .join(' · ')}
    </p>
  );
}

function PropertyValueText({ value }: { value: PropertyValue }) {
  if (!isWebAddress(value)) return propertyText(value);
  return (
    <a href={value} target="_blank" rel="noreferrer">
      {value}
    </a>
  );
}

function isWebAddress(value: PropertyValue | undefined): value is string {
  return typeof value === 'string' && WEB_ADDRESS.test(value);
}
