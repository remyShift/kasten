export const note = {
  pathLabel: 'Chemin de la fiche',
  meta: (words: number, date: string) => `${words.toLocaleString('fr-FR')} mots · modifiée le ${date}`,
  openInObsidian: 'Ouvrir dans Obsidian ↗',
  backlinks: (count: number) =>
    count === 0 ? 'RENVOIS' : `RENVOIS · ${count} fiche${count > 1 ? 's' : ''} citent celle-ci`,
  noBacklinks: 'Personne ne cite cette fiche. Pas encore.',
  outgoing: 'CETTE FICHE RENVOIE À',
  unresolved: 'LIENS VERS DES FICHES ABSENTES',
  missingLink: "Cette fiche n'existe pas (encore)",
  neighbours: 'VOISINES SANS RENVOI',
  neighboursHint: 'Elles parlent de la même chose, mais aucun lien ne les relie.',
  neighboursLoading: 'Je fouille…',
  noNeighbours: 'Aucune voisine trouvée.',
  notFound: "Cette fiche n'est pas dans le tiroir.",
  seeOnCorkboard: 'Voir dans le graphe',
  dataview: {
    label: 'Requête Dataview',
    stamp: 'DATAVIEW',
    explain:
      'Ce bloc, c’est le plugin Dataview d’Obsidian qui le calcule. Le tiroir lit tes fiches, il ne fait pas tourner leurs requêtes : le résultat se lit dans Obsidian.',
    showQuery: 'Voir la requête',
    openInObsidian: 'Ouvrir dans Obsidian ↗',
  },
};

export const checkboxes = {
  conflict:
    "La fiche a changé sur le disque depuis que tu l'as ouverte. Rien n'a été coché : recharge-la, puis recommence.",
  deleted: "La fiche a été supprimée du disque. Rien n'a été coché.",
  failed: "Impossible de cocher cette case d'ici. Rien n'a été écrit : ouvre la fiche dans Obsidian.",
  reload: 'Recharger',
};
