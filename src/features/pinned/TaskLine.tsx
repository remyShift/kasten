'use client';

import Link from 'next/link';
import { useId, useState, type ReactNode } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { positionColor } from '@/shared/ui/drawer-colors';
import type { PropertyValue } from '@/vault-index/frontmatter';
import { filterableProperties, propertyText } from './filters';
import type { PinnedTask } from './pinned-data';
import { StatusSelect } from './StatusSelect';

const WEB_ADDRESS = /^https?:\/\/\S+$/;

/**
 * One task of a pinned project's lists, edged in its status colour: folded, its title, its web
 * addresses and its status to change; unfolded, every property of its own as well.
 */
export function TaskLine({ task, columns, children }: { task: PinnedTask; columns: string[]; children?: ReactNode }) {
  const id = useId();
  const detailsId = useId();
  const [open, setOpen] = useState(false);
  const properties = filterableProperties([task]);
  return (
    <li
      aria-labelledby={id}
      className="border-l-4 py-2.5 pl-3"
      style={{ borderLeftColor: positionColor(columns, task.status) }}
    >
      <div className="relative flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        {properties.length > 0 && (
          <FoldToggle title={task.title} open={open} controls={detailsId} onToggle={() => setOpen(!open)} />
        )}
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1">
          {properties.length > 0 && <Chevron open={open} />}
          <Link id={id} href={task.href} className="relative font-grotesk text-16 font-bold wrap-anywhere">
            {task.title}
          </Link>
          {children && <span className="relative">{children}</span>}
          <WebLinks task={task} properties={properties} />
        </div>
        <div className="relative">
          <StatusSelect
            path={task.path}
            title={task.title}
            status={task.status}
            rawStatus={task.rawStatus}
            columns={columns}
          />
        </div>
      </div>
      {open && <PropertyGrid id={detailsId} task={task} properties={properties} />}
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

/**
 * The button that folds the task, stretched over the whole row so a click anywhere on it unfolds;
 * the title, the links and the status sit above it and keep their own clicks.
 */
function FoldToggle(props: { title: string; open: boolean; controls: string; onToggle: () => void }) {
  const messages = useMessages();
  return (
    <button
      type="button"
      aria-expanded={props.open}
      aria-controls={props.controls}
      onClick={props.onToggle}
      className="absolute inset-0 cursor-pointer"
    >
      <span className="sr-only">{messages.pinned.details(props.title)}</span>
    </button>
  );
}

/** The mark that says the task unfolds, turned down once it has. */
function Chevron({ open }: { open: boolean }) {
  const turn = open ? 'rotate-90' : '';
  return (
    <span aria-hidden="true" className={`-mr-1.5 inline-block text-13 text-muted transition-transform ${turn}`}>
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
      className="relative font-typewriter text-13"
    >
      {key} ↗
    </a>
  ));
}

/** Every property of the task's own, a name beside its value; a value that is a web address is a link. */
function PropertyGrid({ id, task, properties }: { id: string; task: PinnedTask; properties: string[] }) {
  return (
    <dl id={id} className="mt-2 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-13">
      {properties.map((key) => (
        <div key={key} className="contents">
          <dt className="text-muted">{key}</dt>
          <dd className="min-w-0 wrap-anywhere">
            <PropertyValueText value={task.properties[key]} />
          </dd>
        </div>
      ))}
    </dl>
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
