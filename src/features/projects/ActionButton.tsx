'use client';

import { useState } from 'react';
import type { CreationRefusal, Outcome } from './projects-host';

export function ActionButton({
  act,
  label,
  exists,
  failed,
}: {
  act: () => Promise<Outcome<CreationRefusal>>;
  label: string;
  /** Said when the file is already there. */
  exists: string;
  failed: string;
}) {
  const [state, setState] = useState<'idle' | 'sending' | CreationRefusal>('idle');

  async function send() {
    if (state === 'sending') return;
    setState('sending');
    const outcome = await act();
    setState(outcome.ok ? 'idle' : outcome.refused);
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className="btn btn-sm" disabled={state === 'sending'} onClick={send}>
        {label}
      </button>
      {(state === 'exists' || state === 'failed') && (
        <span role="alert" className="text-13">
          {state === 'exists' ? exists : failed}
        </span>
      )}
    </span>
  );
}
