import Link from 'next/link';
import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { folderHref, noteHref } from '@/shared/routes';
import { readVaultActivity } from '@/vault-index/activity';
import { getIndex } from '@/vault-index/index-service';
import { Registers } from './Registers';
import { getRegistersData } from './registers-data';

export async function RegistersPage() {
  const messages = await getMessages();
  await connection();
  const { db, settings, drawers, attachments, excludedNotes } = getIndex();
  const today = new Date();
  const activity = await readVaultActivity(db, settings);
  const registers = getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity, today });
  const links = { Link, noteHref, folderHref };
  return <Registers {...{ registers, links, messages, today }} counted="activity" />;
}
