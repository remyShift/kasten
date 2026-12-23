import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { noteHref } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { findPinnedTab, pinnedFolder, pinnedHref } from './pinned-data';
import { PinnedFolder } from './PinnedFolder';
import { pinnedView } from './pinned-view';

export async function PinnedPage({ slug, segments }: { slug: string; segments: string[] | undefined }) {
  const messages = await getMessages();
  await connection();
  const index = getIndex();
  const tab = findPinnedTab(index.settings, slug);
  const folder = tab && pinnedFolder(tab, segments);
  const view = folder ? pinnedView(index, tab, folder) : null;
  if (!tab || !view) notFound();
  const links = { Link, noteHref, folderHref: (below: string) => pinnedHref(tab, below) };
  return <PinnedFolder view={view} links={links} messages={messages} />;
}
