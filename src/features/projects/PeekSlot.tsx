import { NoteBody } from '@/features/note/NoteBody';
import type { VaultSettings } from '@/settings/settings';
import type { Messages } from '@/shared/i18n/fr';
import { NotePeek } from './NotePeek';
import type { PeekView } from './peek-data';
import type { BoardView } from './projects-data';
import { TaskPeek } from './TaskPeek';

/**
 * The task or note a project page shows in its panel (ADR 0015), its body rendered on the server
 * with the vault's reading settings; closing it leads to `closeHref`, the page without the panel.
 */
export function PeekSlot({
  messages,
  board,
  opened,
  readingView,
  closeHref,
}: {
  messages: Messages;
  board: BoardView;
  opened: PeekView;
  readingView: Pick<VaultSettings, 'strictLineBreaks' | 'dataviewJsKeyword'>;
  closeHref: string;
}) {
  const rendered = opened.markdown !== null && (
    <NoteBody
      markdown={opened.markdown}
      strictLineBreaks={readingView.strictLineBreaks}
      missingLinkTitle={messages.note.missingLink}
      dataview={{ text: messages.note.dataview, jsKeyword: readingView.dataviewJsKeyword }}
    />
  );
  // Keyed by the note alone: a reload only changes its props, so a conflict keeps what the user typed.
  if (opened.kind === 'note') {
    return (
      <NotePeek
        key={opened.note.path}
        note={opened.note}
        projectNote={opened.projectNote}
        body={opened.body}
        closeHref={closeHref}
      >
        {rendered}
      </NotePeek>
    );
  }
  return (
    <TaskPanel board={board} opened={opened} closeHref={closeHref}>
      {rendered}
    </TaskPanel>
  );
}

function TaskPanel({
  board,
  opened,
  closeHref,
  children,
}: {
  board: BoardView;
  opened: Extract<PeekView, { kind: 'task' }>;
  closeHref: string;
  children: React.ReactNode;
}) {
  return (
    <TaskPeek
      key={opened.card.path}
      project={board.name}
      card={opened.card}
      columns={board.columns.map((column) => column.name)}
      body={opened.body}
      deletion={opened.deletion}
      closeHref={closeHref}
    >
      {children}
    </TaskPeek>
  );
}
