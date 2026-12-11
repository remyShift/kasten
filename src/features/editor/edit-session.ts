/** Where an edit of a note stands, from reading it to saving it (see ADR 0007 for conflicts). */
export type EditState =
  | { mode: 'viewing'; failed?: boolean }
  | { mode: 'loading' }
  | {
      mode: 'editing';
      text: string;
      /** Version of the note the text was started from. */
      version: string;
      status: 'idle' | 'saving' | 'conflict' | 'deleted' | 'failed';
      /** What the disk holds, after a conflict. */
      disk?: { body: string; version: string };
    };

export type EditAction =
  | { type: 'started' }
  | { type: 'loaded'; body: string; version: string }
  | { type: 'changed'; text: string }
  | { type: 'saving' }
  | { type: 'saved' }
  | { type: 'cancelled' }
  | { type: 'conflict'; body: string; version: string }
  | { type: 'reloaded' }
  | { type: 'deleted' }
  | { type: 'failed' };

export function editSession(state: EditState, action: EditAction): EditState {
  if (action.type === 'started') return { mode: 'loading' };
  if (action.type === 'cancelled' || action.type === 'saved') return { mode: 'viewing' };
  if (state.mode === 'loading') {
    if (action.type === 'loaded') return { mode: 'editing', text: action.body, version: action.version, status: 'idle' };
    if (action.type === 'failed' || action.type === 'deleted') return { mode: 'viewing', failed: true };
    return state;
  }
  if (state.mode !== 'editing') return state;
  switch (action.type) {
    case 'changed':
      return { ...state, text: action.text };
    case 'saving':
      return state.status === 'saving' ? state : { ...state, status: 'saving' };
    case 'conflict':
      return { ...state, status: 'conflict', disk: { body: action.body, version: action.version } };
    case 'reloaded':
      return state.disk ? { mode: 'editing', text: state.disk.body, version: state.disk.version, status: 'idle' } : state;
    case 'deleted':
    case 'failed':
      return { ...state, status: action.type };
    default:
      return state;
  }
}
