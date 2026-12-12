import { getMessages } from '@/shared/i18n/server';

interface PileNote {
  path: string;
  title: string;
  href: string;
  color: string;
  key: string;
}

const TILTS = ['-1.2deg', '0.9deg', '-0.5deg', '1.1deg'];

export async function PileCard({ notes }: { notes: PileNote[] }) {
  const t = await getMessages();
  return (
    <section className="relative pt-1">
      <div className="eyebrow mb-3">{t.desk.pile}</div>
      {notes.map((n, i) => (
        <a
          key={n.path}
          href={n.href}
          className="-mt-1 block border border-t-5 border-line bg-card px-4 py-3 shadow-pile hover:relative hover:z-1 hover:no-underline"
          style={{ borderTopColor: n.color, transform: `rotate(${TILTS[i % TILTS.length]})` }}
        >
          <div className="text-12 text-muted">
            {n.key && `${n.key} · `}
            {n.path.split('/').slice(-2, -1)[0] ?? ''}
          </div>
          <div className="mt-1 font-grotesk text-16 font-bold">{n.title}</div>
        </a>
      ))}
    </section>
  );
}
