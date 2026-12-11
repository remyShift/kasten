import type { ArchivistSettings } from '@/settings/settings';
import type { ArchivistMode } from '@/settings/user-config';

/** The modes the user can pick: search needs nothing, a model needs its config block. */
export function availableModes(settings: ArchivistSettings): ArchivistMode[] {
  return (['search', 'local', 'claude'] as const).filter((mode) => mode === 'search' || settings[mode] !== null);
}
