import { createContext, useContext, type ReactNode } from 'react';
import type { Messages } from './i18n/fr';
import type { Kasten } from './kasten';

/** What every part of the view reaches: Kasten's port, the plugin's strings, and a fresh read of the folder. */
export interface Plugin {
  kasten: Kasten;
  messages: Messages;
  reload: () => Promise<void>;
}

const PluginContext = createContext<Plugin | null>(null);

export function PluginProvider({ plugin, children }: { plugin: Plugin; children: ReactNode }) {
  return <PluginContext value={plugin}>{children}</PluginContext>;
}

export function usePlugin(): Plugin {
  const plugin = useContext(PluginContext);
  if (!plugin) throw new Error('usePlugin needs a PluginProvider above it');
  return plugin;
}

export const useMessages = (): Messages => usePlugin().messages;

/** Kasten opens the note: a link followed inside the frame would take the plugin off its page. */
export function NoteLink({
  path,
  id,
  className,
  children,
}: {
  path: string;
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  const { kasten } = usePlugin();
  return (
    <a
      id={id}
      href={`#${encodeURIComponent(path)}`}
      className={className}
      onClick={(event) => {
        event.preventDefault();
        void kasten.request({ type: 'openNote', path });
      }}
    >
      {children}
    </a>
  );
}

/** Kasten opens the address in a new tab: the frame may open no window itself. */
export function WebLink({
  href,
  title,
  className,
  children,
}: {
  href: string;
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  const { kasten } = usePlugin();
  return (
    <a
      href={href}
      title={title}
      className={className}
      onClick={(event) => {
        event.preventDefault();
        void kasten.request({ type: 'openLink', url: href });
      }}
    >
      {children}
    </a>
  );
}
