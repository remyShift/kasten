'use client';

import type { ReactNode } from 'react';
import type { ArchivistMode } from '@/settings/config-values';
import { useMessages } from '@/shared/i18n/use-messages';
import { issuesAt, valueAt, withValueAt, type ConfigIssue, type RawConfig } from './config-fields';
import { JsonField, LinesField, LongTextField, SelectField, TextField, type FieldKey } from './fields';
import { DateFormatField } from './DateFormatField';
import { FoldSection } from './FoldSection';
import { CabinetSection, PinnedTabsEditor } from './ListSections';
import { MarketplaceSection } from './MarketplaceSection';
import { PluginsSection } from './PluginsSection';
import { SaveBar } from './SaveBar';
import type { PluginListing, SettingsFormData } from './settings-data';
import { ADVANCED_FIELDS, GENERAL_FIELDS, placeOf, type Kind, type Section } from './settings-places';
import { SettingsPanel, SettingsTabs } from './SettingsTabs';
import { TabsSection } from './TabsSection';
import { useOpenPlaces } from './use-open-places';
import { useSettingsForm } from './use-settings-form';

const MODE_FALLBACK: ArchivistMode = 'search';

export interface SettingsFormProps {
  config: RawConfig;
  version: string;
  lockedKeys: string[];
  restartNeeded: boolean;
  configPath: string;
  plugins: PluginListing[];
  pluginsDir: string;
  deducedDateFormat: SettingsFormData['deducedDateFormat'];
}

interface Edited {
  config: RawConfig;
  issues: ConfigIssue[];
  onChange: (key: string, value: unknown) => void;
}

/** The config file, edited on one sheet under three tabs and saved whole (ADR 0018). */
export function SettingsForm(props: SettingsFormProps) {
  const form = useSettingsForm(props);
  const places = useOpenPlaces();
  const pluginIds = props.plugins.map(({ id }) => id);
  const unfinished = { path: ['archivist', 'local', 'options'], message: useMessages().settings.notJson };
  // Checked here and not by the config's schema, unfinished JSON holds the save: it is listed as a refusal is.
  const held = form.edits.jsonValid ? form.issues : [...form.issues, unfinished];
  const elsewhere = held.filter((issue) => {
    const place = placeOf(issue, pluginIds);
    return place === null || !places.shows(place);
  });

  async function save() {
    const refused = await form.save();
    places.reveal(refused.flatMap((issue) => placeOf(issue, pluginIds) ?? []));
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <SettingsTabs current={places.tab} onSelect={places.select} />
      <div className="paper flex flex-col gap-6 px-8 pt-6 pb-4">
        {form.restartNeeded && <RestartNotice />}
        <Panels {...props} form={form} places={places} />
        <SaveBar {...form} elsewhere={elsewhere} />
      </div>
    </form>
  );
}

type PanelsProps = Pick<
  SettingsFormProps,
  'plugins' | 'pluginsDir' | 'lockedKeys' | 'configPath' | 'deducedDateFormat'
> & {
  form: ReturnType<typeof useSettingsForm>;
  places: ReturnType<typeof useOpenPlaces>;
};

function Panels({ form, places, plugins, pluginsDir, lockedKeys, configPath, deducedDateFormat }: PanelsProps) {
  const { config, generation, setJsonValid } = form.edits;
  const edited = { config, issues: form.issues, onChange: form.change };
  const fields = (listed: [FieldKey, Kind][]) => (
    <div key={generation} className="grid grid-cols-2 gap-x-7 gap-y-5 max-lg:grid-cols-1">
      {listed.map(([name, kind]) => (
        <ConfigField
          key={name}
          name={name}
          kind={kind}
          {...edited}
          onJsonValidity={setJsonValid}
          deducedDateFormat={deducedDateFormat}
        />
      ))}
    </div>
  );
  return (
    <>
      <SettingsPanel tab="general" current={places.tab}>
        <General places={places} fields={fields} edited={edited} generation={generation} />
      </SettingsPanel>
      <SettingsPanel tab="plugins" current={places.tab}>
        <div className="flex flex-col gap-8">
          <PluginsSection key={generation} plugins={plugins} pluginsDir={pluginsDir} {...edited} />
          <MarketplaceSection />
        </div>
      </SettingsPanel>
      <SettingsPanel tab="advanced" current={places.tab}>
        <Advanced config={config} lockedKeys={lockedKeys} configPath={configPath}>
          {fields(ADVANCED_FIELDS)}
        </Advanced>
      </SettingsPanel>
    </>
  );
}

interface GeneralProps {
  places: ReturnType<typeof useOpenPlaces>;
  fields: (listed: [FieldKey, Kind][]) => ReactNode;
  edited: Edited;
  /** Bumped when the sheet reloads, so the list editors start again from the file. */
  generation: number;
}

function General({ places, fields, edited, generation }: GeneralProps) {
  const copy = useMessages().settings;
  const foldable = (section: Section) => ({
    title: copy.sections[section],
    summary: copy.summaries[section],
    open: places.unfolded.includes(section),
    onToggle: (open: boolean) => (open ? places.unfold([section]) : places.fold(section)),
  });
  return (
    <div className="-mt-4">
      {GENERAL_FIELDS.map(({ section, fields: listed }) => (
        <FoldSection key={section} {...foldable(section)}>
          {fields(listed)}
          {section === 'projects' && <PinnedTabsEditor key={`pinned@${generation}`} {...edited} />}
        </FoldSection>
      ))}
      <FoldSection {...foldable('cabinet')}>
        <CabinetSection key={generation} {...edited} />
      </FoldSection>
      <FoldSection {...foldable('tabs')}>
        <TabsSection {...edited} />
      </FoldSection>
    </div>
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
  lockedKeys,
  configPath,
  children,
}: {
  config: RawConfig;
  lockedKeys: string[];
  configPath: string;
  children: ReactNode;
}) {
  return (
    <>
      <p className="mb-5 text-14 text-muted">{useMessages().settings.advancedHint}</p>
      {children}
      <LockedKeys config={config} keys={lockedKeys} configPath={configPath} />
    </>
  );
}

interface ConfigFieldProps {
  name: FieldKey;
  kind: Kind;
  config: RawConfig;
  issues: ConfigIssue[];
  onChange: (key: string, value: unknown) => void;
  onJsonValidity: (valid: boolean) => void;
  deducedDateFormat: SettingsFormData['deducedDateFormat'];
}

function ConfigField({ name, kind, config, issues, onChange, onJsonValidity, deducedDateFormat }: ConfigFieldProps) {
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
  if (kind === 'dateFormat')
    return <DateFormatField {...common} onChange={set} deduced={deducedDateFormat} config={config} />;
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
