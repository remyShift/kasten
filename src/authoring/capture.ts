import type { VaultSettings } from '@/settings/settings';
import { noteFileName } from './note-name';
import { siteVault } from './site-vault';
import { readTemplate, renderTemplate, withTemplate } from './templates';
import { InvalidNotePathError } from './vault-access';
import { createNote } from './writer';

export type CaptureSettings = Pick<
  VaultSettings,
  'vaultDir' | 'locale' | 'captureFolder' | 'captureTemplate' | 'templateFormats'
>;

/** Files a Capture (or an accepted Draft) into the Capture folder, after the capture template if there is one. */
export async function captureNote(
  settings: CaptureSettings,
  capture: { title: string; text: string },
  now: Date,
): Promise<string> {
  const fileName = noteFileName(capture.title);
  if (!fileName) throw new InvalidNotePathError(capture.title);
  const template = await readTemplate(siteVault(settings.vaultDir), settings.captureTemplate);
  const title = fileName.replace(/\.md$/, '');
  const rendered = template
    ? renderTemplate(template, { title, now, locale: settings.locale, formats: settings.templateFormats })
    : null;
  const path = settings.captureFolder ? `${settings.captureFolder}/${fileName}` : fileName;
  return createNote(settings.vaultDir, path, withTemplate(rendered, capture.text));
}
