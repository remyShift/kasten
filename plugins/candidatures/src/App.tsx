import { useState } from 'react';
import { PluginProvider } from './context';
import { messagesFor } from './i18n/messages';
import type { Kasten } from './kasten';
import { jobSearchOf, type Listing } from './model';
import { Page } from './Page';

const HTTP_OK = 200;

export type Folder = { state: 'unreachable' } | { state: 'read'; listing: Listing };

export async function readFolder(kasten: Kasten): Promise<Folder> {
  const answer = await kasten.request<Listing>({ type: 'listNotes' });
  return answer.status === HTTP_OK ? { state: 'read', listing: answer.body } : { state: 'unreachable' };
}

/** The folder as Kasten's port last gave it: read before the first render, again after each change the plugin makes. */
export function App({ kasten, first, now = () => new Date() }: { kasten: Kasten; first: Folder; now?: () => Date }) {
  const messages = messagesFor(kasten.init.locale);
  const [folder, setFolder] = useState(first);
  const reload = async () => setFolder(await readFolder(kasten));

  return (
    <PluginProvider plugin={{ kasten, messages, reload }}>
      {folder.state === 'read' ? (
        <Page search={jobSearchOf(folder.listing, kasten.init.settings.folder ?? '', now())} today={now()} />
      ) : (
        <p className="card px-5 py-4">{messages.plugin.unreachable}</p>
      )}
    </PluginProvider>
  );
}
