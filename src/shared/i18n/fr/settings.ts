export const settings = {
  title: 'Les réglages',
  subtitle: 'Ce que le tiroir sait de ton vault. Tout finit dans config.json.',
  sections: {
    projects: 'Côté projets',
    archivist: 'L’archiviste',
    vault: 'Le vault',
    cabinet: 'Le meuble',
    plugins: 'Les plugins',
    marketplace: 'Le marché aux plugins',
    tabs: 'Les onglets',
  },
  /** The page's own tabs, not the header's. */
  pages: { label: 'Parties des réglages', general: 'Général', plugins: 'Plugins', advanced: 'Avancé' },
  summaries: {
    projects: 'dossiers, modèles de tâche, colonnes, onglets épinglés',
    archivist: 'qui répond, sur quel ton, avec quel modèle',
    vault: 'nom sur la plaque, langue, dates, captures, journaliers',
    cabinet: 'tiroirs et étagères',
    tabs: 'leur ordre, et ceux que tu caches',
  },
  tabs: {
    label: 'Onglets de l’en-tête',
    hint: 'Range les onglets dans l’ordre qui te va, et décoche ceux qui encombrent. Un onglet masqué reste ouvrable par son adresse, et les réglages gardent leur bouton dans l’en-tête quoi qu’il arrive.',
    move: (label: string) => `Déplacer ${label}`,
    moveHint: 'Glisse la poignée, ou flèches haut et bas pour déplacer l’onglet.',
    moved: (label: string, position: number) => `${label} en position ${position}`,
    shown: 'Affiché',
    show: (label: string) => `Afficher ${label} dans l’en-tête`,
    kinds: { section: 'rubrique', pinned: 'dossier épinglé', plugin: 'plugin' },
  },
  plugins: {
    none: (folder: string) =>
      `Aucun plugin pour l’instant. Prends-en un au marché juste en dessous, ou pose son dossier à la main dans ${folder}.`,
    trust:
      'Un plugin apporte quelque chose en plus à Kasten. Il n’a accès qu’au dossier que tu lui choisis, mais il peut envoyer ailleurs ce qu’il y lit : n’active que ceux en qui tu as confiance.',
    version: (version: string) => `v${version}`,
    states: { active: 'Actif', inactive: 'Inactif', refused: 'Refusé' },
    reasons: {
      'invalid-manifest': 'Son manifest.json manque ou ne se lit pas.',
      'id-mismatch': 'L’id de son manifest n’est pas le nom de son dossier.',
      'unknown-api-version': 'Il parle une version de l’API que ce Kasten ne connaît pas.',
      changed:
        'Ses fichiers ont changé depuis que tu l’as activé : je ne le sers plus tant que tu ne les acceptes pas.',
      missing: 'Son dossier a disparu des plugins : je ne le sers plus. Désactive-le pour retirer son onglet.',
      unhashable:
        'Son dossier contient un lien symbolique ou un fichier que je ne peux pas lire : je ne peux pas figer ses fichiers.',
    },
    activate: 'Activer',
    deactivate: 'Désactiver',
    acceptFiles: 'Accepter ces fichiers',
    tabLabel: { label: 'Nom de l’onglet', hint: 'Ce qui s’affiche dans l’en-tête.' },
    folder: {
      label: 'Dossier',
      hint: 'Le seul dossier du vault que le plugin lit et modifie. Ex. : Candidatures/Offres.',
    },
  },
  marketplace: {
    hint: 'Des plugins relus un par un avant d’arriver ici. Une fois installé, active-le juste au-dessus pour t’en servir.',
    open: 'Ouvrir le registre',
    loading: 'J’ouvre le registre…',
    unreachable: (registry: string) =>
      `Impossible de joindre le registre (${registry}). Les plugins déjà installés tournent toujours.`,
    unreadable: (registry: string) =>
      `L’index du registre (${registry}) ne se lit pas : je n’installe rien d’après lui.`,
    empty: 'Le registre ne liste encore aucun plugin.',
    by: (author: string) => `par ${author}`,
    source: 'Code source',
    states: {
      available: 'Disponible',
      installed: 'Installé',
      update: 'Mise à jour',
      'by-hand': 'Posé à la main',
      withdrawn: 'Retiré',
      'needs-newer-kasten': 'Kasten trop ancien',
    },
    updateFrom: (installed: string, listed: string) => `v${installed} installée, v${listed} relue et prête.`,
    needsNewerKasten: (listed: string, installed: string | null) =>
      installed
        ? `La v${listed} parle une API plus récente que ce Kasten : la v${installed} installée continue de tourner, mets Kasten à jour pour passer à la suivante.`
        : `La v${listed} parle une API plus récente que ce Kasten : mets Kasten à jour pour l’installer.`,
    byHand: 'Un dossier de ce nom est déjà là, posé ou retouché à la main : je n’y touche pas.',
    withdrawn: 'Le registre ne le liste plus. Il tourne toujours, mais plus aucune mise à jour ne viendra.',
    install: 'Installer',
    update: 'Mettre à jour',
    remove: 'Retirer',
    working: 'Un instant…',
    refusals: {
      'not-in-registry': 'Le registre ne le liste plus : recharge la page.',
      unreachable: 'Impossible de télécharger ses fichiers. Rien n’a été écrit.',
      unreadable: 'L’index du registre ne se lit plus. Rien n’a été écrit.',
      'unreadable-archive': 'Son archive ne se lit pas comme une archive de plugin. Rien n’a été écrit.',
      'hash-mismatch': 'Ses fichiers ne sont pas ceux que le registre a figés. Rien n’a été écrit.',
      'needs-newer-kasten':
        'Ce plugin parle une version de l’API plus récente que ce Kasten : mets Kasten à jour pour l’installer. Rien n’a été écrit.',
      'manifest-mismatch': 'Son manifest ne correspond pas à ce que liste le registre. Rien n’a été écrit.',
      'not-installed-here': 'Ce dossier n’est pas celui que j’ai installé : je n’y touche pas.',
      active: 'Il est encore actif : désactive-le et enregistre avant de le retirer.',
      'write-failed':
        'Le disque a refusé l’écriture de son dossier (droits, place). Le dossier installé reste tel quel.',
      failed: 'Quelque chose a coincé de mon côté. Recharge la page pour voir où en est le plugin.',
    },
  },
  advancedHint: 'Les fondations du meuble. À manier avec des gants.',
  /** Under the field of the date format: what the value comes to. */
  dateFormatNotes: {
    chosen: (example: string) => `Le 24 décembre 2026 s’écrit ${example}.`,
    found: (format: string, example: string) => `Lu dans tes fiches : ${format}, comme ${example}.`,
    none: (format: string, example: string) =>
      `Aucune date dans tes fiches, je pars donc sur ${format}, comme ${example}.`,
  },
  fields: {
    'projects.folder': {
      label: 'Dossier des projets',
      hint: 'Le dossier dont chaque sous-dossier est un projet. Ex. : Travail/Projets. Vide : je prends le dossier Projets ou Projects le moins profond du vault.',
    },
    'projects.columns': {
      label: 'Colonnes des boards',
      hint: 'Les colonnes de chaque board, une par ligne, de gauche à droite, dix au plus. Une fiche projet avec sa propriété columns garde les siennes. Vide : À faire, En cours, Fait, dans la langue du vault.',
    },
    'projects.template': {
      label: 'Modèle général',
      hint: 'La fiche dont part chaque nouvelle tâche, chemin dans le vault. Ex. : Modèles/Tâche. Vide : la fiche « Modèle de tâche » à la racine du dossier des projets, si elle existe (« Task template » dans un vault en anglais).',
    },
    'projects.templateMode': {
      label: 'Modèles de tâche',
      hint: 'Un seul modèle : chaque tâche part du modèle général, les modèles liés par les projets sont ignorés. Général + projet : le modèle lié dans une fiche projet complète le général et l’emporte.',
    },
    'projects.tasksFolder': {
      label: 'Dossier des tâches',
      hint: 'Le sous-dossier de chaque projet où atterrissent les tâches créées depuis le board. Ex. : Tâches. Vide : Tâches ou Tasks selon la langue du vault. « / » : à même le dossier du projet.',
    },
    'projects.timeline.start': {
      label: 'Propriété de début (frise)',
      hint: 'La propriété de date qui pose le début d’une tâche sur la frise. Ex. : début. Vide : start.',
    },
    'projects.timeline.end': {
      label: 'Propriété d’échéance (frise)',
      hint: 'La propriété de date qui pose l’échéance d’une tâche sur la frise. Ex. : échéance. Vide : due.',
    },
    'archivist.defaultMode': {
      label: 'Mode par défaut',
      hint: 'Qui répond quand tu poses une question sans choisir. Recherche seule montre les fiches trouvées, sans réponse rédigée.',
    },
    'archivist.instructions': {
      label: 'Consignes',
      hint: 'Ajoutées à chaque question, quel que soit le mode. Ex. : « Tutoie-moi, trois phrases max. » Vide : l’archiviste fait à sa sauce.',
    },
    'archivist.claude.model': {
      label: 'Modèle Claude',
      hint: 'Le modèle qui rédige les réponses en mode Claude. Ex. : opus. Vide : sonnet.',
    },
    'archivist.local.model': {
      label: 'Nom du modèle local',
      hint: 'Le nom du modèle tel que ton serveur local le connaît. Ex. : qwen3:8b pour Ollama. Vide : suffit à un serveur qui ne sert qu’un modèle.',
    },
    'archivist.local.options': {
      label: 'Options du modèle local',
      hint: 'Des champs ajoutés à chaque requête au modèle local, en objet JSON. Ex. : { "reasoning_effort": "none" } pour qu’un modèle qui réfléchit réponde direct. Vide : rien de plus.',
    },
    owner: {
      label: 'Propriétaire',
      hint: 'Ton nom, gravé sur la plaque en haut du site, après KASTEN. Ex. : Camille. Vide : la plaque dit juste KASTEN.',
    },
    locale: {
      label: 'Langue du vault',
      hint: 'La langue des noms de fichiers du vault : les mois dans le chemin des journaliers, les dossiers par défaut. Pas celle du site. Ex. : fr. Vide : en.',
    },
    dateFormat: {
      label: 'Format des dates',
      hint: 'Comment tes fiches écrivent une date dans leurs propriétés, en tokens de date. La frise les lit comme ça, et une nouvelle date s’écrit comme ça ; YYYY-MM-DD est compris quoi qu’il arrive. Ex. : DD/MM/YYYY. Vide : je le déduis de tes fiches.',
    },
    captureFolder: {
      label: 'Dossier des captures',
      hint: 'Où atterrissent les captures et les brouillons de l’archiviste que tu classes. Ex. : Inbox. Vide : le dossier des nouvelles notes d’Obsidian.',
    },
    captureTemplate: {
      label: 'Modèle de capture',
      hint: 'La fiche dont part chaque capture, chemin dans le vault ; {{title}}, {{date}} et {{time}} y sont remplis. Ex. : Modèles/Capture. Vide : page blanche.',
    },
    'daily.folder': {
      label: 'Dossier des journaliers',
      hint: 'Où vivent tes notes quotidiennes. Ex. : Journal. Vide : celui réglé dans Obsidian.',
    },
    'daily.pathFormat': {
      label: 'Format des journaliers',
      hint: 'Le chemin d’une note quotidienne dans le dossier des journaliers, en tokens de date. Ex. : YYYY/MMMM/DD-MM-YYYY donne 2026/décembre/13-12-2026. Vide : le format d’Obsidian.',
    },
    exclude: {
      label: 'Exclusions',
      hint: 'Les fiches que le tiroir fait semblant de ne pas voir, un motif par ligne. Ex. : Archive/** cache tout le dossier Archive. Vide : seuls les modèles restent dehors, comme toujours.',
    },
    activity: {
      label: 'Source de l’activité',
      hint: 'Où le tiroir lit quand tu as travaillé, pour le tampon dateur et les stats. Automatique : l’historique git si le vault en a un, sinon les dates des fichiers.',
    },
    vaultDir: {
      label: 'Dossier du vault',
      hint: 'Le dossier de ton vault Obsidian, absolu ou relatif au fichier de config. Ex. : ../Mon vault. Changer de vault demande de redémarrer Kasten.',
    },
  },
  modes: { search: 'Recherche seule', local: 'Modèle local', claude: 'Claude' },
  templateModes: { merged: 'Modèle général + modèle par projet', single: 'Un seul modèle pour toutes les tâches' },
  activities: { auto: 'Automatique', git: 'Historique git', mtime: 'Dates des fichiers' },
  lists: {
    'projects.pinned': {
      label: 'Onglets épinglés',
      hint: 'Un dossier du vault, où qu’il soit, qui gagne son onglet dans le header : un tiroir de ce seul dossier. Ex. : Lectures/À lire. Pour suivre des candidatures, des clients ou tout ce qui se relance, active plutôt le plugin Tracking sur ce dossier (README, Plugins).',
      add: '+ épingler un dossier',
      item: (position: number) => `Onglet ${position}`,
    },
    drawers: {
      label: 'Tiroirs',
      hint: 'Chaque tiroir range un dossier, avec une lettre pour l’ouvrir au clavier. Ex. : Lectures, dossier Notes/Lectures, lettre l.',
      add: '+ un tiroir',
      item: (position: number) => `Tiroir ${position}`,
    },
    shelves: {
      label: 'Étagères',
      hint: 'Un dossier à garder à l’œil sur le bureau. Avec un format de date, une fiche dont le nom commence par une date passée est signalée. Ex. : À publier, en DD-MM-YYYY.',
      add: '+ une étagère',
      item: (position: number) => `Étagère ${position}`,
    },
    moveUp: (name: string) => `Remonter ${name}`,
    moveDown: (name: string) => `Descendre ${name}`,
    remove: (name: string) => `Retirer ${name}`,
  },
  item: {
    label: 'Nom affiché',
    folder: 'Dossier dans le vault',
    key: 'Lettre du clavier',
    dateFormat: 'Format de date en tête de nom',
    dateFormatHint:
      'Le format de la date en tête des noms de fiches, en tokens de date. Ex. : DD-MM-YYYY pour « 24-12-2026 Bilan ». Vide : pas de date suivie.',
    folderHint: 'Chemin depuis la racine du vault, majuscules comprises. Ex. : Notes/Lectures.',
    keyHint: 'Une lettre pour ouvrir ce tiroir au clavier. Ex. : l.',
  },
  autoDrawers: {
    label: 'Tiroirs automatiques',
    hint: 'Un tiroir par dossier à la racine du vault, lettres comprises. Décoche pour choisir les tiens, et leur ordre.',
  },
  lockedTitle: 'À changer à la main',
  lockedHint: (path: string) =>
    `Ces réglages lancent une commande ou envoient le vault ailleurs : ils ne se changent que dans ${path}.`,
  notSet: 'non défini',
  saved: 'Rangé. Le tiroir en tient déjà compte.',
  savedForRestart: 'Rangé. Redémarre Kasten pour que ça prenne effet.',
  conflict:
    'config.json a changé sur le disque depuis que tu as ouvert la page. Rien n’a été enregistré : recharge pour repartir de ce qu’il contient.',
  invalid: 'Certains réglages ne passent pas : regarde les champs signalés.',
  locked: (key: string) => `${key} ne se change qu’à la main, dans le fichier.`,
  failed: 'L’enregistrement a échoué. Tes changements sont toujours là.',
  notJson: 'Ce n’est pas un objet JSON : corrige-le ou vide le champ pour enregistrer.',
  restartNeeded:
    'Ces réglages ne prendront effet qu’au prochain démarrage de Kasten : le vault a changé, ou l’app n’a pas pu démarrer.',
  unreadable: 'Le fichier de config ne se lit pas, alors la page ne peut pas l’afficher :',
};
