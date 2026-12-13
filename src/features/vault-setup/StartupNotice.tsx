import { defaultConfigPath } from '@/settings/settings';
import { getMessages } from '@/shared/i18n/server';
import { getStartupError } from '@/vault-index/index-service';

/**
 * What every page shows while the config names a vault but its index is not ready (ADR 0023): why
 * the app could not start and which file to fix, such as a config that is not JSON; or, with no
 * error, that the index is still being built, as after the vault dialog, seen from another tab.
 */
export async function StartupNotice() {
  const messages = await getMessages();
  const error = getStartupError();
  return (
    <main className="mx-auto flex max-w-page flex-col gap-7.5 px-gutter pt-7 pb-16">
      <section className="card relative px-5.5 py-5">
        {error === null ? (
          <p role="status">{messages.vaultSetup.starting}</p>
        ) : (
          <>
            <h1 className="my-[0.67em] font-grotesk text-[2em] font-bold">{messages.setup.title}</h1>
            <p className="my-4">{messages.setup.body(defaultConfigPath())}</p>
            <pre className="mt-3 font-code text-13 whitespace-pre-wrap text-stamp">{error}</pre>
          </>
        )}
      </section>
    </main>
  );
}
