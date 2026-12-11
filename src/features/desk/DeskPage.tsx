import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { obsidianOpenUri } from '@/shared/obsidian-uri';
import { noteHref } from '@/shared/routes';
import { drawerColor } from '@/shared/ui/drawer-colors';
import { readVaultActivity } from '@/vault-index/activity';
import { getIndex, getStartupError } from '@/vault-index/index-service';
import { AskCard } from './AskCard';
import { DailyCard } from './DailyCard';
import { getDeskData } from './desk-data';
import { HubsCard } from './HubsCard';
import { LoanCard } from './LoanCard';
import { OnThisDayCard } from './OnThisDayCard';
import { OrphansCard } from './OrphansCard';
import { PileCard } from './PileCard';
import { ShelfCard } from './ShelfCard';
import styles from './desk.module.css';

export async function DeskPage() {
  const t = await getMessages();
  await connection();
  let index;
  try {
    index = getIndex();
  } catch {
    return (
      <main className={styles.page}>
        <section className={styles.card}>
          <h1 className="grotesk">{t.setup.title}</h1>
          <p>{t.setup.body}</p>
          {getStartupError() && <pre className={styles.error}>{getStartupError()}</pre>}
        </section>
      </main>
    );
  }

  const { db, settings, drawers } = index;
  const today = new Date();
  const data = getDeskData(db, settings, { today, activity: await readVaultActivity(db, settings), drawers });
  const drawerIds = drawers.map((d) => d.id);
  const keyOf = new Map(drawers.map((d) => [d.id, d.key]));
  const note = (path: string, drawer: string | null) => ({
    href: noteHref(path),
    color: drawerColor(drawerIds, drawer),
    key: drawer ? (keyOf.get(drawer) ?? '') : '',
  });

  return (
    <main className={styles.page}>
      <div className={styles.topGrid}>
        <AskCard />
        <div className={styles.column}>
          {data.daily && (
            <DailyCard
              today={today}
              exists={data.daily.exists}
              lastDate={data.daily.last?.date ?? null}
              href={obsidianOpenUri(settings.vaultDir, data.daily.exists ? data.daily.path : (data.daily.last?.path ?? data.daily.path))}
            />
          )}
          <OrphansCard orphans={data.totals.orphans} captured={data.totals.capture} />
        </div>
      </div>

      <LoanCard months={data.months} today={today} />

      <div className={styles.bottomGrid}>
        <PileCard notes={data.recent.map((n) => ({ ...n, ...note(n.path, n.drawer) }))} />
        <HubsCard hubs={data.hubs.map((h) => ({ ...h, ...note(h.path, h.drawer) }))} />
        {data.shelves.map((shelf) => (
          <ShelfCard key={shelf.label} label={shelf.label} items={shelf.items.map((i) => ({ ...i, href: noteHref(i.path) }))} />
        ))}
        {data.onThisDay && <OnThisDayCard title={data.onThisDay.title} href={noteHref(data.onThisDay.path)} />}
      </div>
    </main>
  );
}
