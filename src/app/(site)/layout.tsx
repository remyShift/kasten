import { getIndex } from '@/vault-index/index-service';
import { SiteHeader } from '@/features/shell/SiteHeader';

function headerData(): { owner: string; noteCount: number | null } {
  try {
    const { db, settings } = getIndex();
    return { owner: settings.owner, noteCount: db.prepare('SELECT COUNT(*) FROM notes').pluck().get() as number };
  } catch {
    return { owner: '', noteCount: null };
  }
}

export default function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { owner, noteCount } = headerData();
  return (
    <>
      <SiteHeader owner={owner} noteCount={noteCount} />
      {children}
    </>
  );
}
