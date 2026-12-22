import type { SharedMessages } from '@/shared/i18n/shared-messages';

interface Props {
  orphans: number;
  captured: number | null;
  messages: SharedMessages;
}

export function OrphansCard({ orphans, captured, messages }: Props) {
  return (
    <section className="card relative px-5.5 py-5">
      <div className="eyebrow">{messages.desk.toFile}</div>
      <div className="stamp mt-4 -rotate-5 border-3 px-3.5 py-1.5 text-28 tracking-wider">
        {messages.desk.orphansStamp(orphans)}
      </div>
      <p className="mt-3.5 text-15 leading-normal">{messages.desk.orphansText(orphans)}</p>
      {captured !== null && captured > 0 && <div className="eyebrow">{messages.desk.captured(captured)}</div>}
    </section>
  );
}
