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

/**
 * The top of the desk, two by two: the question beside today's daily, the loan card beside the
 * orphans to file, so each row pairs cards of about the same height. Narrower, the question and the
 * loan card take a whole row and the daily sits beside the orphans; on a phone, one column.
 */
const TOP_BENTO =
  'grid grid-flow-row-dense grid-cols-[minmax(0,2fr)_minmax(300px,1fr)] gap-7.5 max-2xl:grid-cols-2 max-sm:grid-cols-1';
const FULL_ROW_BELOW_WIDE = 'max-2xl:col-span-2 max-sm:col-span-1';
/** A one-cell grid around a card, so the card fills the height its row or line gives it. */
const STRETCH = 'grid min-w-0 grid-cols-1';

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
      <div className={TOP_BENTO}>
        <div className={`${STRETCH} ${FULL_ROW_BELOW_WIDE}`}>
          <AskCard />
        </div>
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
        <div className={`${STRETCH} ${FULL_ROW_BELOW_WIDE}`}>
          <LoanCard months={data.months} today={today} />
        </div>
        <OrphansCard orphans={data.totals.orphans} captured={data.totals.capture} />
      </div>

      {/* Wide enough that their titles hold on one line; past three to a line they wrap and stretch. */}
      <div className="flex flex-wrap gap-7">
        <div className={`${STRETCH} flex-[1_1_300px]`}>
          <PileCard notes={data.recent.map((n) => ({ ...n, ...note(n.path, n.drawer) }))} />
        </div>
        <div className={`${STRETCH} flex-[1_1_340px]`}>
          <HubsCard hubs={data.hubs.map((h) => ({ ...h, ...note(h.path, h.drawer) }))} />
        </div>
        {data.shelves.map((shelf) => (
          <div key={shelf.label} className={`${STRETCH} flex-[1_1_340px]`}>
            <ShelfCard label={shelf.label} items={shelf.items.map((i) => ({ ...i, href: noteHref(i.path) }))} />
          </div>
        ))}
        {data.onThisDay && (
          <div className={`${STRETCH} basis-full`}>
            <OnThisDayCard title={data.onThisDay.title} href={noteHref(data.onThisDay.path)} />
          </div>
        )}
      </div>
    </main>
  );
}
