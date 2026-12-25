import type { settings as french } from '../fr/settings';

export const settings: typeof french = {
  title: 'Settings',
  subtitle: 'What the drawer knows about your vault. It all ends up in config.json.',
  sections: {
    projects: 'Projects',
    archivist: 'The assistant',
    vault: 'The vault',
    cabinet: 'The cabinet',
    plugins: 'Plugins',
    marketplace: 'Plugin marketplace',
    tabs: 'The tabs',
  },
  pages: { label: 'Parts of the settings', general: 'General', plugins: 'Plugins', advanced: 'Advanced' },
  summaries: {
    projects: 'folders, task templates, columns, pinned tabs',
    archivist: 'who answers, in what tone, with which model',
    vault: 'name on the plate, language, dates, captures, daily notes',
    cabinet: 'drawers and shelves',
    tabs: 'their order, and the ones you hide',
  },
  tabs: {
    label: 'Header tabs',
    hint: 'Line the tabs up the way you like, and untick the ones in the way. A hidden tab still opens from its address, and the settings keep their button in the header no matter what.',
    move: (label: string) => `Move ${label}`,
    moveHint: 'Drag the handle, or use the up and down arrows to move the tab.',
    moved: (label: string, position: number) => `${label} now sits at position ${position}`,
    shown: 'Shown',
    show: (label: string) => `Show ${label} in the header`,
    kinds: { section: 'section', pinned: 'pinned folder', plugin: 'plugin' },
  },
  plugins: {
    none: (folder: string) =>
      `No plugins yet. Pick one at the marketplace just below, or drop its folder in ${folder} by hand.`,
    trust:
      'A plugin brings a little something extra to Kasten. It only gets into the folder you pick for it, but it can send what it reads there elsewhere: only activate the ones you trust.',
    version: (version: string) => `v${version}`,
    states: { active: 'Active', inactive: 'Inactive', refused: 'Refused' },
    reasons: {
      'invalid-manifest': 'Its manifest.json is missing or does not read.',
      'id-mismatch': 'The id in its manifest is not the name of its folder.',
      'unknown-api-version': 'It speaks a version of the API this Kasten does not know.',
      changed: 'Its files changed since you activated it: I stop serving it until you accept them.',
      missing: 'Its folder is gone from the plugins: I no longer serve it. Deactivate it to remove its tab.',
      unhashable: 'Its folder holds a symbolic link or a file I cannot read: I cannot pin its files.',
    },
    activate: 'Activate',
    deactivate: 'Deactivate',
    acceptFiles: 'Accept these files',
    tabLabel: { label: 'Tab name', hint: 'What the header shows.' },
    folder: {
      label: 'Folder',
      hint: 'The one vault folder the plugin reads and changes. E.g. Job search/Offers.',
    },
  },
  marketplace: {
    hint: 'Plugins read through one by one before they land here. Once one is installed, activate it just above to put it to work.',
    open: 'Open the registry',
    loading: 'Opening the registry…',
    unreachable: (registry: string) =>
      `I can’t reach the registry (${registry}). Plugins already installed keep running.`,
    unreadable: (registry: string) => `The registry’s index (${registry}) doesn’t read: I install nothing from it.`,
    empty: 'The registry lists no plugin yet.',
    by: (author: string) => `by ${author}`,
    source: 'Source code',
    states: {
      available: 'Available',
      installed: 'Installed',
      update: 'Update',
      'by-hand': 'Put by hand',
      withdrawn: 'Withdrawn',
      'needs-newer-kasten': 'Kasten too old',
    },
    updateFrom: (installed: string, listed: string) => `v${installed} installed, v${listed} read through and ready.`,
    needsNewerKasten: (listed: string, installed: string | null) =>
      installed
        ? `v${listed} speaks a newer API than this Kasten: v${installed} keeps running here, update Kasten to move on.`
        : `v${listed} speaks a newer API than this Kasten: update Kasten to install it.`,
    byHand: 'A folder by this name is already there, put or touched by hand: I leave it be.',
    withdrawn: 'The registry no longer lists it. It still runs, but no update will come.',
    install: 'Install',
    update: 'Update',
    remove: 'Remove',
    working: 'One moment…',
    refusals: {
      'not-in-registry': 'The registry no longer lists it: reload the page.',
      unreachable: 'I couldn’t download its files. Nothing was written.',
      unreadable: 'The registry’s index no longer reads. Nothing was written.',
      'unreadable-archive': 'Its archive doesn’t read as a plugin archive. Nothing was written.',
      'hash-mismatch': 'Its files aren’t the ones the registry pinned. Nothing was written.',
      'needs-newer-kasten':
        'This plugin speaks a newer API than this Kasten: update Kasten to install it. Nothing was written.',
      'manifest-mismatch': 'Its manifest doesn’t match what the registry lists. Nothing was written.',
      'not-installed-here': 'That folder isn’t the one I installed: I leave it be.',
      active: 'It’s still active: deactivate it and save before removing it.',
      'write-failed': 'The disk refused to write its folder (rights, space). The installed folder stays as it was.',
      failed: 'Something jammed on my side. Reload the page to see where the plugin stands.',
    },
  },
  advancedHint: 'The cabinet’s foundations. Handle with gloves.',
  dateFormatNotes: {
    chosen: (example: string) => `December 24, 2026 is written ${example}.`,
    found: (format: string, example: string) => `Read in your notes: ${format}, as in ${example}.`,
    none: (format: string, example: string) => `No date in your notes, so I go with ${format}, as in ${example}.`,
  },
  fields: {
    'projects.folder': {
      label: 'Projects folder',
      hint: 'The folder whose every subfolder is a project. E.g. Work/Projects. Empty: I take the shallowest Projects or Projets folder of the vault.',
    },
    'projects.columns': {
      label: 'Board columns',
      hint: 'The columns of every board, one per line, left to right, ten at most. A project note with its own columns property keeps them. Empty: To do, In progress, Done, in the vault’s language.',
    },
    'projects.template': {
      label: 'General template',
      hint: 'The note every new task starts from, as a path in the vault. E.g. Templates/Task. Empty: the “Task template” note at the root of the projects folder, if there is one (“Modèle de tâche” in a French vault).',
    },
    'projects.templateMode': {
      label: 'Task templates',
      hint: 'One template: every task starts from the general one, and templates linked from project notes sit out. General + project: a template linked from a project note tops up the general one and wins.',
    },
    'projects.tasksFolder': {
      label: 'Tasks folder',
      hint: 'The subfolder of each project where tasks created from the board land. E.g. Tasks. Empty: Tasks or Tâches, after the vault’s language. “/”: straight into the project folder.',
    },
    'projects.timeline.start': {
      label: 'Start property (timeline)',
      hint: 'The date property that places a task’s start on the timeline. E.g. begins. Empty: start.',
    },
    'projects.timeline.end': {
      label: 'Due property (timeline)',
      hint: 'The date property that places a task’s deadline on the timeline. E.g. deadline. Empty: due.',
    },
    'archivist.defaultMode': {
      label: 'Default mode',
      hint: 'Who answers when you ask without picking. Search only shows the notes found, with no written answer.',
    },
    'archivist.instructions': {
      label: 'Instructions',
      hint: 'Added to every question, whatever the mode. E.g. “Keep it to three sentences, no jargon.” Empty: the assistant does it its own way.',
    },
    'archivist.claude.model': {
      label: 'Claude model',
      hint: 'The model that writes the answers in Claude mode. E.g. opus. Empty: sonnet.',
    },
    'archivist.local.model': {
      label: 'Local model name',
      hint: 'The model’s name as your local server knows it. E.g. qwen3:8b for Ollama. Empty: fine for a server that serves a single model.',
    },
    'archivist.local.options': {
      label: 'Local model options',
      hint: 'Fields added to every request to the local model, as a JSON object. E.g. { "reasoning_effort": "none" } so a thinking model answers straight away. Empty: nothing extra.',
    },
    owner: {
      label: 'Owner',
      hint: 'Your name, engraved on the plate at the top of the site, after KASTEN. E.g. Sam. Empty: the plate just says KASTEN.',
    },
    locale: {
      label: 'Vault language',
      hint: 'The language of the vault’s file names: month names in daily note paths, default folders. Not the site’s. E.g. fr. Empty: en.',
    },
    dateFormat: {
      label: 'Date format',
      hint: 'How your notes write a date in their properties, in date tokens. The timeline reads them that way, and a new date is written that way; YYYY-MM-DD is understood no matter what. E.g. DD/MM/YYYY. Empty: I work it out from your notes.',
    },
    captureFolder: {
      label: 'Captures folder',
      hint: 'Where captures and the assistant’s drafts you file land. E.g. Inbox. Empty: Obsidian’s folder for new notes.',
    },
    captureTemplate: {
      label: 'Capture template',
      hint: 'The note every capture starts from, as a path in the vault; {{title}}, {{date}} and {{time}} get filled in. E.g. Templates/Capture. Empty: a blank page.',
    },
    'daily.folder': {
      label: 'Daily notes folder',
      hint: 'Where your daily notes live. E.g. Journal. Empty: the one set in Obsidian.',
    },
    'daily.pathFormat': {
      label: 'Daily notes format',
      hint: 'A daily note’s path in the daily notes folder, in date tokens. E.g. YYYY/MMMM/YYYY-MM-DD gives 2026/December/2026-12-13. Empty: Obsidian’s format.',
    },
    exclude: {
      label: 'Exclusions',
      hint: 'Notes the drawer pretends not to see, one pattern per line. E.g. Archive/** hides the whole Archive folder. Empty: only templates stay out, as always.',
    },
    activity: {
      label: 'Activity source',
      hint: 'Where the drawer reads when you worked, for the date stamp and the stats. Automatic: the git history if the vault has one, else the file dates.',
    },
    vaultDir: {
      label: 'Vault folder',
      hint: 'Your Obsidian vault’s folder, absolute or relative to the config file. E.g. ../My vault. Another vault needs Kasten to restart.',
    },
  },
  modes: { search: 'Search only', local: 'Local model', claude: 'Claude' },
  templateModes: { merged: 'General template + one per project', single: 'One template for every task' },
  activities: { auto: 'Automatic', git: 'Git history', mtime: 'File dates' },
  lists: {
    'projects.pinned': {
      label: 'Pinned tabs',
      hint: 'A folder of the vault, wherever it sits, that earns its own tab in the header: a drawer of just that folder. E.g. Reading/To read. To track offers, clients or anything that needs chasing, activate the Tracking plugin on the folder instead (README, Plugins).',
      add: '+ pin a folder',
      item: (position: number) => `Tab ${position}`,
    },
    drawers: {
      label: 'Drawers',
      hint: 'Each drawer holds a folder, with a letter to open it from the keyboard. E.g. Reading, folder Notes/Reading, letter r.',
      add: '+ a drawer',
      item: (position: number) => `Drawer ${position}`,
    },
    shelves: {
      label: 'Shelves',
      hint: 'A folder to keep an eye on from the home page. With a date format, a note whose name starts with a past date is flagged. E.g. To publish, in YYYY-MM-DD.',
      add: '+ a shelf',
      item: (position: number) => `Shelf ${position}`,
    },
    moveUp: (name: string) => `Move ${name} up`,
    moveDown: (name: string) => `Move ${name} down`,
    remove: (name: string) => `Remove ${name}`,
  },
  item: {
    label: 'Shown name',
    folder: 'Folder in the vault',
    key: 'Keyboard letter',
    dateFormat: 'Date format at the start of names',
    dateFormatHint:
      'The format of the date at the start of note names, in date tokens. E.g. YYYY-MM-DD for “2026-12-24 Review”. Empty: no date tracked.',
    folderHint: 'Path from the root of the vault, capitals included. E.g. Notes/Reading.',
    keyHint: 'One letter to open this drawer from the keyboard. E.g. r.',
  },
  autoDrawers: {
    label: 'Automatic drawers',
    hint: 'One drawer per folder at the root of the vault, letters included. Untick to pick your own, and their order.',
  },
  lockedTitle: 'Changed by hand',
  lockedHint: (path: string) => `These run a command or send the vault elsewhere: they only change in ${path}.`,
  notSet: 'not set',
  saved: 'Filed. The drawer already knows.',
  savedForRestart: 'Filed. Restart Kasten for it to take effect.',
  conflict:
    'config.json changed on disk since you opened this page. Nothing was saved: reload to start again from what it holds.',
  invalid: 'Some settings don’t pass: see the flagged fields.',
  locked: (key: string) => `${key} only changes by hand, in the file.`,
  failed: 'Saving failed. Your changes are still here.',
  notJson: 'Not a JSON object: fix it, or empty the field, to save.',
  restartNeeded: 'These settings take effect at Kasten’s next start: the vault changed, or the app could not start.',
  unreadable: 'The config file cannot be read, so this page cannot show it:',
};
