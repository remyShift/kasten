import { useId, type ReactNode } from 'react';

/**
 * The bento's bands wrap their cards and stretch them to the tallest of their line, so no line
 * leaves the desk showing under a short card; each card says how wide it likes to be.
 */
export const BAND = 'flex flex-wrap gap-7';

interface CardProps {
  title: string;
  caption?: string;
  className?: string;
  small?: boolean;
  children: ReactNode;
}

export function Card({ title, caption, className, small, children }: CardProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={`card min-w-0 px-5 pt-4 pb-4.5 ${className ?? ''}`}>
      <h2 id={id} className={small ? 'eyebrow tracking-wide' : 'font-grotesk text-20 font-bold'}>
        {title}
      </h2>
      {caption && <p className="mt-1 text-13 text-muted">{caption}</p>}
      {children}
    </section>
  );
}
