import type { pluginTab as french } from '../fr/plugin-tab';

export const pluginTab: typeof french = {
  frameTitle: (name: string) => `${name} plugin`,
  notActive: 'This plugin isn’t running. The settings say why.',
  toSettings: 'Open the settings',
  leftPage: 'The plugin wandered off its page, so I took it down. Reload it to put it back.',
  reload: 'Reload',
};
