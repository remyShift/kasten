import { describe, expect, it } from 'vitest';
import { placeOf, settingsTabOf } from './settings-places';

const at = (...path: (string | number)[]) => placeOf({ path, message: 'Refused' }, ['tracking']);

describe('placeOf', () => {
  it('finds the tab and the section that show a refused key, or what holds it', () => {
    expect(at('owner')).toEqual({ tab: 'general', section: 'vault' });
    expect(at('projects', 'pinned', 0, 'folder')).toEqual({ tab: 'general', section: 'projects' });
    expect(at('shelves', 1, 'dateFormat')).toEqual({ tab: 'general', section: 'cabinet' });
    expect(at('plugins', 'tracking', 'folder')).toEqual({ tab: 'plugins', section: null });
    expect(at('projects', 'timeline', 'start')).toEqual({ tab: 'advanced', section: null });
  });

  it('knows no place for a key without a field, nor for a plugin that is not listed', () => {
    expect(at('futureKey')).toBeNull();
    expect(at('plugins', 'gone', 'folder')).toBeNull();
  });
});

describe('settingsTabOf', () => {
  it('reads the tab an address names, General for anything else', () => {
    expect(settingsTabOf('plugins')).toBe('plugins');
    expect(settingsTabOf('nothing')).toBe('general');
    expect(settingsTabOf(undefined)).toBe('general');
    expect(settingsTabOf(['advanced', 'plugins'])).toBe('general');
  });
});
