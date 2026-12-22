import type * as french from '../fr/vault-setup';

export const setup: typeof french.setup = {
  title: 'The drawer is empty.',
  body: (configPath: string) =>
    `I couldn't open the vault. Check ${configPath} (template: config.example.json), then restart the site. The details:`,
};

export const vaultSetup: typeof french.vaultSetup = {
  label: 'FIRST OPENING · AN EMPTY DRAWER',
  title: 'Where do your cards live?',
  noConfig: (configPath: string) =>
    `No config file yet: I'll create it here, ${configPath}, as soon as you tell me where your vault is.`,
  noVaultDir: (configPath: string) => `Your config file (${configPath}) doesn't say where your vault is yet.`,
  notFound: (vaultDir: string) => `The vault the config names is nowhere to be found: ${vaultDir}. Did it move out?`,
  notAFolder: (vaultDir: string) => `The config files the vault under ${vaultDir}, which is a file, not a folder.`,
  field: 'Vault folder',
  hint: 'The full path of the folder you open in Obsidian, the one holding .obsidian. ~ stands for your home folder.',
  open: 'Open the drawer',
  opening: 'Opening the drawer…',
  starting: "The drawer is opening: I'm filing the cards. Reload the page in a moment.",
  problems: {
    notAbsolute: 'I need the full path, starting from / (or ~).',
    notFound: 'Nothing there. Check the path, a letter may have slipped.',
    notAFolder: "That's a file, not a folder.",
    notAVault: 'This folder has no .obsidian: pick the vault folder itself, or open it once in Obsidian first.',
    alreadyOpen: 'A vault is already open: reloading the page.',
    configChanged: 'The config file changed in the meantime. I read it again: confirm once more.',
    invalidConfig: 'The config file has another problem, to fix by hand:',
    indexFailed: "The vault is noted in the config, but I couldn't read it:",
    failed: "I couldn't open this folder, the config is untouched:",
    network: "Kasten isn't answering. Is it still running?",
  },
};
