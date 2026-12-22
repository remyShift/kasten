import type { ReactNode } from 'react';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { drawerColor } from '@/shared/ui/drawer-colors';
import { DailyCard, type DailyButton } from './DailyCard';
import type { DeskData } from './desk-data';
import { HubsCard } from './HubsCard';
import { LoanCard } from './LoanCard';
import { OnThisDayCard } from './OnThisDayCard';
import { OrphansCard } from './OrphansCard';
import { PileCard } from './PileCard';
import { ShelfCard } from './ShelfCard';

export interface DeskProps {
  desk: DeskData;
  today: Date;
  messages: SharedMessages;
  noteHref: (path: string) => string;
  /** Where the daily card opens a daily note in Obsidian. */
  obsidianHref: (path: string) => string;
  DailyButton: DailyButton;
  questionCard?: ReactNode;
}

/**
 * The top of the desk, two by two: the question beside today's daily, the loan card beside the
 * orphans to file, so each row pairs cards of about the same height. Narrower, the question and the
 * loan card take a whole row and the daily sits beside the orphans; on a phone, one column.
 */
const TOP_BENTO =
  'grid grid-flow-row-dense grid-cols-[minmax(0,2fr)_minmax(300px,1fr)] gap-7.5 max-2xl:grid-cols-2 max-sm:grid-cols-1';
const FULL_ROW_BELOW_WIDE = 'max-2xl:col-span-2 max-sm:col-span-1';
/** Without a question, the narrower layout at every width: three cards would leave a hole in the two by two. */
const TOP_BENTO_WITHOUT_QUESTION = 'grid grid-flow-row-dense grid-cols-2 gap-7.5 max-sm:grid-cols-1';
const FULL_ROW = 'col-span-2 max-sm:col-span-1';
/** A one-cell grid around a card, so the card fills the height its row or line gives it. */
const STRETCH = 'grid min-w-0 grid-cols-1';

/**
 * The desk, drawn from what it is given: by `DeskPage` on the site, and by the Obsidian plugin, which takes this file
 * from the npm package and has neither Next nor a server. `desk-imports.test.ts` keeps its imports free of both (ADR 0038).
 */
export function Desk(props: DeskProps) {
  return (
    <main className="mx-auto flex max-w-page flex-col gap-7.5 px-gutter pt-7 pb-16">
      <TopCards {...props} />
      <NoteCards {...props} />
    </main>
  );
}

function TopCards({ desk, today, messages, obsidianHref, DailyButton, questionCard }: DeskProps) {
  return (
    <div className={questionCard ? TOP_BENTO : TOP_BENTO_WITHOUT_QUESTION}>
      {questionCard && <div className={`${STRETCH} ${FULL_ROW_BELOW_WIDE}`}>{questionCard}</div>}
      <DailyCard
        today={today}
        daily={desk.daily && openableDaily(desk.daily, obsidianHref)}
        messages={messages}
        DailyButton={DailyButton}
      />
      <div className={`${STRETCH} ${questionCard ? FULL_ROW_BELOW_WIDE : FULL_ROW}`}>
        <LoanCard months={desk.months} today={today} messages={messages} />
      </div>
      <OrphansCard orphans={desk.totals.orphans} captured={desk.totals.capture} messages={messages} />
    </div>
  );
}

/** While today's daily is missing, the card opens the last one. */
function openableDaily(daily: NonNullable<DeskData['daily']>, obsidianHref: DeskProps['obsidianHref']) {
  const { exists, last, started, path } = daily;
  return {
    exists,
    lastDate: last?.date ?? null,
    started,
    href: obsidianHref(exists ? path : (last?.path ?? path)),
  };
}

function NoteCards({ desk, messages, noteHref }: DeskProps) {
  const drawerIds = desk.drawers.map((drawer) => drawer.id);
  const keyOf = new Map(desk.drawers.map((drawer) => [drawer.id, drawer.key]));
  const filed = <Note extends { path: string; drawer: string | null }>(note: Note) => ({
    ...note,
    href: noteHref(note.path),
    color: drawerColor(drawerIds, note.drawer),
    key: note.drawer ? (keyOf.get(note.drawer) ?? '') : '',
  });
  return (
    // Wide enough that their titles hold on one line; past three to a line they wrap and stretch.
    <div className="flex flex-wrap gap-7">
      <div className={`${STRETCH} flex-[1_1_300px]`}>
        <PileCard notes={desk.recent.map(filed)} messages={messages} />
      </div>
      <div className={`${STRETCH} flex-[1_1_340px]`}>
        <HubsCard hubs={desk.hubs.map(filed)} messages={messages} />
      </div>
      {desk.shelves.map(({ label, items }) => (
        <div key={label} className={`${STRETCH} flex-[1_1_340px]`}>
          <ShelfCard
            label={label}
            items={items.map((item) => ({ ...item, href: noteHref(item.path) }))}
            messages={messages}
          />
        </div>
      ))}
      {desk.onThisDay && (
        <div className={`${STRETCH} basis-full`}>
          <OnThisDayCard title={desk.onThisDay.title} href={noteHref(desk.onThisDay.path)} messages={messages} />
        </div>
      )}
    </div>
  );
}
