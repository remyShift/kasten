import { useId, type ReactNode } from 'react';

interface FoldSectionProps {
  title: string;
  /** What the section holds, shown while it is folded. */
  summary: string;
  open: boolean;
  onToggle: (open: boolean) => void;
  children: ReactNode;
}

/**
 * The section slides open and shut by animating its content's height, which only a size of `auto`
 * allowed to interpolate makes possible, and only in a block: as a flex item the content would jump.
 * Without motion it just opens.
 */
export function FoldSection({ title, summary, open, onToggle, children }: FoldSectionProps) {
  const heading = useId();
  return (
    <details
      open={open}
      onToggle={(event) => onToggle(event.currentTarget.open)}
      className="group border-b border-line [interpolate-size:allow-keywords] details-content:h-0 details-content:overflow-clip details-content:transition-[height,content-visibility] details-content:transition-discrete details-content:duration-300 details-content:ease-out details-content:[overflow-clip-margin:4px] open:details-content:h-auto motion-reduce:details-content:transition-none"
    >
      <summary className="cursor-pointer py-4 font-grotesk text-24 font-bold">
        <h2 id={heading} className="inline">
          {title}
        </h2>
        <span className="ml-3 font-typewriter text-13 font-normal text-muted group-open:hidden">{summary}</span>
      </summary>
      <fieldset aria-labelledby={heading} className="flex flex-col gap-6 pt-1 pb-7">
        {children}
      </fieldset>
    </details>
  );
}
