'use client';

import type { ReactNode } from 'react';
import type { ArchivistMode } from '@/settings/config-values';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { issuesAt, valueAt, withValueAt, type ConfigIssue, type RawConfig } from './config-fields';
import { CabinetSection, PinnedTabsEditor } from './ListSections';
import { MarketplaceSection } from './MarketplaceSection';
import { PluginsSection } from './PluginsSection';
import { TabsSection } from './TabsSection';
import type { PluginListing } from './settings-data';
import { JsonField, LinesField, LongTextField, SelectField, TextField, type FieldKey } from './fields';
import { useSettingsForm, type Outcome } from './use-settings-form';

type Kind = 'text' | 'folder' | 'long' | 'lines' | 'json' | 'mode' | 'activity' | 'templateMode';
type Section = 'projects' | 'archivist' | 'vault';

/** In the order the page shows them. Lists of objects come with their own editors. */
const SECTIONS: { section: Section; fields: [FieldKey, Kind][] }[] = [
  {
    section: 'projects',
    fields: [
      ['projects.folder', 'text'],
      ['projects.tasksFolder', 'folder'],
      ['projects.templateMode', 'templateMode'],
      ['projects.template', 'text'],
      ['projects.columns', 'lines'],
      ['projects.timeline.start', 'text'],
      ['projects.timeline.end', 'text'],
    ],
  },
  {
    section: 'archivist',
    fields: [
      ['archivist.defaultMode', 'mode'],
      ['archivist.instructions', 'long'],
      ['archivist.claude.model', 'text'],
      ['archivist.local.model', 'text'],
      ['archivist.local.options', 'json'],
    ],
  },
  {
    section: 'vault',
    fields: [
      ['owner', 'text'],
      ['locale', 'text'],
      ['captureFolder', 'text'],
      ['captureTemplate', 'text'],
      ['daily.folder', 'text'],
      ['daily.pathFormat', 'text'],
      ['exclude', 'lines'],
      ['activity', 'activity'],
    ],
  },
];

/**
 * The fields always in view: a refusal anywhere else, the folded Advanced section included, is also
 * listed by its key at the save button.
 */
const VISIBLE_FIELDS: string[] = [
  ...SECTIONS.flatMap(({ fields }) => fields.map(([name]) => name)),
  'projects.pinned',
  'drawers',
  'shelves',
  'tabs',
];

const MODE_FALLBACK: ArchivistMode = 'search';
const GRID = 'grid grid-cols-2 gap-x-7 gap-y-5 max-lg:grid-cols-1';

export interface SettingsFormProps {
  config: RawConfig;
  version: string;
  lockedKeys: string[];
  restartNeeded: boolean;
  configPath: string;
  plugins: PluginListing[];
  pluginsDir: string;
}

/** The config file, edited on one sheet and saved whole (ADR 0018). */
export function SettingsForm(props: SettingsFormProps) {
  const form = useSettingsForm(props);
  const edited = { config: form.edits.config, issues: form.issues, onChange: form.change };
  const field = (name: FieldKey, kind: Kind) => (
    <ConfigField
      key={`${name}@${form.edits.generation}`}
      name={name}
      kind={kind}
      {...edited}
      onJsonValidity={form.edits.setJsonValid}
    />
  );

  return (
    <form
      className="paper flex flex-col gap-8 px-8 pt-6 pb-4"
      onSubmit={(event) => {
        event.preventDefault();
        void form.save();
      }}
    >
      {form.restartNeeded && <RestartNotice />}
      <Sections renderField={field} edited={edited} generation={form.edits.generation} plugins={props} />
      <Advanced
        config={form.edits.config}
        renderField={field}
        lockedKeys={props.lockedKeys}
        configPath={props.configPath}
      />
      <SaveBar {...form} placed={props.plugins.map(({ id }) => `plugins.${id}`)} />
    </form>
  );
}

