import type { capture as french } from '../fr/capture';

export const capture: typeof french = {
  label: 'NEW CARD · INTO THE CAPTURE FOLDER',
  dialog: 'New card',
  title: 'Title',
  text: 'Text',
  file: 'File it',
  cancel: 'Cancel',
  filed: 'Card filed:',
  exists: 'A card already goes by that name. Change the title.',
  invalidTitle: "That title doesn't make a usable card name.",
  failed: "The card couldn't be filed.",
};
