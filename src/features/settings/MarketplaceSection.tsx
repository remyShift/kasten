'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { MarketplacePlugin } from '@/plugins/marketplace';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { MarketplaceChange, MarketplaceData } from './marketplace-data';

/** `failed`: an answer that gives no reason, or no answer from Kasten's own server. */
type Refusal = Extract<MarketplaceChange, { ok: false }>['reason'] | 'failed';
type Listing = MarketplaceData | { state: 'closed' } | { state: 'loading' };
type Action = 'install' | 'remove';

/**
 * The registry's plugins (ADR 0033), asked for only when the user opens the registry: Kasten reaches
 * out to no one unasked, and a slow network never holds the sheet. Installing writes the plugin's
 * folder at once, apart from the sheet's save; the plugin then shows above, still to activate.
 */
export function MarketplaceSection() {
  const copy = useMessages().settings;
  const router = useRouter();
  const [listing, setListing] = useState<Listing>({ state: 'closed' });
  const [busy, setBusy] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<{ id: string; reason: Refusal } | null>(null);

  async function open() {
    setListing({ state: 'loading' });
    setListing(await fetchListing());
  }

  async function act(id: string, action: Action) {
    setBusy(id);
    setRefusal(null);
    const reason = await sendAction(id, action);
    if (reason) setRefusal({ id, reason });
    setListing(await fetchListing());
    setBusy(null);
    router.refresh();
  }

  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-4 font-grotesk text-24 font-bold">{copy.sections.marketplace}</legend>
      <p className="text-13 leading-snug text-muted">{copy.marketplace.hint}</p>
      {listing.state === 'closed' ? (
        <button type="button" className="btn btn-sm self-start" onClick={() => void open()}>
          {copy.marketplace.open}
        </button>
      ) : (
        <ListingBody listing={listing} busy={busy} refusal={refusal} onAct={act} />
      )}
    </fieldset>
  );
}

interface BodyProps {
  listing: Exclude<Listing, { state: 'closed' }>;
  busy: string | null;
  refusal: { id: string; reason: Refusal } | null;
  onAct: (id: string, action: Action) => void;
}

function ListingBody({ listing, busy, refusal, onAct }: BodyProps) {
  const copy = useMessages().settings.marketplace;
  if (listing.state === 'loading') return <p className="text-14">{copy.loading}</p>;
  if (listing.state !== 'listed') return <p className="text-14 text-stamp">{copy[listing.state](listing.registry)}</p>;
  if (listing.plugins.length === 0) return <p className="text-14">{copy.empty}</p>;
  return listing.plugins.map((plugin) => (
    <MarketplaceCard
      key={plugin.entry.id}
      plugin={plugin}
      busy={busy === plugin.entry.id}
      disabled={busy !== null}
      refusal={refusal?.id === plugin.entry.id ? refusal.reason : null}
      onAct={(action) => onAct(plugin.entry.id, action)}
    />
  ));
}

interface CardProps {
  plugin: MarketplacePlugin;
  busy: boolean;
  disabled: boolean;
  refusal: Refusal | null;
  onAct: (action: Action) => void;
}

function MarketplaceCard({ plugin, busy, disabled, refusal, onAct }: CardProps) {
  const copy = useMessages().settings.marketplace;
  const { entry, state } = plugin;
  return (
    <section className="card flex flex-col gap-3 border border-line px-5 py-4" aria-label={entry.name}>
      <div className="flex flex-wrap items-baseline gap-3">
        <h3 className="font-grotesk text-18 font-bold">{entry.name}</h3>
        <span className="text-13 text-muted">
          v{entry.version} · {copy.by(entry.author)}
        </span>
        <span className="stamp px-1.5 text-12">{copy.states[state]}</span>
      </div>
      <p className="text-14">{entry.description}</p>
      <a
        className="self-start text-13 text-accent-text underline"
        href={entry.repository}
        target="_blank"
        rel="noreferrer"
      >
        {copy.source}
      </a>
      <StateNote plugin={plugin} />
      <Actions
        state={state}
        installed={plugin.installedVersion !== null}
        busy={busy}
        disabled={disabled}
        onAct={onAct}
      />
      {refusal && (
        <p role="alert" className="text-14 text-stamp">
          {copy.refusals[refusal]}
        </p>
      )}
    </section>
  );
}

function StateNote({ plugin }: { plugin: MarketplacePlugin }) {
  const copy = useMessages().settings.marketplace;
  if (plugin.state === 'update' && plugin.installedVersion)
    return <p className="text-14">{copy.updateFrom(plugin.installedVersion, plugin.entry.version)}</p>;
  if (plugin.state === 'by-hand') return <p className="text-14 text-muted">{copy.byHand}</p>;
  if (plugin.state === 'withdrawn') return <p className="text-14 text-muted">{copy.withdrawn}</p>;
  if (plugin.state === 'needs-newer-kasten')
    return <p className="text-14 text-muted">{copy.needsNewerKasten(plugin.entry.version, plugin.installedVersion)}</p>;
  return null;
}

const PRIMARY = 'btn btn-sm btn-primary';
const SECONDARY = 'btn btn-sm';

/**
 * A folder put by hand gets no button: the installer never touches it. A version this Kasten cannot
 * run offers only to remove the one installed, if any.
 */
function Actions({
  state,
  installed,
  busy,
  disabled,
  onAct,
}: Pick<CardProps, 'busy' | 'disabled' | 'onAct'> & Pick<MarketplacePlugin, 'state'> & { installed: boolean }) {
  const copy = useMessages().settings.marketplace;
  if (busy) return <p className="text-14">{copy.working}</p>;
  const byState: Record<MarketplacePlugin['state'], [Action, string, string][]> = {
    available: [['install', copy.install, PRIMARY]],
    installed: [['remove', copy.remove, SECONDARY]],
    update: [
      ['install', copy.update, PRIMARY],
      ['remove', copy.remove, SECONDARY],
    ],
    'by-hand': [],
    withdrawn: [['remove', copy.remove, SECONDARY]],
    'needs-newer-kasten': installed ? [['remove', copy.remove, SECONDARY]] : [],
  };
  const buttons = byState[state];
  if (buttons.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-3">
      {buttons.map(([action, label, className]) => (
        <button key={label} type="button" className={className} disabled={disabled} onClick={() => onAct(action)}>
          {label}
        </button>
      ))}
    </div>
  );
}

async function fetchListing(): Promise<MarketplaceData> {
  try {
    const response = await fetch('/api/marketplace');
    if (response.ok) return (await response.json()) as MarketplaceData;
  } catch {
    // Kasten's own server out of reach: shown as the registry out of reach, which it is from here.
  }
  return { state: 'unreachable', registry: '' };
}

/** The refusal, or null once done. */
async function sendAction(id: string, action: Action): Promise<Refusal | null> {
  try {
    const response = await fetch(`/api/marketplace/${encodeURIComponent(id)}`, {
      method: action === 'install' ? 'PUT' : 'DELETE',
    });
    if (response.ok) return null;
    const body = (await response.json().catch(() => ({}))) as { reason?: Refusal };
    return body.reason ?? 'failed';
  } catch {
    return 'failed';
  }
}