interface SectionsProps {
  renderField: (name: FieldKey, kind: Kind) => ReactNode;
  edited: { config: RawConfig; issues: ConfigIssue[]; onChange: (key: string, value: unknown) => void };
  /** Bumped when the sheet reloads, so the list editors start again from the file. */
  generation: number;
  plugins: Pick<SettingsFormProps, 'plugins' | 'pluginsDir'>;
}

function Sections({ renderField, edited, generation, plugins }: SectionsProps) {
  const copy = useMessages().settings;
  return (
    <>
      {SECTIONS.map(({ section, fields }) => (
        <fieldset key={section} className="flex flex-col gap-4">
          <legend className="mb-4 font-grotesk text-24 font-bold">{copy.sections[section]}</legend>
          <div className={GRID}>{fields.map(([name, kind]) => renderField(name, kind))}</div>
          {section === 'projects' && <PinnedTabsEditor key={generation} {...edited} />}
        </fieldset>
      ))}
      <CabinetSection key={generation} {...edited} />
      <PluginsSection
        key={`plugins@${generation}`}
        plugins={plugins.plugins}
        pluginsDir={plugins.pluginsDir}
        {...edited}
      />
      <MarketplaceSection />
      <TabsSection {...edited} />
    </>
  );
}

/** The vault named in the config is not the one open: only a restart opens it. */
function RestartNotice() {
  return (
    <p className="card border border-t-6 border-line border-t-accent px-5 py-3.5">
      {useMessages().settings.restartNeeded}
    </p>
  );
}

function Advanced({
  config,
  renderField,
  lockedKeys,
  configPath,
}: {
  config: RawConfig;
  renderField: (name: FieldKey, kind: Kind) => ReactNode;
  lockedKeys: string[];
  configPath: string;
}) {
  const copy = useMessages().settings;
  return (
    // The section slides open and shut by animating its content's height, which only a size of
    // `auto` allowed to interpolate makes possible, and only in a block: as a flex item the content
    // would jump. Without motion it just opens.
    <details className="[interpolate-size:allow-keywords] details-content:h-0 details-content:overflow-clip details-content:transition-[height,content-visibility] details-content:transition-discrete details-content:duration-300 details-content:ease-out details-content:[overflow-clip-margin:4px] open:details-content:h-auto motion-reduce:details-content:transition-none">
      <summary className="cursor-pointer font-grotesk text-24 font-bold">{copy.sections.advanced}</summary>
      <p className="mt-6 mb-5 text-14 text-muted">{copy.advancedHint}</p>
      <div className={GRID}>{renderField('vaultDir', 'text')}</div>
      <LockedKeys config={config} keys={lockedKeys} configPath={configPath} />
    </details>
  );
}

function ConfigField({
  name,
  kind,
  config,
  issues,
  onChange,
  onJsonValidity,
}: {
  name: FieldKey;
  kind: Kind;
  config: RawConfig;
  issues: ConfigIssue[];
  onChange: (key: string, value: unknown) => void;
  onJsonValidity: (valid: boolean) => void;
}) {
  const copy = useMessages().settings;
  const common = { name, value: valueAt(config, name), issues: issuesAt(issues, name) };
  const set = (value: unknown) => onChange(name, value);
  // An empty folder is the root, which the field writes as "/": shown that way, it no longer reads as unset.
  if (kind === 'folder')
    return <TextField {...common} value={common.value === '' ? '/' : common.value} onChange={set} />;
  if (kind === 'long') return <LongTextField {...common} onChange={set} />;
  if (kind === 'lines') return <LinesField {...common} onChange={set} />;
  if (kind === 'json') return <JsonField {...common} onChange={set} onValidity={onJsonValidity} />;
  if (kind === 'activity') return <SelectField {...common} onChange={set} options={copy.activities} fallback="auto" />;
  if (kind === 'templateMode')
    return <SelectField {...common} onChange={set} options={copy.templateModes} fallback="merged" />;
  if (kind === 'mode')
    return (
      <SelectField
        {...common}
        onChange={(mode) => onChange('archivist', withMode(config, mode ?? MODE_FALLBACK))}
        options={copy.modes}
        fallback={MODE_FALLBACK}
      />
    );
  return <TextField {...common} onChange={set} />;
}

