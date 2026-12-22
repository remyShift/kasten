import type { editor as french } from '../fr/editor';

export const editor: typeof french = {
  edit: 'Edit',
  loading: 'Opening…',
  label: 'Card markdown',
  save: 'Save',
  saving: 'Saving…',
  cancel: 'Cancel',
  shortcut: '⌘S to save',
  conflict:
    'The card changed on disk while you were writing. Nothing was saved: reload it, or copy your text to redo your change.',
  reload: 'Reload',
  copy: 'Copy my text',
  copied: 'Text copied.',
  deleted: 'The card was deleted from disk. Nothing was saved: copy your text before you leave.',
  failed: 'Saving failed. Your text is still here.',
  loadFailed: "Couldn't open the card for editing.",
  notText: "This card isn't UTF-8 text: editing it here would damage it. Open it in Obsidian.",
};
