import { useId, useState } from 'react';
import { useMessages } from './context';
import { dayLabel } from './day-label';
import { filterableProperties, filterTasks, propertyValues, type TaskFilter } from './filters';
import type { TrackedTask } from './model';
import { arrivalsByDay, type ArrivedTask } from './task-days';
import { TaskLine, Undated } from './TaskLine';

interface Filters {
  filter: TaskFilter;
  properties: string[];
  values: string[];
  setFilter: (filter: TaskFilter) => void;
}

interface ArrivalsViewProps {
  tasks: TrackedTask[];
  columns: string[];
  /** Those to filter by. */
  statuses: string[];
  colors: Record<string, string>;
  today: string;
}

export function ArrivalsView({ tasks, columns, statuses, colors, today }: ArrivalsViewProps) {
  const messages = useMessages();
  const filters = useFilters(tasks, columns);
  // The status filtered by stays on offer once its last task moves away, so the filter holds.
  const offered = columns.filter((column) => statuses.includes(column) || column === filters.filter.status);
  const shown = filterTasks(tasks, filters.filter);
  const days = arrivalsByDay(shown);
  return (
    <div className="flex flex-col gap-6">
      <FilterBar filters={filters} statuses={offered} shown={messages.pinned.shown(shown.length, tasks.length)} />
      {days.length === 0 && <p className="card px-5 py-4">{messages.pinned.noMatch}</p>}
      <div className="flex flex-col gap-10">
        {days.map((day) => (
          <ArrivalDay
            key={day.day}
            label={dayLabel(day.day, today, messages)}
            tasks={day.tasks}
            columns={columns}
            colors={colors}
            today={today}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Kept to those the tasks still offer: a refresh can take away a status, a property or a value,
 * and such a filter no longer applies.
 */
function useFilters(tasks: TrackedTask[], columns: string[]): Filters {
  const [chosen, setFilter] = useState<TaskFilter>({});
  const properties = filterableProperties(tasks);
  const property = chosen.property && properties.includes(chosen.property) ? chosen.property : null;
  const values = property ? propertyValues(tasks, property) : [];
  const filter = {
    status: chosen.status && columns.includes(chosen.status) ? chosen.status : null,
    property,
    value: chosen.value && values.includes(chosen.value) ? chosen.value : null,
  };
  return { filter, properties, values, setFilter };
}

function FilterBar({ filters, statuses, shown }: { filters: Filters; statuses: string[]; shown: string }) {
  const messages = useMessages();
  const { filter, properties, values, setFilter } = filters;
  return (
    <div role="group" aria-label={messages.pinned.filtersLabel} className="flex flex-wrap items-end gap-4">
      <Filter
        label={messages.pinned.statusFilter}
        any={messages.pinned.allStatuses}
        options={statuses}
        value={filter.status}
        onChange={(status) => setFilter({ ...filter, status })}
      />
      <Filter
        label={messages.pinned.propertyFilter}
        any={messages.pinned.noProperty}
        options={properties}
        value={filter.property}
        onChange={(property) => setFilter({ ...filter, property, value: null })}
      />
      {filter.property && (
        <Filter
          label={messages.pinned.valueFilter}
          any={messages.pinned.allValues}
          options={values}
          value={filter.value}
          onChange={(value) => setFilter({ ...filter, value })}
        />
      )}
      <p className="ml-auto pb-1.5 text-13 text-muted">{shown}</p>
    </div>
  );
}

function Filter({
  label,
  any,
  options,
  value,
  onChange,
}: {
  label: string;
  any: string;
  options: string[];
  value?: string | null | undefined;
  onChange: (value: string | null) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-13 text-muted">
        {label}
      </label>
      <select
        id={id}
        className="field w-auto py-1 text-14"
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value || null)}
      >
        <option value="">{any}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}

function ArrivalDay({
  label,
  tasks,
  columns,
  colors,
  today,
}: {
  label: string;
  tasks: ArrivedTask<TrackedTask>[];
  columns: string[];
  colors: Record<string, string>;
  today: string;
}) {
  const messages = useMessages();
  return (
    <section aria-label={label}>
      <h2 className="font-grotesk text-22 font-bold first-letter:uppercase">
        {label}
        <span className="font-typewriter text-13 font-normal text-muted">
          {' '}
          · {messages.pinned.arrivals(tasks.length)}
        </span>
      </h2>
      <ul className="mt-3 flex flex-col gap-2">
        {tasks.map((task) => (
          <TaskLine key={task.path} task={task} columns={columns} colors={colors} today={today}>
            {!task.dated && <Undated label={messages.pinned.undatedArrival} />}
          </TaskLine>
        ))}
      </ul>
    </section>
  );
}