/** The archivist's config with this default mode, and the block a model mode needs to load. */
function withMode(config: RawConfig, mode: ArchivistMode): RawConfig {
  const archivist = withValueAt((valueAt(config, 'archivist') ?? {}) as RawConfig, 'defaultMode', mode);
  if (mode === 'search' || archivist[mode] !== undefined) return archivist;
  return { ...archivist, [mode]: {} };
}

function LockedKeys({ config, keys, configPath }: { config: RawConfig; keys: string[]; configPath: string }) {
  const copy = useMessages().settings;
  return (
    <section className="mt-6 flex flex-col gap-2">
      <h3 className="font-grotesk text-15 font-bold">{copy.lockedTitle}</h3>
      <p className="text-13 text-muted">{copy.lockedHint(configPath)}</p>
      <dl className="dotted-rows">
        {keys.map((key) => {
          const value = valueAt(config, key);
          return (
            <div key={key} className="flex gap-4 py-1.5 text-13">
              <dt className="w-56 flex-none font-code">{key}</dt>
              <dd className="font-code text-muted">{value === undefined ? copy.notSet : JSON.stringify(value)}</dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

interface SaveBarProps {
  outcome: Outcome;
  canSave: boolean;
  reload: () => void;
  issues: ConfigIssue[];
  restartNeeded: boolean;
  /** Keys shown in place besides the static fields: the listed plugins' cards. */
  placed: string[];
}

function SaveBar({ outcome, canSave, reload, issues, restartNeeded, placed }: SaveBarProps) {
  const messages = useMessages();
  return (
    <div className="card raised sticky bottom-4 flex flex-wrap items-center gap-3 px-4 py-3">
      <button type="submit" className="btn btn-primary" disabled={!canSave}>
        {outcome.state === 'saving' ? messages.editor.saving : messages.editor.save}
      </button>
      <SaveOutcome outcome={outcome} restartNeeded={restartNeeded} reload={reload} />
      <Unplaced issues={issues} placed={placed} />
    </div>
  );
}

function SaveOutcome({ outcome, restartNeeded, reload }: Omit<SaveBarProps, 'canSave' | 'issues' | 'placed'>) {
  const messages = useMessages();
  if (outcome.state === 'saved')
    return <p className="text-14">{restartNeeded ? messages.settings.savedForRestart : messages.settings.saved}</p>;
  if (outcome.state === 'failed')
    return (
      <p role="alert" className="text-14">
        {outcome.message}
      </p>
    );
  if (outcome.state !== 'conflict') return null;
  return (
    <>
      <p role="alert" className="text-14">
        {messages.settings.conflict}
      </p>
      <button type="button" className="btn btn-sm" onClick={reload}>
        {messages.editor.reload}
      </button>
    </>
  );
}

/** The refusals out of view (folded away, or at a key with no field), each with its key. */
function Unplaced({ issues, placed }: { issues: ConfigIssue[]; placed: string[] }) {
  const visible = [...VISIBLE_FIELDS, ...placed];
  const unplaced = issues.filter((issue) => !visible.some((name) => issuesAt([issue], name).length > 0));
  if (unplaced.length === 0) return null;
  return (
    <ul className="w-full text-13 leading-snug">
      {unplaced.map((issue) => (
        <li key={`${issue.path.join('.')} ${issue.message}`} className="flex gap-2">
          <code className="font-code">{issue.path.join('.')}</code>
          <span className="text-stamp">{issue.message}</span>
        </li>
      ))}
    </ul>
  );
}
