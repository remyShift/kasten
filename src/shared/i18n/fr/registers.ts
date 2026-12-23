const WORDS_PER_NOVEL = 80_000;

export const registers = {
  title: 'Les registres',
  subtitle: 'Tout ce que le tiroir sait de toi, tamponné et daté.',
  figures: 'En chiffres',
  kpi: {
    notes: 'Fiches',
    words: 'Mots',
    links: 'Liens',
    orphans: 'Orphelines',
    unreferenced: 'Sans renvoi',
  },
  kpiNote: {
    captured: (count: number) => (count === 0 ? 'toutes classées' : `dont ${count} à classer`),
    filed: 'dans le tiroir',
    novels: (words: number) => {
      const novels = Math.round(words / WORDS_PER_NOVEL);
      return novels < 1 ? 'pas encore un roman' : `environ ${novels} roman${novels > 1 ? 's' : ''}`;
    },
    perNote: (ratio: number) => `${ratio.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} par fiche`,
    outOf: (count: number) => `sur ${count.toLocaleString('fr-FR')}`,
    orphans: 'à punaiser',
    unreferenced: 'personne ne les cite',
  },
  calendarSummary: (active: number, covered: number) =>
    `${active.toLocaleString('fr-FR')} jour${active > 1 ? 's' : ''} tamponné${active > 1 ? 's' : ''} sur ${covered.toLocaleString('fr-FR')}`,
  calendarTitle: 'TAMPON DATEUR',
  /** What the calendar and the records count on each day: the notes touched, or the notes created (ADR 0044). */
  days: {
    activity: {
      active: 'Jours actifs',
      calendar: (since: string) => `TAMPON DATEUR · CHAQUE JOUR DEPUIS LE ${since.toUpperCase()}`,
      calendarLabel: (active: number, covered: number) =>
        `Calendrier d’activité : ${active} jour${active > 1 ? 's' : ''} actif${active > 1 ? 's' : ''} sur ${covered}`,
      count: (count: number) => `${count.toLocaleString('fr-FR')} passage${count > 1 ? 's' : ''}`,
      silence: (days: number, from: string, to: string) =>
        `${days} jours sans un passage, du ${from} au ${to}. on ne juge pas.`,
      none: 'Aucun passage enregistré.',
    },
    creations: {
      active: 'Jours avec du neuf',
      calendar: (since: string) => `TAMPON DATEUR · LES FICHES CRÉÉES DEPUIS LE ${since.toUpperCase()}`,
      calendarLabel: (active: number, covered: number) =>
        `Calendrier des fiches créées : ${active} jour${active > 1 ? 's' : ''} avec du neuf sur ${covered}`,
      count: (count: number) =>
        count > 1 ? `${count.toLocaleString('fr-FR')} nouvelles fiches` : `${count} nouvelle fiche`,
      silence: (days: number, from: string, to: string) =>
        `${days} jours sans une nouvelle fiche, du ${from} au ${to}. on ne juge pas.`,
      none: 'Aucune fiche datée.',
    },
  },
  calendarDay: (date: string, counted: string) => `${date} : ${counted}`,
  legendLess: 'rien',
  legendMore: 'beaucoup',
  noRecords: 'Pas encore de record : rien de tamponné.',
  thousands: (count: string) => `${count} k`,
  noValue: '·',
  inventory: 'Inventaire par tiroir',
  drawer: 'TIROIR',
  notes: 'FICHES',
  words: 'MOTS',
  wordsPerNote: 'MOTS/FICHE',
  outsideDrawers: 'Hors tiroir',
  longest: (label: string, times: string) => `${label} écrit ${times} fois plus long que la moyenne par fiche.`,
  hubs: 'Les plus citées',
  hubsCaption: 'nombre de fiches qui renvoient vers elles',
  noHubs: 'Aucune fiche ne renvoie à une autre.',
  linksState: 'ÉTAT DES LIENS',
  linksPerNote: 'Liens par fiche',
  orphansShare: 'Orphelines',
  unreferencedShare: 'Sans renvoi',
  toWrite: 'Fiches à créer',
  share: (count: number, total: number) =>
    `${count.toLocaleString('fr-FR')} (${total === 0 ? 0 : Math.round((count / total) * 100)} %)`,
  records: 'RECORDS',
  busiestMonth: 'Mois le plus chargé',
  quietestMonth: 'Mois le plus calme',
  busiestDay: 'Meilleur jour',
  orphans: (count: number) => `ORPHELINES · ${count}`,
  orphansCaption: 'ni renvoi reçu, ni lien vers une fiche existante',
  unreferenced: (count: number) => `SANS RENVOI · ${count}`,
  unreferencedCaption: 'personne ne les cite, quels que soient leurs liens',
  more: (count: number) => `et ${count} autre${count > 1 ? 's' : ''}`,
  none: 'Aucune.',
  unresolved: 'FICHES À CRÉER',
  unresolvedCaption: 'des liens y mènent, la fiche n’existe pas',
  asked: (count: number) => `demandée par ${count} fiche${count > 1 ? 's' : ''}`,
  noUnresolved: 'Aucun lien ne mène dans le vide.',
  dailies: 'DAILIES TENUES',
  month: 'Mois',
  dailiesCount: 'Dailies',
  noDailies: 'Aucune daily trouvée.',
};
