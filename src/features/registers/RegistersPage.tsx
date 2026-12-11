import Link from 'next/link';
import { connection } from 'next/server';
import { useId, type ReactNode } from 'react';
import { formatDate } from '@/shared/dates';
import { fr } from '@/shared/i18n/fr';
import { folderHref, noteHref } from '@/shared/routes';
import { readVaultActivity } from '@/vault-index/activity';
import type { NoteRef } from '@/vault-index/graph-queries';
import { getIndex } from '@/vault-index/index-service';
import { getRegistersData } from './registers-data';
import styles from './registers.module.css';

const monthLabel = (month: string) => formatDate(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1), 'MMMM YYYY', fr.locale);
const number = (n: number) => n.toLocaleString('fr-FR');

function Register({ title, caption, children }: { title: string; caption?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={styles.register}>
      <div className={styles.margin} aria-hidden="true" />
      <h2 id={id} className={`grotesk ${styles.title}`}>
        {title}
      </h2>
      {caption && <p className={styles.caption}>{caption}</p>}
      {children}
    </section>
  );
}

function NoteList({ list }: { list: { total: number; notes: NoteRef[] } }) {
  if (list.total === 0) return <p className={styles.empty}>{fr.registers.none}</p>;
  return (
    <>
      <ul className={styles.notes}>
        {list.notes.map((n) => (
          <li key={n.path}>
            <Link href={noteHref(n.path)}>{n.title}</Link>
          </li>
        ))}
      </ul>
      {list.total > list.notes.length && <p className={styles.caption}>{fr.registers.more(list.total - list.notes.length)}</p>}
    </>
  );
}

/** A ledger column of figures, its bar scaled to the largest. */
function Bar({ value, max }: { value: number; max: number }) {
  return <span className={styles.bar} style={{ width: `${max === 0 ? 0 : Math.round((value / max) * 100)}%` }} aria-hidden="true" />;
}

export async function RegistersPage() {
  await connection();
  const { db, settings, drawers, attachments, excludedNotes } = getIndex();
  const data = getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity: await readVaultActivity(db, settings), today: new Date() });
  const months = [...data.months].reverse();
  const busiest = Math.max(0, ...months.map((m) => m.files));
  const dailies = data.dailies ? [...data.dailies].reverse() : null;
  const mostDailies = Math.max(0, ...(dailies ?? []).map((d) => d.notes));

  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <h1 className={`grotesk ${styles.pageTitle}`}>{fr.registers.title}</h1>
        <p className={styles.totals}>{fr.registers.totals(data.totals.notes, data.totals.words, data.totals.links)}</p>
      </header>

      <div className={styles.grid}>
        <Register title={fr.registers.drawers}>
          <table className={styles.ledger}>
            <thead>
              <tr>
                <th scope="col">{fr.registers.drawer}</th>
                <th scope="col">{fr.registers.notes}</th>
                <th scope="col">{fr.registers.words}</th>
              </tr>
            </thead>
            <tbody>
              {data.drawers.map((d) => (
                <tr key={d.folder}>
                  <th scope="row">
                    <span className={styles.swatch} style={{ background: d.color }} aria-hidden="true" />
                    <Link href={folderHref(d.folder)}>{d.label}</Link>
                  </th>
                  <td>{number(d.notes)}</td>
                  <td>{number(d.words)}</td>
                </tr>
              ))}
              {data.outsideDrawers && (
                <tr>
                  <th scope="row">{fr.registers.outsideDrawers}</th>
                  <td>{number(data.outsideDrawers.notes)}</td>
                  <td>{number(data.outsideDrawers.words)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </Register>

        <Register title={fr.registers.hubs}>
          {data.hubs.length === 0 ? (
            <p className={styles.empty}>{fr.registers.noHubs}</p>
          ) : (
            <ol className={styles.ranked}>
              {data.hubs.map((h) => (
                <li key={h.path}>
                  <Link href={noteHref(h.path)}>{h.title}</Link>
                  <span className={styles.leader} aria-hidden="true" />
                  <span className={styles.figure}>{fr.registers.citations(h.count)}</span>
                </li>
              ))}
            </ol>
          )}
        </Register>

        <Register title={fr.registers.unresolved} caption={fr.registers.unresolvedCaption}>
          {data.unresolved.length === 0 ? (
            <p className={styles.empty}>{fr.registers.noUnresolved}</p>
          ) : (
            <ul className={styles.ranked}>
              {data.unresolved.map((u) => (
                <li key={u.target}>
                  <span className={styles.missing}>{u.target}</span>
                  <span className={styles.leader} aria-hidden="true" />
                  <span className={styles.figure}>{fr.registers.asked(u.count)}</span>
                </li>
              ))}
            </ul>
          )}
        </Register>

        <Register title={fr.registers.orphans(data.orphans.total)} caption={fr.registers.orphansCaption}>
          <NoteList list={data.orphans} />
        </Register>

        <Register title={fr.registers.unreferenced(data.unreferenced.total)} caption={fr.registers.unreferencedCaption}>
          <NoteList list={data.unreferenced} />
        </Register>

        <Register title={fr.registers.activity} caption={fr.registers.activityCaption}>
          {months.length === 0 ? (
            <p className={styles.empty}>{fr.registers.noActivity}</p>
          ) : (
            <table className={styles.ledger}>
              <thead>
                <tr>
                  <th scope="col">{fr.registers.month}</th>
                  <th scope="col">{fr.registers.touched}</th>
                  <td aria-hidden="true" />
                </tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.month}>
                    <th scope="row">{monthLabel(m.month)}</th>
                    <td>{number(m.files)}</td>
                    <td className={styles.barCell}>
                      <Bar value={m.files} max={busiest} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Register>

        {dailies && (
          <Register title={fr.registers.dailies}>
            {dailies.length === 0 ? (
              <p className={styles.empty}>{fr.registers.noDailies}</p>
            ) : (
              <table className={styles.ledger}>
                <thead>
                  <tr>
                    <th scope="col">{fr.registers.month}</th>
                    <th scope="col">{fr.registers.dailiesCount}</th>
                    <td aria-hidden="true" />
                  </tr>
                </thead>
                <tbody>
                  {dailies.map((d) => (
                    <tr key={d.month}>
                      <th scope="row">{monthLabel(d.month)}</th>
                      <td>{number(d.notes)}</td>
                      <td className={styles.barCell}>
                        <Bar value={d.notes} max={mostDailies} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Register>
        )}
      </div>
    </main>
  );
}
