import type { VaultLinks } from '@/features/shell/link';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { drawerColor } from '@/shared/ui/drawer-colors';
import type { FolderView } from './drawer-data';

interface FolderContentsProps {
  view: FolderView;
  /** A subfolder opens in the drawer, or in the pinned tab. */
  links: VaultLinks;
  drawerIds: string[];
  copy: SharedMessages['drawer'];
}

/** A folder's subfolders and notes, as a drawer shows them; a pinned tab shows its folder the same way (ADR 0031). */
export function FolderContents(props: FolderContentsProps) {
  return (
    <div className="mt-5.5 grid grid-cols-[minmax(240px,320px)_minmax(0,1fr)] items-start gap-8 *:only:col-span-full max-md:grid-cols-1">
      {props.view.subfolders.length > 0 && <Subfolders {...props} />}
      <Notes {...props} />
    </div>
  );
}

function Subfolders({ view, links: { Link, folderHref }, copy }: FolderContentsProps) {
  return (
    <section>
      <h2 className="eyebrow">{copy.subfolders}</h2>
      <ul className="mt-2.5 flex flex-col gap-1.5">
        {view.subfolders.map((subfolder) => (
          <li key={subfolder.folder}>
            <Link
              href={folderHref(subfolder.folder)}
              className="kraft pressable pressable-dense flex items-baseline justify-between gap-2.5 px-3 py-2.5 font-bold"
            >
              <span className="font-grotesk">{subfolder.name}</span>
              <span className="font-typewriter text-12 font-normal text-muted">{copy.notes(subfolder.notes)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Notes({ view, links: { Link, noteHref }, drawerIds, copy }: FolderContentsProps) {
  return (
    <section>
      <h2 className="eyebrow">{copy.notes(view.notes.length).toUpperCase()}</h2>
      {view.notes.length === 0 ? (
        <p className="my-3.5 text-14 text-muted">{copy.empty}</p>
      ) : (
        <ul className="mt-2.5 columns-[280px] gap-x-4 *:-mt-px *:break-inside-avoid">
          {view.notes.map((note) => (
            <li key={note.path}>
              <Link
                href={noteHref(note.path)}
                className="card pressable pressable-dense block min-h-8.5 border border-l-4 border-line px-3 py-1.75 text-14 [--edge-left:4px]"
                style={{ borderLeftColor: drawerColor(drawerIds, note.drawer) }}
              >
                {note.title}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
