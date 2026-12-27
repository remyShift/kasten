export const LEDGER = [
  'w-full border-collapse text-15 tabular-nums',
  '[&_:is(th,td)]:px-2.5 [&_:is(th,td)]:text-right [&_:is(th,td)]:font-normal [&_:is(th,td)]:whitespace-nowrap [&_:is(th,td):first-child]:pl-0',
  '[&_thead_th]:text-12 [&_thead_th]:text-muted [&_thead_th:first-child]:text-left',
  '[&_th[scope=row]]:text-left [&_th[scope=row]]:font-grotesk [&_th[scope=row]]:font-bold [&_th[scope=row]]:whitespace-normal',
].join(' ');

export const BAR = 'block h-2.5 bg-stamp';

export const barWidth = (value: number, most: number) => `${Math.round((value / most) * 100)}%`;

export const mostOf = (values: number[]) => Math.max(1, ...values);
