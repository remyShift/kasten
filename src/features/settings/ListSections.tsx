'use client';

import type { CSSProperties } from 'react';
import { statusColorToken } from '@/features/pinned/status-colors';
import { STATUS_COLORS, type StatusColor } from '@/settings/config-values';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { issuesAt, valueAt, type ConfigIssue, type RawConfig } from './config-fields';
import { ItemSelectField, ItemTextField } from './fields';
import { ListEditor } from './ListEditor';
import { RecordEditor } from './RecordEditor';

interface SectionProps {
  config: RawConfig;
  issues: ConfigIssue[];
  onChange: (key: string, value: unknown) => void;
}

/** What a field of an item writes: its key in the item, and the value (undefined takes it out). */
type SetField = (field: string, value: unknown) => void;

/** A drawer key is one letter. */
const KEY_LENGTH = 1;

/** The projects with a tab of their own (ADR 0012), each with its view, follow-ups and colours. */
export function PinnedTabsEditor({ config, issues, onChange }: SectionProps) {
  return (
    <ListEditor
      name="projects.pinned"
      items={itemsOf(valueAt(config, 'projects.pinned'))}
      onChange={(items) => onChange('projects.pinned', items.length > 0 ? items : undefined)}
      issues={issues}
    >
      {(item, key, set) => (
        <PinnedTabFields item={item} issuesOf={(field) => issuesAt(issues, `${key}.${field}`)} set={set} />
      )}
    </ListEditor>
  );
}

/** The drawers, automatic or chosen, and the shelves. */
export function CabinetSection({ config, issues, onChange }: SectionProps) {
  const copy = useMessages().settings;
  return (
    <fieldset className="flex flex-col gap-6">
      <legend className="mb-4 font-grotesk text-24 font-bold">{copy.sections.cabinet}</legend>
      <DrawersEditor config={config} issues={issues} onChange={onChange} />
      <ListEditor
        name="shelves"
        items={itemsOf(valueAt(config, 'shelves'))}
        onChange={(items) => onChange('shelves', items.length > 0 ? items : undefined)}
        issues={issues}
      >
        {(item, key, set) => (
          <ShelfFields item={item} issuesOf={(field) => issuesAt(issues, `${key}.${field}`)} set={set} />
        )}
      </ListEditor>
    </fieldset>
  );
}

interface ItemFieldsProps {
  item: RawConfig;
  issuesOf: (field: string) => string[];
  set: SetField;
}

function PinnedTabFields({ item, issuesOf, set }: ItemFieldsProps) {
  const messages = useMessages();
  const copy = messages.settings;
  return (
    <>
      <NameAndFolder item={item} issuesOf={issuesOf} set={set} />
      <ItemSelectField
        label={copy.item.view}
        value={item.view}
        onChange={(view) => set('view', view)}
        issues={issuesOf('view')}
        options={messages.pinned.views}
        fallback="arrivals"
      />
      <FollowUpEditor
        record={item.followUp}
        onChange={(record) => set('followUp', record)}
        issues={issuesOf('followUp')}
      />
      <RecordEditor
        label={copy.item.colors}
        record={item.colors}
        onChange={(record) => set('colors', record)}
        issues={issuesOf('colors')}
        blankValue={STATUS_COLORS[0]}
        parse={(color) => color}
        renderValue={(status, value, setValue) => <ColorSelect status={status} value={value} onChange={setValue} />}
      />
    </>
  );
}

/** The days a task may stay in each status before it is due for a follow-up. */
function FollowUpEditor({
  record,
  onChange,
  issues,
}: {
  record: unknown;
  onChange: (record: Record<string, unknown> | undefined) => void;
  issues: string[];
}) {
  const copy = useMessages().settings.item;
  return (
    <RecordEditor
      label={copy.followUp}
      record={record}
      onChange={onChange}
      issues={issues}
      blankValue=""
      parse={days}
      renderValue={(status, value, setValue) => (
        <input
          type="number"
          min={1}
          aria-label={copy.days(status)}
          className="field w-24 text-14"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      )}
    />
  );
}

