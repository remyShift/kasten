'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, type SyntheticEvent } from 'react';
import type { PluginHost } from '@/plugins/plugin-host';
import { useLanguage } from '@/shared/i18n/I18nProvider';
import { useMessages } from '@/shared/i18n/use-messages';
import { noteHref } from '@/shared/routes';
import { readDesignTokens } from './design-tokens';
import { answerFrameMessage } from './plugin-bridge';

export interface PluginFrameProps {
  id: string;
  name: string;
  src: string;
  /** The one its manifest speaks, which the server holds its requests to. */
  apiVersion: number;
  /** The plugin's tab and its own settings, as the config holds them. */
  settings: Record<string, string>;
}

/**
 * The plugin's sandboxed frame (ADR 0031). A new frame is mounted when the lamp changes, so `init`
 * carries the tokens the reader now sees, and when the reader reloads one that left its page.
 */
export function PluginFrame(props: PluginFrameProps) {
  const hydrated = useSyncExternalStore(noSubscription, onClient, onServer);
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    const observer = new MutationObserver(() => setGeneration((current) => current + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);
  // A frame in the server's HTML could load before the page hydrates, and its `init` would never be sent.
  if (!hydrated) return null;
  return <Frame key={generation} {...props} onReload={() => setGeneration((current) => current + 1)} />;
}

const noSubscription = () => () => {};
const onClient = () => true;
const onServer = () => false;

/**
 * Every document the frame holds has the same `null` origin and window, so the port handed with
 * `init` at the first load is the only channel; a second load means the plugin left its page, and
 * the page it went to never gets the port.
 */
function Frame({ onReload, ...plugin }: PluginFrameProps & { onReload: () => void }) {
  const { name, src } = plugin;
  const copy = useMessages().pluginTab;
  const { left, onLoad } = usePluginPort(plugin);
  const { frame, height } = useHeightToWindowBottom();
  if (left) return <LeftPage onReload={onReload} />;
  return (
    <iframe
      ref={frame}
      title={copy.frameTitle(name)}
      src={src}
      sandbox="allow-scripts"
      onLoad={onLoad}
      style={height === null ? undefined : { height }}
      className="block min-h-96 w-full"
    />
  );
}

/**
 * The frame reaches down to the bottom of the window, so the page itself does not scroll and the
 * plugin's own scroll is the only one: a cross-origin frame cannot tell Kasten how tall its content is.
 */
function useHeightToWindowBottom() {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const fit = () => {
      const top = frame.current?.getBoundingClientRect().top;
      if (top !== undefined) setHeight(Math.floor(window.innerHeight - (top + window.scrollY)));
    };
    // The observer fires on observe and when the page above the frame changes size; a window that
    // only gets shorter leaves the page as tall as the frame holds it, so the window's own resize counts too.
    const observer = new ResizeObserver(fit);
    observer.observe(document.documentElement);
    window.addEventListener('resize', fit);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, []);
  return { frame, height };
}

function LeftPage({ onReload }: { onReload: () => void }) {
  const copy = useMessages().pluginTab;
  return (
    <section className="card flex flex-col items-start gap-3 px-5.5 py-5">
      <p>{copy.leftPage}</p>
      <button type="button" className="btn btn-sm" onClick={onReload}>
        {copy.reload}
      </button>
    </section>
  );
}

/** Hands the port with `init` at the frame's first load, and closes it at any later one. */
function usePluginPort({ id, apiVersion, settings }: Pick<PluginFrameProps, 'id' | 'apiVersion' | 'settings'>) {
  const language = useLanguage();
  const host = usePluginHost(id);
  const loads = useRef(0);
  const port = useRef<MessagePort | null>(null);
  const [left, setLeft] = useState(false);
  useEffect(() => () => port.current?.close(), []);

  const onLoad = (event: SyntheticEvent<HTMLIFrameElement>) => {
    loads.current += 1;
    if (loads.current > 1) {
      port.current?.close();
      setLeft(true);
      return;
    }
    const channel = new MessageChannel();
    port.current = channel.port1;
    channel.port1.onmessage = async ({ data }: MessageEvent) => {
      const reply = await answerFrameMessage(data, host);
      if (reply) channel.port1.postMessage(reply);
    };
    const init = { type: 'init', apiVersion, locale: language, settings, tokens: readDesignTokens() };
    // An opaque origin can only be addressed as '*': what reaches the page is the bundle Kasten served.
    event.currentTarget.contentWindow?.postMessage(init, '*', [channel.port2]);
  };
  return { left, onLoad };
}

function usePluginHost(id: string): PluginHost {
  const router = useRouter();
  return {
    request: async (body) => {
      const response = await fetch(`/api/plugins/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return { status: response.status, body: await response.json().catch(() => null) };
    },
    openNote: (path) => router.push(noteHref(path)),
    openLink: (url) => window.open(url, '_blank', 'noopener,noreferrer'),
  };
}
