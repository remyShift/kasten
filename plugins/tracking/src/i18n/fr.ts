/** The plugin's own strings (ADR 0031): a plugin does not share Kasten's dictionaries. */
export const fr = {
  locale: 'fr',
  dates: {
    day: 'D MMMM',
    fullDay: 'D MMMM YYYY',
    weekday: 'dddd D MMMM',
    fullWeekday: 'dddd D MMMM YYYY',
  },
  pinned: {
    folder: (folder: string) => `DOSSIER · ${folder}`,
    tasks: (count: number) => `${count} tâche${count > 1 ? 's' : ''}`,
    projectNote: 'Fiche du projet',
    countsLabel: 'Tâches par statut',
    viewsLabel: 'Vues',
    views: { arrivals: 'Par jour d’arrivée', history: 'Historique', followUps: 'À relancer' },
    noTasks: 'Aucune tâche ici : aucune fiche de ce dossier n’a de propriété status.',
    withoutStatus: (count: number) =>
      count > 1 ? `${count} fiches sans statut, laissées de côté` : '1 fiche sans statut, laissée de côté',
    withoutStatusHint:
      'Je ne suis que les fiches qui ont une propriété status, un texte ou un nombre. Ajoute-la dans Obsidian à celles que tu veux voir ici.',
    missingTitle: 'Rien à suivre ici… pour l’instant.',
    missing: (folder: string) =>
      `Le dossier ${folder} n’a encore aucune fiche. Crée-le dans le vault, puis mets-y une fiche par tâche avec une propriété status :`,
    missingColumns: (note: string, columns: string[]) =>
      `Les colonnes, dans l’ordre, se règlent dans ${note} avec une propriété columns ; sans elle : ${columns.join(', ')}.`,
    filtersLabel: 'Filtres',
    statusFilter: 'Statut',
    allStatuses: 'Tous',
    propertyFilter: 'Propriété',
    noProperty: 'Aucune',
    valueFilter: 'Valeur',
    allValues: 'Toutes',
    shown: (count: number, total: number) =>
      count === total ? `${total} tâche${total > 1 ? 's' : ''}` : `${count} sur ${total}`,
    noMatch: 'Rien ne passe ces filtres. Desserre un peu.',
    arrivals: (count: number) => `${count} arrivée${count > 1 ? 's' : ''}`,
    undated: 'daté par la dernière modification de la fiche : le statut a changé hors de Kasten',
    undatedArrival: 'arrivée datée par la dernière modification de la fiche, faute d’historique',
    field: (name: string) => `${name} :`,
    details: (title: string) => `Détails de ${title}`,
    historyEntry: (status: string, day: string) => `${status} le ${day}`,
    rule: (status: string, days: number) => `« ${status} » : relance au bout de ${days} jour${days > 1 ? 's' : ''}`,
    noFollowUps: 'Personne à relancer aujourd’hui. Savoure.',
    waiting: (days: number, status: string) => `${days} jour${days > 1 ? 's' : ''} en « ${status} »`,
    since: (date: string) => `depuis le ${date}`,
    statusOf: (title: string) => `Statut de ${title}`,
    conflict: (status: string) =>
      status
        ? `Le statut a changé entre-temps (dans Obsidian ?) : c’est maintenant « ${status} ». Rien n’a été écrasé, rechoisis si besoin.`
        : 'Cette fiche n’a plus de statut. Rien n’a été écrasé.',
    gone: 'Cette fiche n’est plus sur le disque.',
    failed: 'Le statut n’a pas pu être changé.',
  },
  plugin: {
    unreachable: 'Kasten ne répond pas. Recharge l’onglet.',
  },
};

export type Messages = typeof fr;
