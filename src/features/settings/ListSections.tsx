'use client';

import { useMessages } from '@/shared/i18n/I18nProvider';
import { issuesAt, valueAt, type ConfigIssue, type RawConfig } from './config-fields';
import { Issues, ItemTextField } from './fields';
import { ListEditor } from './ListEditor';

interface SectionProps {
  config: RawConfig;
  issues: ConfigIssue[];
  onChange: (key: string, value: unknown) => void;
}

/** What a field of an item writes: its key in the item, and the value (undefined takes it out). */
type SetField = (field: string, value: unknown) => void;

/** The keys of a pinned tab its project note holds now (ADR 0021): the config refuses them. */
const MOVED_TO_PROJECT_NOTE = ['view', 'followUp', 'colors'];

/** A drawer key is one letter. */
const KEY_LENGTH = 1;

/** The folders with a tab of their own (ADR 0012), by name and folder: their views are set in their project note (ADR 0021). */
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

/** A tab's name and folder, and the refusal of a key its project note took over that the file still holds. */
function PinnedTabFields({ item, issuesOf, set }: ItemFieldsProps) {
  const moved = MOVED_TO_PROJECT_NOTE.flatMap(issuesOf);
  return (
    <>
      <NameAndFolder item={item} issuesOf={issuesOf} set={set} />
      {moved.length > 0 && (
        <div className="col-span-full">
          <Issues issues={moved} />
        </div>
      )}
    </>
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
