import type { shell as french } from '../fr/shell';
import { number, plural } from './numbers';

export const shell: typeof french = {
  locale: 'en',
  meta: {
    title: 'Kasten',
    description: 'The drawer your vault lives in.',
  },
  dates: {
    day: 'MMMM D',
    fullDay: 'MMMM D, YYYY',
    month: 'MMMM YYYY',
    stamp: 'MMM D · HH:mm',
    weekday: 'dddd, MMMM D',
    fullWeekday: 'dddd, MMMM D, YYYY',
  },
  header: {
    plate: (owner: string) => (owner ? `KASTEN · ${owner.toUpperCase()}` : 'KASTEN'),
    noteCount: (count: number) => `${number(count)} ${plural(count, 'card', 'cards')}, filed.`,
    noteCountJoke: 'Well, filed-ish.',
    search: 'Find a card…',
    newNote: '+ new card',
    lampOff: 'Switch off the lamp',
    lampOn: 'Switch on the lamp',
    sectionsLabel: 'Sections',
    language: 'Language',
    settings: 'Settings',
  },
  sections: {
    desk: 'The desk',
    drawer: 'The drawer',
    corkboard: 'The corkboard',
    projects: 'The projects',
    archivist: 'The archivist',
    registers: 'The registers',
  },
};
