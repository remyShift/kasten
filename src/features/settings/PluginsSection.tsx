'use client';

import { useLanguage } from '@/shared/i18n/I18nProvider';
import { useMessages } from '@/shared/i18n/use-messages';
import { issuesAt, valueAt, type ConfigIssue, type RawConfig } from './config-fields';
import { Issues, Labelled } from './fields';
import type { PluginListing } from './settings-data';

interface PluginsSectionProps {
  plugins: PluginListing[];
  pluginsDir: string;
  config: RawConfig;
  issues: ConfigIssue[];
  onChange: (key: string, value: unknown) => void;
}

/**
 * The plugins installed by hand (ADR 0031). Activating one writes its tab and the hash of the files
 * the reader sees here; the config writer saves it with the rest of the sheet.
 */
export function PluginsSection({ plugins, pluginsDir, ...edited }: PluginsSectionProps) {
  const copy = useMessages().settings;
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-4 font-grotesk text-24 font-bold">{copy.sections.plugins}</legend>
      <p className="text-13 leading-snug text-muted">{copy.plugins.trust}</p>
      {plugins.length === 0 ? (
        <p className="text-14">{copy.plugins.none(pluginsDir)}</p>
      ) : (
        plugins.map((plugin) => <PluginCard key={plugin.id} plugin={plugin} {...edited} />)
      )}
    </fieldset>
  );
}

type PluginState = 'active' | 'inactive' | 'refused';

type CardProps = Omit<PluginsSectionProps, 'plugins' | 'pluginsDir'> & { plugin: PluginListing };

function PluginCard(props: CardProps) {
  const { plugin, config } = props;
  const reasons = useMessages().settings.plugins.reasons;
  const activation = valueAt(config, `plugins.${plugin.id}`);
  const activated = typeof activation === 'object' && activation !== null;
  const refusal = plugin.status.state === 'refused' && plugin.status.reason !== 'changed' ? plugin.status.reason : null;
  // As the sheet now stands: a plugin activated, deactivated or whose files were accepted here shows
  // so before the save; one whose files differ from those activated is not served, so not active.
  const unaccepted = activated && valueAt(config, `plugins.${plugin.id}.hash`) !== plugin.hash;
  let state: PluginState = activated ? 'active' : 'inactive';
  if (refusal || unaccepted) state = 'refused';
  return (
    <section className="card flex flex-col gap-4 border border-line px-5 py-4" aria-label={plugin.name ?? plugin.id}>
      <PluginHeading plugin={plugin} state={state} />
      {refusal ? (
        <RefusedPlugin {...props} reason={reasons[refusal]} activated={activated} />
      ) : (
        <PluginControls {...props} activated={activated} />
      )}
    </section>
  );
}

/**
 * A plugin that cannot run still has its tab while the config activates it: its card says why, shows
 * the issues of its entry, and deactivates it.
 */
function RefusedPlugin({
  plugin,
  issues,
  onChange,
  reason,
  activated,
}: CardProps & { reason: string; activated: boolean }) {
  const copy = useMessages().settings.plugins;
  const key = `plugins.${plugin.id}`;
  return (
    <>
      <p className="text-14 text-stamp">{reason}</p>
      <Issues issues={issuesAt(issues, key)} />
      {activated && (
        <button type="button" className="btn btn-sm self-start" onClick={() => onChange(key, undefined)}>
          {copy.deactivate}
        </button>
      )}
    </>
  );
}

function PluginControls({ plugin, config, issues, onChange, activated }: CardProps & { activated: boolean }) {
  const copy = useMessages().settings.plugins;
  const key = `plugins.${plugin.id}`;
  const changed = activated && valueAt(config, `${key}.hash`) !== plugin.hash;
  return (
    <>
      {changed && plugin.hash && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-14 text-stamp">{copy.reasons.changed}</p>
          <button type="button" className="btn btn-sm" onClick={() => onChange(`${key}.hash`, plugin.hash)}>
            {copy.acceptFiles}
          </button>
        </div>
      )}
      {activated ? (
        <ActivatedFields plugin={plugin} config={config} issues={issues} onChange={onChange} />
      ) : (
        <button
          type="button"
          className="btn btn-sm self-start"
          disabled={!plugin.hash}
          onClick={() => onChange(key, { tabLabel: plugin.name ?? plugin.id, folder: '', hash: plugin.hash })}
        >
          {copy.activate}
        </button>
      )}
    </>
  );
}

function PluginHeading({ plugin, state }: { plugin: PluginListing; state: PluginState }) {
  const { plugins: copy, marketplace } = useMessages().settings;
  return (
    <div className="flex flex-wrap items-baseline gap-3">
      <h3 className="font-grotesk text-18 font-bold">{plugin.name ?? plugin.id}</h3>
      {plugin.version && (
        <span className="text-13 text-muted">
          {copy.version(plugin.version)}
          {plugin.author && ` · ${marketplace.by(plugin.author)}`}
        </span>
      )}
      <span className="stamp px-1.5 text-12">{copy.states[state]}</span>
    </div>
  );
}

function ActivatedFields({ plugin, config, issues, onChange }: CardProps) {
  const copy = useMessages().settings.plugins;
  const language = useLanguage();
  const key = `plugins.${plugin.id}`;
  const text = (field: string, label: string, hint?: string) => (
    <Labelled key={field} label={label} hint={hint} issues={issuesAt(issues, `${key}.${field}`)}>
      {(control) => (
        <input
          {...control}
          className="field text-14"
          value={asText(valueAt(config, `${key}.${field}`))}
          onChange={(event) => onChange(`${key}.${field}`, event.target.value || undefined)}
        />
      )}
    </Labelled>
  );
  return (
    <>
      <div className="grid grid-cols-2 gap-x-7 gap-y-5 max-lg:grid-cols-1">
        {text('tabLabel', copy.tabLabel.label, copy.tabLabel.hint)}
        {text('folder', copy.folder.label, copy.folder.hint)}
        {plugin.declared.map((setting) =>
          text(`settings.${setting.key}`, setting.label[language] ?? setting.label.en ?? setting.key),
        )}
      </div>
      <Issues issues={issuesOffFields(issues, key, plugin)} />
      <button type="button" className="btn btn-sm self-start" onClick={() => onChange(key, undefined)}>
        {copy.deactivate}
      </button>
    </>
  );
}

/** What the card's fields do not show: the entry itself, its hash, a setting the manifest no longer declares. */
function issuesOffFields(issues: ConfigIssue[], key: string, plugin: PluginListing): string[] {
  const fields = ['tabLabel', 'folder', ...plugin.declared.map((setting) => `settings.${setting.key}`)];
  return issues
    .filter((issue) => issuesAt([issue], key).length > 0)
    .filter((issue) => !fields.some((field) => issuesAt([issue], `${key}.${field}`).length > 0))
    .map((issue) => issue.message);
}

const asText = (value: unknown) => (typeof value === 'string' ? value : '');
