import { basename } from 'node:path';
import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { obsidianOpenUri } from '@/shared/obsidian-uri';
import { noteHref } from '@/shared/routes';
import { readVaultCreations } from '@/vault-index/activity';
import { getIndex } from '@/vault-index/index-service';
import { AskCard } from './AskCard';
import { Desk } from './Desk';
import { getDeskData } from './desk-data';
import { TodaysDailyButton } from './TodaysDailyButton';

export async function DeskPage() {
  await connection();
  const { db, settings, drawers } = getIndex();
  const today = new Date();
  return (
    <Desk
      desk={getDeskData(db, settings, { today, creations: await readVaultCreations(db, settings), drawers })}
      today={today}
      messages={await getMessages()}
      noteHref={noteHref}
      obsidianHref={(path) => obsidianOpenUri(basename(settings.vaultDir), path)}
      DailyButton={TodaysDailyButton}
      questionCard={<AskCard />}
    />
  );
}
