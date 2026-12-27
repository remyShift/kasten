import { defaultConfigPath } from '@/settings/settings';
import { getMessages } from '@/shared/i18n/server';
import { getStartupError } from '@/vault-index/index-service';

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
