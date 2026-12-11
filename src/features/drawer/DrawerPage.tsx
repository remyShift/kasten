import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { folderFromSegments, folderHref, noteHref } from '@/shared/routes';
import { drawerColor } from '@/shared/ui/drawer-colors';
import { drawerStats } from '@/vault-index/graph-queries';
import { getIndex } from '@/vault-index/index-service';
import { folderView } from './drawer-data';
import styles from './drawer.module.css';

export async function DrawerPage({ segments }: { segments: string[] | undefined }) {
  const t = await getMessages();
  await connection();
  const { db, drawers } = getIndex();
  const folder = folderFromSegments(segments);
  const view = folderView(db, folder);
  if (!view) notFound();

  const ids = drawers.map((d) => d.id);
  const counts = new Map(drawerStats(db).map((s) => [s.drawer, s.notes]));
  const current = drawers.find((d) => folder === d.folder || folder.startsWith(`${d.folder}/`));

  return (
    <main className={styles.page}>
      <nav aria-label={t.drawer.drawersLabel} className={styles.drawers}>
        <Link href={folderHref('')} aria-current={folder === '' ? 'page' : undefined} className={`grotesk ${styles.drawerTab}`}>
          {t.drawer.root}
        </Link>
        {drawers.map((d) => (
          <Link
            key={d.id}
            href={folderHref(d.folder)}
            aria-current={current?.id === d.id ? 'page' : undefined}
            className={`grotesk ${styles.drawerTab}`}
            style={{ borderTopColor: drawerColor(ids, d.id) }}
          >
            <span>{d.key}</span> <span className={styles.drawerLabel}>{d.label}</span> <span className={styles.count}>{counts.get(d.id) ?? 0}</span>
          </Link>
        ))}
      </nav>

      {view.breadcrumb.length > 0 && (
        <nav aria-label={t.note.pathLabel} className={styles.crumbs}>
          {view.breadcrumb.map((c, i) => (
            <span key={c.folder}>
              {i > 0 && <span aria-hidden="true"> › </span>}
              <Link href={folderHref(c.folder)} aria-current={c.folder === folder ? 'page' : undefined}>
                {c.name}
              </Link>
            </span>
          ))}
        </nav>
      )}

      <div className={styles.layout}>
        {view.subfolders.length > 0 && (
          <section>
            <h2 className={styles.label}>{t.drawer.subfolders}</h2>
            <ul className={styles.folders}>
              {view.subfolders.map((f) => (
                <li key={f.folder}>
                  <Link href={folderHref(f.folder)} className={styles.folder}>
                    <span className="grotesk">{f.name}</span>
                    <span className={styles.count}>{t.drawer.notes(f.notes)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2 className={styles.label}>{t.drawer.notes(view.notes.length).toUpperCase()}</h2>
          {view.notes.length === 0 ? (
            <p className={styles.small}>{t.drawer.empty}</p>
          ) : (
            <ul className={styles.cards}>
              {view.notes.map((n) => (
                <li key={n.path}>
                  <Link href={noteHref(n.path)} className={styles.cardEdge} style={{ borderLeftColor: drawerColor(ids, n.drawer) }}>
                    {n.title}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
