/** Where an edit of a note stands, from reading it to saving it (see ADR 0007 for conflicts). */
export type EditState =
  | { mode: 'viewing'; failed?: 'unreadable' | 'notText' }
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
  /** The save of `sent` succeeded and the note is now at `version`. */
  | { type: 'saved'; sent: string; version: string }
  | { type: 'cancelled' }
  | { type: 'conflict'; body: string; version: string }
  | { type: 'reloaded' }
  | { type: 'deleted' }
  | { type: 'failed' }
  /** The note is not UTF-8 text: it cannot be edited without damage. */
  | { type: 'notText' };

export function editSession(state: EditState, action: EditAction): EditState {
  if (action.type === 'started') return { mode: 'loading' };
  if (action.type === 'cancelled') return { mode: 'viewing' };
  if (action.type === 'saved') {
    // Text typed while the save was under way is not lost: keep editing, from the version just saved.
    return state.mode === 'editing' && state.text !== action.sent
      ? { ...state, version: action.version, status: 'idle', disk: undefined }
      : { mode: 'viewing' };
  }
  if (state.mode === 'loading') {
    if (action.type === 'loaded')
      return { mode: 'editing', text: action.body, version: action.version, status: 'idle' };
    if (action.type === 'notText') return { mode: 'viewing', failed: 'notText' };
    if (action.type === 'failed' || action.type === 'deleted') return { mode: 'viewing', failed: 'unreadable' };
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
      return state.disk
        ? { mode: 'editing', text: state.disk.body, version: state.disk.version, status: 'idle' }
        : state;
    case 'deleted':
    case 'failed':
      return { ...state, status: action.type };
    default:
      return state;
  }
}
