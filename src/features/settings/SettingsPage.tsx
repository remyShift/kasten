import { connection } from 'next/server';
import { UnreadableConfigError } from '@/settings/config-writer';
import { getMessages } from '@/shared/i18n/server';
import { SettingsForm } from './SettingsForm';
import { settingsFormData, type SettingsFormData } from './settings-data';

/** The settings page: the config file on one sheet (ADR 0018). */
export async function SettingsPage() {
  await connection();
  const copy = (await getMessages()).settings;
  const sheet = await formOrReason();
  return (
    <main className="mx-auto flex max-w-page flex-col gap-7 px-gutter pt-6 pb-16">
      <header className="flex flex-col gap-1.5">
        <h1 className="font-grotesk text-44 leading-none font-bold tracking-tighter">{copy.title}</h1>
        <p className="font-serif text-16 text-muted italic">{copy.subtitle}</p>
      </header>
      {'reason' in sheet ? (
        <section className="card px-5.5 py-5">
          <p>{copy.unreadable}</p>
          <pre className="mt-3 font-code text-13 whitespace-pre-wrap text-stamp">{sheet.reason}</pre>
        </section>
      ) : (
        <SettingsForm {...sheet} />
      )}
    </main>
  );
}

/** The form's data, or why the config file cannot be shown. */
async function formOrReason(): Promise<SettingsFormData | { reason: string }> {
  try {
    return await settingsFormData();
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
    if (error instanceof UnreadableConfigError || missing) return { reason: (error as Error).message };
    throw error;
  }
}
