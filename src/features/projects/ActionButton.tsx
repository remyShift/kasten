'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** A button that posts one request (write a template, a Bases file...) and reloads the page once it is done. */
export function ActionButton({ url, body, label, conflict, failed }: { url: string; body: unknown; label: string; conflict: string; failed: string }) {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'sending' | 'conflict' | 'failed'>('idle');

  async function act() {
    if (state === 'sending') return;
    setState('sending');
    const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    if (response?.ok) {
      setState('idle');
      router.refresh();
    } else {
      setState(response?.status === 409 ? 'conflict' : 'failed');
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className="btn btn-sm" disabled={state === 'sending'} onClick={act}>
        {label}
      </button>
      {(state === 'conflict' || state === 'failed') && (
        <span role="alert" className="text-13">
          {state === 'conflict' ? conflict : failed}
        </span>
      )}
    </span>
  );
}
