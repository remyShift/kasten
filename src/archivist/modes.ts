import type { ArchivistSettings } from '@/settings/settings';
import type { ArchivistMode } from '@/settings/user-config';

export function availableModes(settings: ArchivistSettings): ArchivistMode[] {
  return (['search', 'local', 'claude'] as const).filter((mode) => mode === 'search' || settings[mode] !== null);
}
