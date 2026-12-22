/** What every page shows around its own content, and how the interface writes dates. */
export const shell = {
  /** Locale of the interface itself, for displayed dates and numbers. File names use the vault's locale from the settings. */
  locale: 'fr',
  meta: {
    title: 'Kasten',
    description: 'Le tiroir de ton vault.',
  },
  /** Display formats (dayjs tokens), in the order the language writes dates. */
  dates: {
    day: 'D MMMM',
    fullDay: 'D MMMM YYYY',
    month: 'MMMM YYYY',
    stamp: 'D MMM · HH:mm',
    weekday: 'dddd D MMMM',
    fullWeekday: 'dddd D MMMM YYYY',
  },
  header: {
    plate: (owner: string) => (owner ? `KASTEN · ${owner.toUpperCase()}` : 'KASTEN'),
    noteCount: (count: number) => `${count.toLocaleString('fr-FR')} fiches, classées.`,
    noteCountJoke: 'Enfin, à peu près classées.',
    search: 'Cherche une fiche…',
    newNote: '+ nouvelle fiche',
    lampOff: 'Éteindre la lampe',
    lampOn: 'Allumer la lampe',
    sectionsLabel: 'Rubriques',
    language: 'Langue',
    settings: 'Réglages',
  },
  sections: {
    desk: 'Le bureau',
    drawer: 'Le tiroir',
    corkboard: 'Le liège',
    projects: 'Les projets',
    archivist: "L'archiviste",
    registers: 'Les registres',
  },
};
