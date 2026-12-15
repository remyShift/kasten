import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { ownValue } from '@/shared/own-value';
import { SETTINGS_TABS, type SettingsTab } from './settings-places';

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };

const tabId = (tab: SettingsTab) => `settings-tab-${tab}`;
const panelId = (tab: SettingsTab) => `settings-panel-${tab}`;

/** The settings page's own tabs, not the header's (`TabsSection`). */
export function SettingsTabs({ current, onSelect }: { current: SettingsTab; onSelect: (tab: SettingsTab) => void }) {
  const copy = useMessages().settings.pages;
  const buttons = useRef(new Map<SettingsTab, HTMLButtonElement>());

  function step(event: KeyboardEvent) {
    const delta = ownValue(STEPS, event.key);
    if (delta === undefined) return;
    event.preventDefault();
    const next = SETTINGS_TABS.at((SETTINGS_TABS.indexOf(current) + delta) % SETTINGS_TABS.length)!;
    onSelect(next);
    buttons.current.get(next)?.focus();
  }

  return (
    <div role="tablist" aria-label={copy.label} className="flex items-end gap-1.5 px-5" onKeyDown={step}>
      {SETTINGS_TABS.map((tab) => (
        <button
          key={tab}
          ref={(button) => {
            if (button) buttons.current.set(tab, button);
            else buttons.current.delete(tab);
          }}
          type="button"
          role="tab"
          id={tabId(tab)}
          aria-controls={panelId(tab)}
          aria-selected={tab === current}
          tabIndex={tab === current ? 0 : -1}
          className="cursor-pointer border border-t-5 border-b-0 border-line bg-desk px-4.5 pt-2.25 pb-1.75 font-grotesk text-15 font-bold hover:bg-card aria-selected:border-t-accent aria-selected:bg-card aria-selected:pt-3.25"
          onClick={() => onSelect(tab)}
        >
          {copy[tab]}
        </button>
      ))}
    </div>
  );
}

/** Hidden, not unmounted, while another tab shows: a field that keeps its own text would lose it. */
export function SettingsPanel({
  tab,
  current,
  children,
}: {
  tab: SettingsTab;
  current: SettingsTab;
  children: ReactNode;
}) {
  return (
    <div role="tabpanel" id={panelId(tab)} aria-labelledby={tabId(tab)} hidden={tab !== current}>
      {children}
    </div>
  );
}
