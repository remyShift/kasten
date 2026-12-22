import type { SharedMessages } from '@/shared/i18n/shared-messages';

interface Hub {
  path: string;
  title: string;
  count: number;
  href: string;
  color: string;
  key: string;
}

export function HubsCard({ hubs, messages }: { hubs: Hub[]; messages: SharedMessages }) {
  return (
    <section className="card relative flex flex-col px-5.5 py-5">
      <div className="eyebrow">{messages.desk.mostCited}</div>
      <ol className="mt-3 flex flex-1 flex-col justify-between gap-2">
        {hubs.map((h) => (
          <li key={h.path} className="flex items-baseline gap-2.5 border-b border-dotted border-line pb-1.75 text-15">
            <b style={{ color: h.color }}>{h.key}</b>
            <a href={h.href} className="flex-1">
              {h.title}
            </a>
            <span className="text-13 text-muted">{messages.desk.citations(h.count)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
