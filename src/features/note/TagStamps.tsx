/**
 * A note's tags, one rubber stamp each in its drawer's colour, beside the title. Each row of stamps
 * is two ruled lines high (40px stamp and 24px gap, the title's own line height), and the padding
 * makes up the missing gap, so the text below stays on the paper's lines.
 */
export function TagStamps({ tags, color }: { tags: string[]; color: string }) {
  if (tags.length === 0) return null;
  return (
    <div
      className="flex max-w-80 flex-wrap justify-end gap-x-4 gap-y-6 py-3 max-md:justify-start"
      style={{ '--status': color } as React.CSSProperties}
    >
      {tags.map((tag) => (
        <span
          key={tag}
          title={`#${tag}`}
          className="status-stamp block h-10 max-w-full -rotate-5 truncate border-3 px-3 text-20 leading-8.5 tracking-wider normal-case even:-rotate-2"
        >
          #{tag}
        </span>
      ))}
    </div>
  );
}
