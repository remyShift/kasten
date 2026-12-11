import { fr } from '@/shared/i18n/fr';
import { loanStamps } from './loan-card';
import styles from './desk.module.css';

const TILTS = ['-4deg', '3deg', '-2deg', '5deg', '-3deg', '2deg', '-5deg', '4deg', '-1deg', '3deg', '-3deg', '1deg'];

export function LoanCard({ months, locale }: { months: { month: string; files: number }[]; locale: string }) {
  const stamps = loanStamps(months, locale, 12);
  if (stamps.length === 0) return null;
  const year = Number(months[months.length - 1].month.slice(0, 4));
  return (
    <section className={styles.kraft}>
      <div className={styles.kraftHead}>
        <span className="grotesk">{fr.desk.loanCard(year)}</span>
        <span>{fr.desk.loanCaption}</span>
      </div>
      <div className={styles.loanScroll}>
        <table className={styles.loanTable}>
          <thead>
            <tr>
              {stamps.map((s, i) => (
                <th key={i} scope="col">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {stamps.map((s, i) => (
                <td key={i}>
                  <span className={s.quiet ? styles.loanQuiet : styles.loanStamp} style={{ transform: `rotate(${s.quiet ? '0deg' : TILTS[i % TILTS.length]})` }}>
                    {s.files.toLocaleString('fr-FR')}
                  </span>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
