export const drawer = {
  drawersLabel: 'Tiroirs',
  pathLabel: 'Chemin de la fiche',
  root: 'Tout le vault',
  subfolders: 'SOUS-DOSSIERS',
  notes: (count: number) => `${count} fiche${count > 1 ? 's' : ''}`,
  empty: 'Aucune fiche directement ici.',
  notFound: "Ce dossier n'est pas dans le tiroir.",
};

export const pinned = {
  folder: (folder: string) => `DOSSIER · ${folder}`,
  empty: (folder: string) => `Le dossier ${folder} n’a encore aucune fiche.`,
};
