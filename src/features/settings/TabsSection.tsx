'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { arrangedTabs, pinnedTabId, pluginTabId, SECTION_TABS, type TabsLayout } from '@/settings/header-tabs';
import type { Messages } from '@/shared/i18n/fr';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { ownValue } from '@/shared/own-value';
import { issuesAt, valueAt, type ConfigIssue, type RawConfig } from './config-fields';
import { Issues } from './fields';
import { itemsOf } from './ListSections';

type Kind = keyof Messages['settings']['tabs']['kinds'];

interface TabRow {
  id: string;
  label: string;
  kind: Kind;
  hidden: boolean;
}

interface TabsSectionProps {
  config: RawConfig;
  issues: ConfigIssue[];
  onChange: (key: string, value: unknown) => void;
}

/**
 * Every header tab as the sheet now stands, a folder pinned or a plugin activated above included,
 * in the header's order, each one moved or hidden here (ADR 0032). A change writes the order of the
 * tabs listed, so the ids of tabs gone leave the file with it.
 */
export function TabsSection({ config, issues, onChange }: TabsSectionProps) {
  const messages = useMessages();
  const copy = messages.settings;
  const hint = useId();
  const rows = arrangedTabs(tabsOf(config, messages.sections), layoutOf(config));
  const commit = (next: TabRow[]) =>
    onChange('tabs', {
      ...rawTabs(config),
      order: next.map(({ id }) => id),
      hidden: next.filter(({ hidden }) => hidden).map(({ id }) => id),
    });
  const reorder = useReorder(rows, commit);
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-4 font-grotesk text-24 font-bold">{copy.sections.tabs}</legend>
      <p className="text-13 leading-snug text-muted">{copy.tabs.hint}</p>
      <Issues issues={issuesAt(issues, 'tabs')} />
      <p id={hint} className="sr-only">
        {copy.tabs.moveHint}
      </p>
      <ol aria-label={copy.tabs.label} className="dotted-rows flex flex-col *:last:border-b-0">
        {rows.map((row, index) => (
          <TabLine key={row.id} row={row} index={index} reorder={reorder} hint={hint}>
            <ShownBox
              row={row}
              onChange={(shown) =>
                commit(rows.map((other) => (other.id === row.id ? { ...other, hidden: !shown } : other)))
              }
            />
          </TabLine>
        ))}
      </ol>
      <p role="status" className="sr-only">
        {reorder.announcement}
      </p>
    </fieldset>
  );
}

/** One row per id: a folder pinned twice gives one tab id, both labels on its row. */
function tabsOf(config: RawConfig, sections: Messages['sections']): Omit<TabRow, 'hidden'>[] {
  const tabs = [
    ...SECTION_TABS.map((id) => ({ id, label: sections[id], kind: 'section' as const })),
    ...pinnedOf(config),
    ...pluginsOf(config),
  ];
  const byId = new Map<string, Omit<TabRow, 'hidden'>>();
  for (const tab of tabs) {
    const seen = byId.get(tab.id);
    byId.set(tab.id, seen ? { ...seen, label: `${seen.label} · ${tab.label}` } : tab);
  }
  return [...byId.values()];
}

/** A pinned item still without a folder has no tab yet. */
function pinnedOf(config: RawConfig) {
  return itemsOf(valueAt(config, 'projects.pinned')).flatMap(({ label, folder }) =>
    typeof folder === 'string' && folder.trim()
      ? [{ id: pinnedTabId(folder), label: textOr(label, folder), kind: 'pinned' as const }]
      : [],
  );
}

function pluginsOf(config: RawConfig) {
  const plugins = valueAt(config, 'plugins');
  if (!isObject(plugins)) return [];
  return Object.entries(plugins).map(([id, plugin]) => ({
    id: pluginTabId(id),
    label: textOr(isObject(plugin) ? plugin.tabLabel : undefined, id),
    kind: 'plugin' as const,
  }));
}

/** As the file holds it; a value the schema refuses counts as none here, the save shows the refusal. */
function layoutOf(config: RawConfig): TabsLayout {
  const tabs = rawTabs(config);
  return { order: strings(tabs.order), hidden: strings(tabs.hidden) };
}

function rawTabs(config: RawConfig): RawConfig {
  const tabs = valueAt(config, 'tabs');
  return isObject(tabs) ? tabs : {};
}

