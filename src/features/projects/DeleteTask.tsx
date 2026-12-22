'use client';

import { useState } from 'react';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import type { PanelPlace } from './panel-keys';
import { useProjectsHost } from './projects-host';

const whyNotDeleted = (copy: SharedMessages['projects']) => ({
  cancelled: null,
  conflict: copy.deleteConflict,
  gone: copy.taskGone,
  'has-subtasks': copy.deleteHasSubtasks,
  'trash-changed': copy.deleteTrashChanged,
  failed: copy.deleteFailed,
});

/** Deletes where Obsidian would put a deleted note (ADR 0019), once the host has asked the user. */
export function DeleteTask({ path, title, place }: { path: string; title: string; place: PanelPlace }) {
  const copy = useSharedMessages().projects;
  const { actions, links, open } = useProjectsHost();
  const [state, setState] = useState<{ deleting: boolean; refused: string | null }>({ deleting: false, refused: null });
  const { deleteTask } = actions;
  if (!deleteTask) return null;

  async function remove(deletion: NonNullable<typeof deleteTask>) {
    if (state.deleting) return;
    setState({ deleting: true, refused: null });
    const outcome = await deletion({ path, title });
    if (outcome.ok) return open(links.project(place.project, place.view), { scroll: false });
    setState({ deleting: false, refused: whyNotDeleted(copy)[outcome.refused] });
  }

  return (
    <div className="flex flex-col items-start gap-1.5 border-t border-line pt-3">
      <button
        type="button"
        className="btn btn-sm border-stamp text-stamp"
        disabled={state.deleting}
        onClick={() => void remove(deleteTask)}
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
