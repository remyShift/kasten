import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { corkboardHref, notePathFromSegments } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { Board } from './Board';
import { corkboardView, defaultCentre, type Depth } from './corkboard-data';
import styles from './corkboard.module.css';

const DEPTHS: Depth[] = [1, 2];

/** `/corkboard` without a note: the most cited one, or an empty board when no note links to another. */
export async function CorkboardHome() {
  const t = await getMessages();
  await connection();
  const centre = defaultCentre(getIndex().db);
  if (centre) redirect(corkboardHref(centre));
  return (
    <main className={styles.page}>
      <p className={styles.empty}>{t.corkboard.emptyVault}</p>
    </main>
  );
}

export async function CorkboardPage({ segments, depth }: { segments: string[]; depth: Depth }) {
  const t = await getMessages();
  await connection();
  const { db, drawers } = getIndex();
  const view = corkboardView(db, drawers, notePathFromSegments(segments), depth);
  if (!view) notFound();
  const alone = view.nodes.length === 1;

  return (
    <main className={styles.page}>
      <div className={styles.layout}>
        <section className={styles.frame}>
          <Board cards={view.nodes} links={view.links} size={view.board} label={t.corkboard.board(view.centre.title)} />
          {alone && <p className={styles.alone}>{t.corkboard.alone}</p>}
        </section>

        <aside className={styles.aside}>
          <section className={styles.ticket} style={{ borderTopColor: view.centre.color }}>
            <h2 className={styles.label}>{t.corkboard.centre}</h2>
            <h1 className={`grotesk ${styles.title}`}>{view.centre.title}</h1>
            <p className={styles.small}>{t.corkboard.citations(view.centre.backlinks)}</p>
            <Link className={`grotesk ${styles.outlineButton}`} href={view.centre.noteHref}>
              {t.corkboard.openNote}
            </Link>
          </section>

          <nav aria-label={t.corkboard.depthLabel}>
            <h2 className={styles.label}>{t.corkboard.depthLabel.toUpperCase()}</h2>
            <div className={styles.depths}>
              {DEPTHS.map((d) => (
                <Link key={d} href={corkboardHref(view.centre.path, d)} aria-current={d === depth ? 'page' : undefined} className={`grotesk ${styles.depth}`}>
                  {t.corkboard.depth[d]}
                </Link>
              ))}
            </div>
          </nav>

          {view.hidden > 0 && <p className={styles.small}>{t.corkboard.hidden(view.hidden)}</p>}
          {!alone && <p className={styles.small}>{t.corkboard.hint}</p>}

          {view.legend.length > 0 && (
            <section>
              <h2 className={styles.label}>{t.corkboard.legend}</h2>
              <ul className={styles.legend}>
                {view.legend.map((d) => (
                  <li key={d.label ?? ''}>
                    <span className={styles.swatch} style={{ background: d.color }} aria-hidden="true" />
                    {d.label === null ? t.corkboard.noDrawer : `${d.key} · ${d.label}`}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
