import { useRef, useState } from 'react';
import { PluginProvider } from './context';
import { messagesFor } from './i18n/messages';
import type { Kasten } from './kasten';
import { trackingOf, type Listing } from './model';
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
  const { folder, reload } = useFolder(kasten, first);

  return (
    <PluginProvider plugin={{ kasten, messages, reload }}>
      {folder.state === 'read' ? (
        <Page tracking={trackingOf(folder.listing, kasten.init.settings.folder ?? '', now())} today={now()} />
      ) : (
        <p className="card px-5 py-4">{messages.plugin.unreachable}</p>
      )}
    </PluginProvider>
  );
}

/**
 * Two quick status changes each read the folder again, and the earlier read may be answered last:
 * only the answer to the latest read is kept, so an older listing never puts back a status since changed.
 */
export function useFolder(kasten: Kasten, first: Folder) {
  const [folder, setFolder] = useState(first);
  const latest = useRef(0);
  const reload = async () => {
    latest.current += 1;
    const read = latest.current;
    const answer = await readFolder(kasten);
    // A read that fails after one that worked keeps the page as it was, as the pinned tab does.
    if (read === latest.current) setFolder((shown) => (answer.state === 'read' ? answer : shown));
  };
  return { folder, reload };
}
