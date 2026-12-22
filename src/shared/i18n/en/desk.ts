import type { desk as french } from '../fr/desk';
import { plural } from './numbers';

export const desk: typeof french = {
  askLabel: 'QUESTION CARD · FOR THE ARCHIVIST',
  askTitle: "Ask away, I'll rummage through the drawer.",
  askPlaceholder: 'what did I write down about…',
  askHint: 'Enter to ask',
  askSubmit: 'Ask',
  dailyLabel: (date: string) => `DAILY · ${date}`,
  dailyMissing: 'Not started yet',
  dailyDone: 'Already started',
  dailyNudge: (last: string) => `the last one dates back to ${last}. three lines will do.`,
  dailyOpen: 'Open in Obsidian',
  dailyToday: "Today's daily",
  dailyFailed: "Today's daily couldn't be opened.",
  dailyFirstTitle: 'Your first daily is waiting',
  dailyFirstHint: 'three lines every morning, and this corner keeps count.',
  dailyFirst: 'Start the first one',
  dailyOffTitle: 'No daily in this drawer',
  dailyOffHint: "Turn on Daily notes in Obsidian: three lines every morning, and I'll keep this spot warm for them.",
  toFile: 'TO FILE',
  orphansStamp: (count: number) => `${count} ${plural(count, 'ORPHAN', 'ORPHANS')}`,
  orphansText: (count: number) =>
    count === 1
      ? "1 card without a single friend. Adopt it this morning, it'll be grateful."
      : `${count} cards without a single friend. Adopt one this morning, it'll be grateful.`,
  captured: (count: number) => `+ ${count} in the capture folder`,
  loanCard: 'LOAN CARD · NOTES CREATED',
  loanCaption: 'one stamp a month, over a year · a card moved to another drawer is not counted twice',
  loanStampTitle: (count: number, month: string) =>
    `${count.toLocaleString('en-US')} ${count === 1 ? 'note' : 'notes'} created in ${month}`,
  pile: 'ON THE PILE',
  mostCited: 'MOST CITED',
  citations: (count: number) => `${count} ${plural(count, 'backlink', 'backlinks')}`,
  overdueNote: 'past their date. published? put them away.',
  emptyShelf: 'Nothing on this shelf.',
  onThisDay: 'ON THIS DAY · 6 MONTHS AGO',
  onThisDayText: 'Dug out of the drawer just for you.',
  open: 'open →',
};
