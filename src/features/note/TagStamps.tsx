/**
 * A note's tags, one rubber stamp each in its drawer's colour, beside the title. Each row of stamps
 * is one ruled line high (28px stamp and 4px gap), and the padding adds one more, so the text
 * below stays on the paper's lines.
 */
export function TagStamps({ tags, color }: { tags: string[]; color: string }) {
  if (tags.length === 0) return null;
  return (
    <div
      className="flex max-w-72 flex-wrap justify-end gap-x-3 gap-y-1 py-4.5 max-md:justify-start max-md:py-0.5"
      style={{ '--status': color } as React.CSSProperties}
    >
      {tags.map((tag) => (
        <span
          key={tag}
          title={`#${tag}`}
          className="status-stamp block h-7 max-w-full -rotate-5 truncate border-3 px-2 text-14 leading-5.5 tracking-wider normal-case even:-rotate-2"
        >
          #{tag}
        </span>
      ))}
    </div>
  );
}
