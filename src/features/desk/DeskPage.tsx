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

export async function DeskPage() {
  const t = await getMessages();
  await connection();
  let index;
  try {
    index = getIndex();
  } catch {
    return (
      <main className="mx-auto flex max-w-page flex-col gap-7.5 px-gutter pt-7 pb-16">
        <section className="card relative px-5.5 py-5">
          <h1 className="my-[0.67em] font-grotesk text-[2em] font-bold">{t.setup.title}</h1>
          <p className="my-4">{t.setup.body}</p>
          {getStartupError() && (
            <pre className="mt-3 font-code text-13 whitespace-pre-wrap text-stamp">{getStartupError()}</pre>
          )}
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
    <main className="mx-auto flex max-w-page flex-col gap-7.5 px-gutter pt-7 pb-16">
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(300px,1fr)] items-start gap-7.5 max-lg:grid-cols-1">
        <AskCard />
        <div className="flex flex-col gap-6.5">
          <DailyCard
            today={today}
            daily={
              data.daily && {
                exists: data.daily.exists,
                lastDate: data.daily.last?.date ?? null,
                started: data.daily.started,
                href: obsidianOpenUri(
                  settings.vaultDir,
                  data.daily.exists ? data.daily.path : (data.daily.last?.path ?? data.daily.path),
                ),
              }
            }
          />
          <OrphansCard orphans={data.totals.orphans} captured={data.totals.capture} />
        </div>
      </div>

      <LoanCard months={data.months} today={today} />

      <div className="grid grid-cols-[repeat(auto-fit,minmax(270px,1fr))] items-start gap-7">
        <PileCard notes={data.recent.map((n) => ({ ...n, ...note(n.path, n.drawer) }))} />
        <HubsCard hubs={data.hubs.map((h) => ({ ...h, ...note(h.path, h.drawer) }))} />
        {data.shelves.map((shelf) => (
          <ShelfCard
            key={shelf.label}
            label={shelf.label}
            items={shelf.items.map((i) => ({ ...i, href: noteHref(i.path) }))}
          />
        ))}
        {data.onThisDay && <OnThisDayCard title={data.onThisDay.title} href={noteHref(data.onThisDay.path)} />}
      </div>
    </main>
  );
}