const strings = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
const textOr = (value: unknown, fallback: string) => (typeof value === 'string' && value.trim()) || fallback;
const isObject = (value: unknown): value is RawConfig =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function moved<T>(items: T[], from: number, to: number): T[] {
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

type Reorder = ReturnType<typeof useReorder>;

/**
 * As the board's columns dialog moves its rows (`ColumnList`): the row whose handle is held may be
 * dragged, the row a drag hovers is marked, and a move by the arrows keeps the focus on the handle
 * it was made from and is spoken.
 */
function useReorder(rows: TabRow[], onChange: (rows: TabRow[]) => void) {
  const copy = useMessages().settings.tabs;
  const [armed, setArmed] = useState<string | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [focused, setFocused] = useState<string | null>(null);
  const handles = useRef(new Map<string, HTMLButtonElement>());
  // Moving a row moves its handle in the page, which loses the focus: it is given back.
  const order = rows.map(({ id }) => id).join('\n');
  useEffect(() => {
    if (focused !== null) handles.current.get(focused)?.focus();
  }, [order, focused]);

  function move(from: number, to: number) {
    const row = rows[from];
    if (!row || from === to || to < 0 || to >= rows.length) return;
    onChange(moved(rows, from, to));
    setAnnouncement(copy.moved(row.label, to + 1));
  }
  function end() {
    setArmed(null);
    setDragged(null);
    setOver(null);
  }
  return { armed, setArmed, dragged, setDragged, over, setOver, announcement, handles, setFocused, move, end };
}

function TabLine({
  row,
  index,
  reorder,
  hint,
  children,
}: {
  row: TabRow;
  index: number;
  reorder: Reorder;
  hint: string;
  children: React.ReactNode;
}) {
  const kinds = useMessages().settings.tabs.kinds;
  return (
    <li
      draggable={reorder.armed === row.id}
      data-over={reorder.over === index || undefined}
      className="drop-target flex items-center gap-2.5 py-1.5"
      {...dragHandlers(row, index, reorder)}
    >
      <Handle row={row} index={index} reorder={reorder} hint={hint} />
      <span className="w-5 flex-none text-right text-12 text-muted">{index + 1}</span>
      <span className={row.hidden ? 'min-w-0 truncate text-15 text-muted line-through' : 'min-w-0 truncate text-15'}>
        {row.label}
      </span>
      <span className="flex-none text-12 text-muted">{kinds[row.kind]}</span>
      {children}
    </li>
  );
}

function dragHandlers(row: TabRow, index: number, reorder: Reorder) {
  return {
    onDragStart: (event: React.DragEvent) => {
      if (reorder.armed !== row.id) return;
      event.dataTransfer?.setData('text/plain', row.label);
      reorder.setDragged(index);
    },
    onDragOver: (event: React.DragEvent) => {
      if (reorder.dragged === null) return;
      event.preventDefault();
      reorder.setOver(index);
    },
    onDragLeave: () => reorder.setOver(null),
    onDrop: (event: React.DragEvent) => {
      if (reorder.dragged === null) return;
      event.preventDefault();
      reorder.move(reorder.dragged, index);
      reorder.end();
    },
    onDragEnd: reorder.end,
  };
}

function Handle({ row, index, reorder, hint }: { row: TabRow; index: number; reorder: Reorder; hint: string }) {
  const copy = useMessages().settings.tabs;
  const step: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 };
  return (
    <button
      type="button"
      ref={(button) => {
        if (button) reorder.handles.current.set(row.id, button);
        else reorder.handles.current.delete(row.id);
      }}
      className="btn btn-sm flex-none cursor-grab px-1.5 active:cursor-grabbing"
      aria-label={copy.move(row.label)}
      aria-describedby={hint}
      onPointerDown={() => reorder.setArmed(row.id)}
      onPointerUp={() => reorder.setArmed(null)}
      onFocus={() => reorder.setFocused(row.id)}
      onBlur={() => reorder.setFocused(null)}
      onKeyDown={(event) => {
        const delta = ownValue(step, event.key);
        if (delta === undefined) return;
        event.preventDefault();
        reorder.move(index, index + delta);
      }}
    >
      <span aria-hidden="true">⠿</span>
    </button>
  );
}

function ShownBox({ row, onChange }: { row: TabRow; onChange: (shown: boolean) => void }) {
  const copy = useMessages().settings.tabs;
  return (
    <label className="ml-auto flex flex-none items-center gap-1.5 text-13">
      <input
        type="checkbox"
        aria-label={copy.show(row.label)}
        checked={!row.hidden}
        onChange={(event) => onChange(event.target.checked)}
      />
      {copy.shown}
    </label>
  );
}
