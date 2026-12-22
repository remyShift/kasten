'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMessages } from '@/shared/i18n/use-messages';

/** Opens today's daily note in the app, creating it from the daily template when it is missing. */
export function TodaysDailyButton({ className, first = false }: { className: string; first?: boolean }) {
  const t = useMessages();
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'opening' | 'failed'>('idle');

  async function open() {
    setState('opening');
    const response = await fetch('/api/daily/today', { method: 'POST' }).catch(() => null);
    if (response?.ok) {
      const { href } = (await response.json()) as { href: string };
      router.push(href);
    } else {
      setState('failed');
    }
  }

  return (
    <>
      <button type="button" className={className} onClick={open} disabled={state === 'opening'}>
        {first ? t.desk.dailyFirst : t.desk.dailyToday}
      </button>
      {state === 'failed' && (
        <p role="alert" className="my-4">
          {t.desk.dailyFailed}
        </p>
      )}
    </>
  );
}
