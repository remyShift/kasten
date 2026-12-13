import { defaultConfigPath } from '@/settings/settings';
import { getMessages } from '@/shared/i18n/server';
import { getStartupError } from '@/vault-index/index-service';

/**
 * What every page shows in its place when the app could not start for a reason the vault dialog
 * cannot fix, such as a config file that is not JSON (ADR 0022): the file to fix, and why.
 */
export async function StartupFailure() {
  const messages = await getMessages();
  const error = getStartupError();
  return (
    <main className="mx-auto flex max-w-page flex-col gap-7.5 px-gutter pt-7 pb-16">
      <section className="card relative px-5.5 py-5">
        <h1 className="my-[0.67em] font-grotesk text-[2em] font-bold">{messages.setup.title}</h1>
        <p className="my-4">{messages.setup.body(defaultConfigPath())}</p>
        {error && <pre className="mt-3 font-code text-13 whitespace-pre-wrap text-stamp">{error}</pre>}
      </section>
    </main>
  );
}
