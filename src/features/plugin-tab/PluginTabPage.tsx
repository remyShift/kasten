import Link from 'next/link';
import { getMessages } from '@/shared/i18n/server';
import { PluginFrame } from './PluginFrame';
import { pluginTabData } from './plugin-tab-data';

export async function PluginTabPage({ id }: { id: string }) {
  const [frame, copy] = await Promise.all([pluginTabData(id), getMessages()]);
  return (
    <main className="mx-auto flex max-w-page flex-col gap-6 px-gutter pt-6">
      {frame ? (
        <PluginFrame {...frame} />
      ) : (
        <section className="card flex flex-col items-start gap-3 px-5.5 py-5">
          <p>{copy.pluginTab.notActive}</p>
          <Link href="/settings?tab=plugins" className="btn btn-sm">
            {copy.pluginTab.toSettings}
          </Link>
        </section>
      )}
    </main>
  );
}
