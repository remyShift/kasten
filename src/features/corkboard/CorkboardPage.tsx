import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { fr } from '@/shared/i18n/fr';
import { corkboardHref, notePathFromSegments } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { Board } from './Board';
import { corkboardView, defaultCentre, type Depth } from './corkboard-data';
import styles from './corkboard.module.css';

const DEPTHS: Depth[] = [1, 2];

/** `/corkboard` without a note: the most cited one, or an empty board when no note links to another. */
export async function CorkboardHome() {
  await connection();
  const centre = defaultCentre(getIndex().db);
  if (centre) redirect(corkboardHref(centre));
  return (
    <main className={styles.page}>
      <p className={styles.empty}>{fr.corkboard.emptyVault}</p>
    </main>
  );
}

export async function CorkboardPage({ segments, depth }: { segments: string[]; depth: Depth }) {
  await connection();
  const { db, drawers } = getIndex();
  const view = corkboardView(db, drawers, notePathFromSegments(segments), depth);
  if (!view) notFound();
  const alone = view.nodes.length === 1;

  return (
    <main className={styles.page}>
      <div className={styles.layout}>
        <section className={styles.frame}>
          <Board cards={view.nodes} links={view.links} size={view.board} label={fr.corkboard.board(view.centre.title)} />
          {alone && <p className={styles.alone}>{fr.corkboard.alone}</p>}
        </section>

        <aside className={styles.aside}>
          <section className={styles.ticket} style={{ borderTopColor: view.centre.color }}>
            <h2 className={styles.label}>{fr.corkboard.centre}</h2>
            <h1 className={`grotesk ${styles.title}`}>{view.centre.title}</h1>
            <p className={styles.small}>{fr.corkboard.citations(view.centre.backlinks)}</p>
            <Link className={`grotesk ${styles.outlineButton}`} href={view.centre.noteHref}>
              {fr.corkboard.openNote}
            </Link>
          </section>

          <nav aria-label={fr.corkboard.depthLabel}>
            <h2 className={styles.label}>{fr.corkboard.depthLabel.toUpperCase()}</h2>
            <div className={styles.depths}>
              {DEPTHS.map((d) => (
                <Link key={d} href={corkboardHref(view.centre.path, d)} aria-current={d === depth ? 'page' : undefined} className={`grotesk ${styles.depth}`}>
                  {fr.corkboard.depth[d]}
                </Link>
              ))}
            </div>
          </nav>

          {view.hidden > 0 && <p className={styles.small}>{fr.corkboard.hidden(view.hidden)}</p>}
          {!alone && <p className={styles.small}>{fr.corkboard.hint}</p>}

          {view.legend.length > 0 && (
            <section>
              <h2 className={styles.label}>{fr.corkboard.legend}</h2>
              <ul className={styles.legend}>
                {view.legend.map((d) => (
                  <li key={d.label ?? ''}>
                    <span className={styles.swatch} style={{ background: d.color }} aria-hidden="true" />
                    {d.label === null ? fr.corkboard.noDrawer : `${d.key} · ${d.label}`}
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
