'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Messages } from '@/shared/i18n/fr';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { TaskDeletion } from './peek-data';
import { HTTP_CONFLICT, HTTP_NOT_FOUND, refusal, sendJson } from './responses';

/** The codes the server gives a deletion refused because the task still has sub-tasks, or because Obsidian's trash setting changed since the panel read it. */
const HAS_SUBTASKS = 'has-subtasks';
const TRASH_CHANGED = 'trash-changed';

/**
 * Deletes the task where Obsidian would put a deleted note (ADR 0019), after asking, from the version
 * the panel read; the panel closes once it is gone, and says why when it is refused.
 */
export function DeleteTask({
  path,
  title,
  deletion,
  closeHref,
}: {
  path: string;
  title: string;
  deletion: TaskDeletion;
  closeHref: string;
}) {
  const copy = useMessages().projects;
  const router = useRouter();
  const [state, setState] = useState<{ deleting: boolean; refused: string | null }>({ deleting: false, refused: null });

  async function remove() {
    if (state.deleting || !window.confirm(copy.deleteConfirm[deletion.trash](title))) return;
    setState({ deleting: true, refused: null });
    // The trash named in the confirmation goes along: the server refuses if Obsidian now sends notes elsewhere.
    const response = await sendJson('/api/tasks', 'DELETE', { path, version: deletion.version, trash: deletion.trash });
    if (response?.ok) return router.push(closeHref, { scroll: false });
    setState({ deleting: false, refused: await whyNotDeleted(response, copy) });
    if (response?.status === HTTP_CONFLICT || response?.status === HTTP_NOT_FOUND) router.refresh();
  }

  return (
    <div className="flex flex-col items-start gap-1.5 border-t border-line pt-3">
      <button
        type="button"
        className="btn btn-sm border-stamp text-stamp"
        disabled={state.deleting}
        onClick={() => void remove()}
      >
        {state.deleting ? copy.deleting : copy.deleteTask}
      </button>
      {state.refused && (
        <p role="alert" className="text-13">
          {state.refused}
        </p>
      )}
    </div>
  );
}

async function whyNotDeleted(response: Response | null, copy: Messages['projects']): Promise<string> {
  const { code } = ((await response?.json().catch(() => null)) ?? {}) as { code?: string };
  if (code === HAS_SUBTASKS) return copy.deleteHasSubtasks;
  if (code === TRASH_CHANGED) return copy.deleteTrashChanged;
  return refusal(
    response?.status,
    { [HTTP_CONFLICT]: copy.deleteConflict, [HTTP_NOT_FOUND]: copy.taskGone },
    copy.deleteFailed,
  );
}
