import { getMessages } from '@/shared/i18n/server';

export async function OrphansCard({ orphans, captured }: { orphans: number; captured: number | null }) {
  const t = await getMessages();
  return (
    <section className="card relative px-5.5 py-5">
      <div className="eyebrow">{t.desk.toFile}</div>
      <div className="stamp mt-4 -rotate-5 border-3 px-3.5 py-1.5 text-28 tracking-wider">
        {t.desk.orphansStamp(orphans)}
      </div>
      <p className="mt-3.5 text-15 leading-normal">{t.desk.orphansText(orphans)}</p>
      {captured !== null && captured > 0 && <div className="eyebrow">{t.desk.captured(captured)}</div>}
    </section>
  );
}
