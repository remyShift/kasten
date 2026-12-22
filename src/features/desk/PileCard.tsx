import type { SharedMessages } from '@/shared/i18n/shared-messages';

interface PileNote {
  path: string;
  title: string;
  href: string;
  color: string;
  key: string;
}

const TILTS = ['-1.2deg', '0.9deg', '-0.5deg', '1.1deg'];

export function PileCard({ notes, messages }: { notes: PileNote[]; messages: SharedMessages }) {
  return (
    <section className="relative pt-1">
      <div className="eyebrow mb-3">{messages.desk.pile}</div>
      {notes.map((n, i) => (
        <a
          key={n.path}
          href={n.href}
          className="card pressable -mt-1 block border-t-5 px-4 py-3 [--edge-top:5px] hover:z-1"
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
