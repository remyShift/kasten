import type { VaultSettings } from '@/settings/settings';
import { noteFileName } from './note-name';
import { readTemplate, renderTemplate, withTemplate } from './templates';
import { InvalidNotePathError, type VaultAccess } from './vault-access';

export type CaptureSettings = Pick<VaultSettings, 'locale' | 'captureFolder' | 'captureTemplate' | 'templateFormats'>;

export interface CaptureAuthoring {
  vault: Pick<VaultAccess, 'readNote' | 'createNote'>;
  settings: CaptureSettings;
}

/** Files a Capture (or an accepted Draft) into the Capture folder, after the capture template if there is one. */
export async function captureNote(
  { vault, settings }: CaptureAuthoring,
  capture: { title: string; text: string },
  now: Date,
): Promise<string> {
  const fileName = noteFileName(capture.title);
  if (!fileName) throw new InvalidNotePathError(capture.title);
  const template = await readTemplate(vault, settings.captureTemplate);
  const title = fileName.replace(/\.md$/, '');
  const rendered = template
    ? renderTemplate(template, { title, now, locale: settings.locale, formats: settings.templateFormats })
    : null;
  const path = settings.captureFolder ? `${settings.captureFolder}/${fileName}` : fileName;
  return vault.createNote(path, withTemplate(rendered, capture.text));
}
