'use client';

import { useId, useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { dayLabel } from './day-label';
import { filterableProperties, filterTasks, propertyValues, type TaskFilter } from './filters';
import type { PinnedTask } from './pinned-data';
import { arrivalsByDay } from './task-days';
import { TaskLine, Undated } from './TaskLine';

function Filter({ label, any, options, value, onChange }: { label: string; any: string; options: string[]; value: string; onChange: (value: string | null) => void }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-13 text-muted">
        {label}
      </label>
      <select id={id} className="field w-auto py-1 text-14" value={value} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">{any}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Every task of a pinned project under the day it arrived, filtered by status and by one property. */
export function ArrivalsView({ tasks, columns, today }: { tasks: PinnedTask[]; columns: string[]; today: string }) {
  const t = useMessages();
  const [chosen, setFilter] = useState<TaskFilter>({});
  // A refresh can take away a status, a property or a value the filters hold: such a filter no longer applies.
  const properties = filterableProperties(tasks);
  const property = chosen.property && properties.includes(chosen.property) ? chosen.property : null;
  const values = property ? propertyValues(tasks, property) : [];
  const filter: TaskFilter = {
    status: chosen.status && columns.includes(chosen.status) ? chosen.status : null,
    property,
    value: chosen.value && values.includes(chosen.value) ? chosen.value : null,
  };
  const shown = filterTasks(tasks, filter);
  const days = arrivalsByDay(shown);
  return (
    <div className="flex flex-col gap-6">
      <div role="group" aria-label={t.pinned.filtersLabel} className="flex flex-wrap items-end gap-4">
        <Filter label={t.pinned.statusFilter} any={t.pinned.allStatuses} options={columns} value={filter.status ?? ''} onChange={(status) => setFilter({ ...filter, status })} />
        <Filter
          label={t.pinned.propertyFilter}
          any={t.pinned.noProperty}
          options={properties}
          value={filter.property ?? ''}
          onChange={(property) => setFilter({ ...filter, property, value: null })}
        />
        {property && <Filter label={t.pinned.valueFilter} any={t.pinned.allValues} options={values} value={filter.value ?? ''} onChange={(value) => setFilter({ ...filter, value })} />}
        <p className="ml-auto pb-1.5 text-13 text-muted">{t.pinned.shown(shown.length, tasks.length)}</p>
      </div>
      {days.length === 0 ? (
        <p className="card px-5 py-4">{t.pinned.noMatch}</p>
      ) : (
        days.map((day) => (
          <section key={day.day} aria-label={dayLabel(day.day, today, t)}>
            <h2 className="font-grotesk text-18 font-bold first-letter:uppercase">
              {dayLabel(day.day, today, t)}
              <span className="font-typewriter text-13 font-normal text-muted"> · {t.pinned.arrivals(day.tasks.length)}</span>
            </h2>
            <ul className="card dotted-rows mt-2 px-4 *:last:border-b-0">
              {day.tasks.map((task) => (
                <TaskLine key={task.path} task={task} columns={columns}>
                  {!task.dated && <Undated arrival />}
                </TaskLine>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
