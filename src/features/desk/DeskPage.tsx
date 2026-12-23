import { basename } from 'node:path';
import Form from 'next/form';
import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { obsidianOpenUri } from '@/shared/obsidian-uri';
import { noteHref } from '@/shared/routes';
import { readVaultCreations } from '@/vault-index/activity';
import { getIndex } from '@/vault-index/index-service';
import { AskCard, type AskFormProps } from './AskCard';
import { Desk } from './Desk';
import { getDeskData } from './desk-data';
import { TodaysDailyButton } from './TodaysDailyButton';

export async function DeskPage() {
  await connection();
  const { db, settings, drawers } = getIndex();
  const today = new Date();
  const messages = await getMessages();
  return (
    <Desk
      desk={getDeskData(db, settings, { today, creations: await readVaultCreations(db, settings), drawers })}
      today={today}
      messages={messages}
      noteHref={noteHref}
      obsidianHref={(path) => obsidianOpenUri(basename(settings.vaultDir), path)}
      DailyButton={TodaysDailyButton}
      questionCard={<AskCard messages={messages} Form={AskForm} />}
    />
  );
}

/** Takes the question to the archivist's page, in its address. */
function AskForm(props: AskFormProps) {
  return <Form action="/archivist" {...props} />;
}