/** A status colour among the named ones, drawn in that colour (ADR 0016). */
function ColorSelect({
  status,
  value,
  onChange,
}: {
  status: string;
  value: string;
  onChange: (color: string) => void;
}) {
  const copy = useMessages().settings;
  const color = (STATUS_COLORS as readonly string[]).includes(value) ? (value as StatusColor) : STATUS_COLORS[0];
  return (
    <select
      aria-label={copy.item.color(status)}
      className="field status-stamp w-auto text-14"
      style={{ '--status': statusColorToken(color) } as CSSProperties}
      value={color}
      onChange={(event) => onChange(event.target.value)}
    >
      {STATUS_COLORS.map((option) => (
        <option key={option} value={option}>
          {copy.colors[option]}
        </option>
      ))}
    </select>
  );
}

/** Automatic drawers, one per folder at the root of the vault, or drawers of one's own. */
function DrawersEditor({ config, issues, onChange }: SectionProps) {
  const copy = useMessages().settings;
  const drawers = valueAt(config, 'drawers');
  const automatic = drawers === undefined || drawers === 'auto';
  return (
    <div className="flex flex-col gap-3">
      <label className="flex items-center gap-2 font-grotesk text-15 font-bold">
        <input
          type="checkbox"
          checked={automatic}
          onChange={(event) => onChange('drawers', event.target.checked ? 'auto' : [])}
        />
        {copy.autoDrawers.label}
      </label>
      <p className="text-13 leading-snug text-muted">{copy.autoDrawers.hint}</p>
      {!automatic && (
        <ListEditor
          name="drawers"
          items={itemsOf(drawers)}
          onChange={(items) => onChange('drawers', items)}
          issues={issues}
        >
          {(item, key, set) => (
            <DrawerFields item={item} issuesOf={(field) => issuesAt(issues, `${key}.${field}`)} set={set} />
          )}
        </ListEditor>
      )}
    </div>
  );
}

function DrawerFields({ item, issuesOf, set }: ItemFieldsProps) {
  const copy = useMessages().settings.item;
  return (
    <>
      <NameAndFolder item={item} issuesOf={issuesOf} set={set} />
      <ItemTextField
        label={copy.key}
        hint={copy.keyHint}
        value={item.key}
        onChange={(key) => set('key', key)}
        issues={issuesOf('key')}
        maxLength={KEY_LENGTH}
      />
    </>
  );
}

function ShelfFields({ item, issuesOf, set }: ItemFieldsProps) {
  const copy = useMessages().settings.item;
  return (
    <>
      <NameAndFolder item={item} issuesOf={issuesOf} set={set} />
      <ItemTextField
        label={copy.dateFormat}
        hint={copy.dateFormatHint}
        value={item.dateFormat}
        onChange={(format) => set('dateFormat', format)}
        issues={issuesOf('dateFormat')}
      />
    </>
  );
}

/** The name shown and the folder, which every item has. */
function NameAndFolder({ item, issuesOf, set }: ItemFieldsProps) {
  const copy = useMessages().settings.item;
  return (
    <>
      <ItemTextField
        label={copy.label}
        value={item.label}
        onChange={(label) => set('label', label)}
        issues={issuesOf('label')}
      />
      <ItemTextField
        label={copy.folder}
        hint={copy.folderHint}
        value={item.folder}
        onChange={(folder) => set('folder', folder)}
        issues={issuesOf('folder')}
      />
    </>
  );
}

/** The objects of a list in the config; anything else reads as no item. */
function itemsOf(value: unknown): RawConfig[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is RawConfig => typeof item === 'object' && item !== null && !Array.isArray(item));
}

/** A whole number of days, or the text as typed, for the config to refuse. */
const days = (text: string): unknown => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : text);
