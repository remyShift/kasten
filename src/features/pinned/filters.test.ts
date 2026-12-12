import { describe, expect, it } from 'vitest';
import type { Properties } from '@/vault-index/frontmatter';
import { filterableProperties, filterTasks, propertyText, propertyValues } from './filters';

const task = (title: string, properties: Properties) => ({ title, status: String(properties.status), properties });
const tasks = [
  task('Acme', {
    status: 'Applied',
    location: 'Remote',
    category: ['Remote', 'Freelance'],
    history: ['2026-12-08 Found'],
  }),
  task('Globex', { status: 'Found', location: 'Lyon', category: 'Lyon', parent: '[[Acme]]' }),
  task('Initech', { status: 'Found', location: 'Paris', remote: false, size: 3 }),
];

describe('filters of a pinned project', () => {
  it('offers every property the tasks have but their status, history and parent', () => {
    expect(filterableProperties(tasks)).toEqual(['category', 'location', 'remote', 'size']);
  });

  it('offers the values a property takes, list items one by one', () => {
    expect(propertyValues(tasks, 'category')).toEqual(['Freelance', 'Lyon', 'Remote']);
    expect(propertyValues(tasks, 'remote')).toEqual(['false']);
    expect(propertyValues(tasks, 'missing')).toEqual([]);
  });

  it('writes a value as the board shows it', () => {
    expect(propertyText(['a', 2, true])).toBe('a, 2, true');
    expect(propertyText('Lyon')).toBe('Lyon');
  });

  it('keeps the tasks with the status and the property value asked for, all of them when nothing is', () => {
    const titles = (filter: Parameters<typeof filterTasks>[1]) => filterTasks(tasks, filter).map((task) => task.title);
    expect(titles({})).toEqual(['Acme', 'Globex', 'Initech']);
    expect(titles({ status: 'Found' })).toEqual(['Globex', 'Initech']);
    expect(titles({ property: 'category', value: 'Remote' })).toEqual(['Acme']);
    expect(titles({ status: 'Found', property: 'location', value: 'Lyon' })).toEqual(['Globex']);
    expect(titles({ property: 'size', value: '3' })).toEqual(['Initech']);
    expect(titles({ property: 'location' })).toEqual(['Acme', 'Globex', 'Initech']);
  });
});
