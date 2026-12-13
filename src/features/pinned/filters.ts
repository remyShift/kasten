import type { PropertyValue } from '@/vault-index/frontmatter';
import type { Task } from '@/vault-index/projects';
import { compareText } from './text-order';

type Filterable = Pick<Task, 'status' | 'properties'>;

export interface TaskFilter {
  status?: string | null;
  property?: string | null;
  value?: string | null;
}

/** Properties the app reads itself; the others are the user's own, to filter on (GLOSSARY: Task). */
const APP_PROPERTIES = new Set(['status', 'history', 'parent']);

export function propertyText(value: PropertyValue): string {
  return items(value).join(', ');
}

export function filterableProperties(tasks: Filterable[]): string[] {
  return sorted(
    new Set(tasks.flatMap((task) => Object.keys(task.properties).filter((key) => !APP_PROPERTIES.has(key)))),
  );
}

export function propertyValues(tasks: Filterable[], property: string): string[] {
  return sorted(new Set(tasks.flatMap((task) => items(task.properties[property]))));
}

export function filterTasks<T extends Filterable>(tasks: T[], filter: TaskFilter): T[] {
  return tasks.filter((task) => hasStatus(task, filter) && hasValue(task, filter));
}

function hasStatus(task: Filterable, { status }: TaskFilter): boolean {
  return !status || task.status === status;
}

function hasValue(task: Filterable, { property, value }: TaskFilter): boolean {
  return !property || !value || items(task.properties[property]).includes(value);
}

function items(value: PropertyValue | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value.flatMap(items) : [String(value)];
}

function sorted(values: Iterable<string>): string[] {
  return [...values].toSorted(compareText);
}
