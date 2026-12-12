import type { PropertyValue } from '@/vault-index/frontmatter';
import type { Task } from '@/vault-index/projects';

/** Filters of a pinned project's list: a status, and one property chosen among the tasks' own. */

type Filterable = Pick<Task, 'status' | 'properties'>;

export interface TaskFilter {
  status?: string | null;
  property?: string | null;
  value?: string | null;
}

/** Properties the app reads itself, which are not the user's to filter on. */
const OWN = new Set(['status', 'history', 'parent']);

/** A property value as the list shows it: a list's items joined. */
export function propertyText(value: PropertyValue): string {
  return items(value).join(', ');
}

/** The properties the tasks have, but those the app reads itself. */
export function filterableProperties(tasks: Filterable[]): string[] {
  return sorted(new Set(tasks.flatMap((task) => Object.keys(task.properties).filter((key) => !OWN.has(key)))));
}

/** The values a property takes among the tasks, a list's items one by one. */
export function propertyValues(tasks: Filterable[], property: string): string[] {
  return sorted(new Set(tasks.flatMap((task) => items(task.properties[property]))));
}

/** The tasks with the status and the property value asked for; a filter left empty keeps them all. */
export function filterTasks<T extends Filterable>(tasks: T[], filter: TaskFilter): T[] {
  return tasks.filter((task) => hasStatus(task, filter) && hasValue(task, filter));
}

function hasStatus(task: Filterable, { status }: TaskFilter): boolean {
  return !status || task.status === status;
}

function hasValue(task: Filterable, { property, value }: TaskFilter): boolean {
  return !property || !value || items(task.properties[property]).includes(value);
}

/** A value as text, a list's items one by one. */
function items(value: PropertyValue | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value.flatMap(items) : [String(value)];
}

function sorted(values: Iterable<string>): string[] {
  return [...values].toSorted((left, right) => left.localeCompare(right, undefined, { sensitivity: 'base' }));
}
