import type { SharedMessages } from '@/shared/i18n/shared-messages';
import type { LinkComponent } from './link';

/** The cabinet's plate and how many notes it holds: drawn by the site's header, and by the Obsidian plugin (ADR 0041). */
export function NamePlate({
  owner,
  noteCount,
  href,
  messages,
  Link,
}: {
  owner: string;
  /** Null while no vault is open. */
  noteCount: number | null;
  href: string;
  messages: SharedMessages;
  Link: LinkComponent;
}) {
  const copy = messages.header;
  return (
    <Link href={href} className="group flex items-center gap-4 hover:no-underline">
      <span className="border-2 border-edge bg-linear-to-b/srgb from-metal-light to-metal px-4 py-2 text-18 font-bold tracking-plate text-metal-ink shadow-plate group-hover:translate-px group-hover:shadow-plate-hover group-active:translate-1 group-active:shadow-plate-pressed">
        <span className="font-grotesk">{copy.plate(owner)}</span>
      </span>
      {noteCount !== null && (
        <span className="text-13 leading-cozy text-muted max-md:hidden">
          {copy.noteCount(noteCount)}
          <br />
          {copy.noteCountJoke}
        </span>
      )}
    </Link>
  );
}
