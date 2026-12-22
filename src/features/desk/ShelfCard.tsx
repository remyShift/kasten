import type { SharedMessages } from '@/shared/i18n/shared-messages';

interface Item {
  path: string;
  title: string;
  overdue: boolean;
  href: string;
}

export function ShelfCard({ label, items, messages }: { label: string; items: Item[]; messages: SharedMessages }) {
  const anyOverdue = items.some((i) => i.overdue);
  return (
    <section className="card relative flex flex-col px-5.5 py-5">
      <div className="eyebrow">{label.toUpperCase()}</div>
      {items.length === 0 ? (
        <p className="mt-3.5 text-15 leading-normal">{messages.desk.emptyShelf}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {items.map((i) => (
            <li key={i.path} className="flex items-baseline gap-2.5 border-b border-dotted border-line pb-1.75 text-15">
              <a href={i.href} className={i.overdue ? 'flex-1 text-stamp' : 'flex-1'}>
                {i.title}
              </a>
            </li>
          ))}
        </ul>
      )}
      {anyOverdue && (
        <p className="mt-auto pt-2 font-hand text-23 leading-tight text-accent-text">{messages.desk.overdueNote}</p>
      )}
    </section>
  );
}
