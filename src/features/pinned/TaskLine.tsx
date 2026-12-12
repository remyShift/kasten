'use client';

import Link from 'next/link';
import { useId, type ReactNode } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { filterableProperties, propertyText } from './filters';
import type { PinnedTask } from './pinned-data';
import { StatusSelect } from './StatusSelect';

const WEB_ADDRESS = /^https?:\/\/\S+$/;

/** One task of a pinned project's lists: its title, its own properties, and its status to change. */
export function TaskLine({ task, columns, children }: { task: PinnedTask; columns: string[]; children?: ReactNode }) {
  const id = useId();
  return (
    <li aria-labelledby={id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-2.5">
      <div className="min-w-0 flex-1">
        <Link id={id} href={task.href} className="font-grotesk text-16 font-bold wrap-anywhere">
          {task.title}
        </Link>
        {children}
        <PropertyList task={task} />
      </div>
      <StatusSelect
        path={task.path}
        title={task.title}
        status={task.status}
        rawStatus={task.rawStatus}
        columns={columns}
      />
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

/** The task's own properties; a value that is a web address is a link. */
function PropertyList({ task }: { task: PinnedTask }) {
  const messages = useMessages();
  const properties = filterableProperties([task]);
  if (properties.length === 0) return null;
  return (
    <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-13 text-muted">
      {properties.map((key) => {
        const value = task.properties[key];
        return (
          <div key={key} className="min-w-0 wrap-anywhere">
            <dt className="inline">{messages.pinned.field(key)}</dt>{' '}
            <dd className="inline text-ink">
              {typeof value === 'string' && WEB_ADDRESS.test(value) ? (
                <a href={value} target="_blank" rel="noreferrer">
                  {value}
                </a>
              ) : (
                propertyText(value)
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
