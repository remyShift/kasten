import { getMessages } from '@/shared/i18n/server';
import { loanStamps } from './loan-card';
import styles from './desk.module.css';

const TILTS = ['-4deg', '3deg', '-2deg', '5deg', '-3deg', '2deg', '-5deg', '4deg', '-1deg', '3deg', '-3deg', '1deg'];

export async function LoanCard({ months, today }: { months: { month: string; files: number }[]; today: Date }) {
  const t = await getMessages();
  const stamps = loanStamps(months, t.locale, 12, today);
  return (
    <section className={styles.kraft}>
      <div className={styles.kraftHead}>
        <span className="grotesk">{t.desk.loanCard}</span>
        <span>{t.desk.loanCaption}</span>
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
                    {s.files.toLocaleString(t.locale)}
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
