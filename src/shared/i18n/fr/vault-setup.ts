export const setup = {
  title: 'Le tiroir est vide.',
  body: (configPath: string) =>
    `Je n'ai pas pu ouvrir le vault. Vérifie ${configPath} (modèle : config.example.json), puis relance le site. Le détail :`,
};

/** The dialog every page shows while no vault is open (ADR 0023). */
export const vaultSetup = {
  label: 'PREMIÈRE OUVERTURE · LE TIROIR À REMPLIR',
  title: 'Où range-t-on tes fiches ?',
  noConfig: (configPath: string) =>
    `Pas encore de fichier de config : je le crée ici, ${configPath}, dès que tu m'as dit où est ton vault.`,
  noVaultDir: (configPath: string) => `Ton fichier de config (${configPath}) ne dit pas encore où est ton vault.`,
  notFound: (vaultDir: string) => `Le vault noté dans la config est introuvable : ${vaultDir}. Il a déménagé ?`,
  notAFolder: (vaultDir: string) => `La config range le vault dans ${vaultDir}, qui est un fichier, pas un dossier.`,
  field: 'Dossier du vault',
  hint: 'Le chemin complet du dossier que tu ouvres dans Obsidian, celui qui contient .obsidian. ~ vaut pour ton dossier perso.',
  open: 'Ouvrir le tiroir',
  opening: 'Ouverture du tiroir…',
  starting: "Le tiroir s'ouvre : je range les fiches. Recharge la page dans un instant.",
  problems: {
    notAbsolute: 'Il me faut le chemin complet, qui part de / (ou de ~).',
    notFound: 'Rien à cet endroit. Vérifie le chemin, une lettre a peut-être glissé.',
    notAFolder: "C'est un fichier, pas un dossier.",
    notAVault:
      "Ce dossier n'a pas de .obsidian : choisis le dossier du vault lui-même, ou ouvre-le une première fois dans Obsidian.",
    alreadyOpen: 'Un vault est déjà ouvert : je recharge la page.',
    configChanged: "Le fichier de config a changé pendant ce temps. Je l'ai relu : valide à nouveau.",
    invalidConfig: 'Le fichier de config a un autre souci, à corriger à la main :',
    indexFailed: "Le vault est noté dans la config, mais je n'ai pas pu le lire :",
    failed: "Je n'ai pas pu ouvrir ce dossier, la config n'a pas bougé :",
    network: 'Kasten ne répond pas. Il tourne toujours ?',
  },
};
