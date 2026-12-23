import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { folderFromSegments, folderHref, noteHref } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { Drawer } from './Drawer';
import { drawerView } from './drawer-data';

export async function DrawerPage({ segments }: { segments: string[] | undefined }) {
  const messages = await getMessages();
  await connection();
  const view = drawerView(getIndex(), folderFromSegments(segments));
  if (!view) notFound();
  return <Drawer view={view} links={{ Link, noteHref, folderHref }} copy={messages.drawer} />;
}
