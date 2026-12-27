'use client';

import { useRouter } from 'next/navigation';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMessages } from '@/shared/i18n/use-messages';

const HTTP_CONFLICT = 409;
const HTTP_NOT_FOUND = 404;

type Problem = 'conflict' | 'deleted' | 'failed';

interface Tick {
  line: number;
  checked: boolean;
}

interface Ticking {
  tick: (tick: Tick) => Promise<boolean>;
}

const TickingContext = createContext<Ticking | null>(null);

export function TickableCheckboxes({
  path,
  version,
  children,
}: {
  path: string;
  version: string;
  children: React.ReactNode;
}) {
  const { tick, problem, reload } = useTicks(path, version);
  const ticking = useMemo(() => ({ tick }), [tick]);

  return (
    <TickingContext value={ticking}>
      {children}
      {problem && <TickProblem problem={problem} onReload={reload} />}
    </TickingContext>
  );
}

function useTicks(path: string, version: string) {
  const router = useRouter();
  const [problem, setProblem] = useState<Problem | null>(null);
  const latest = useLatestVersion(version);
  const busy = useRef(false);

  const tick = useCallback(
    async (request: Tick) => {
      if (busy.current) return false;
      busy.current = true;
      setProblem(null);
      try {
        const response = await fetch(`/api/notes?path=${encodeURIComponent(path)}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ version: latest.current(), ...request }),
        }).catch(() => null);
        if (!response?.ok) {
          setProblem(problemOf(response?.status));
          return false;
        }
        latest.wrote(((await response.json()) as { version: string }).version);
        router.refresh();
        return true;
      } finally {
        busy.current = false;
      }
    },
    [latest, path, router],
  );
  const reload = useCallback(() => {
    setProblem(null);
    latest.forget();
    router.refresh();
  }, [latest, router]);
  return { tick, problem, reload };
}

function problemOf(status: number | undefined): Problem {
  if (status === HTTP_CONFLICT) return 'conflict';
  if (status === HTTP_NOT_FOUND) return 'deleted';
  return 'failed';
}

/**
 * A refresh that follows a tick may land after a later one and bring back a Version this page already moved past: it
 * is ignored. A reload asked by the user forgets what this page wrote, so the Version it brings is taken whatever it
 * is, even bytes this page once wrote and Obsidian wrote again.
 */
function useLatestVersion(version: string) {
  const state = useRef({ page: version, latest: null as string | null, written: new Set<string>() });
  useEffect(() => {
    state.current.page = version;
    if (!state.current.written.has(version)) state.current.latest = null;
  }, [version]);
  return useMemo(
    () => ({
      current: () => state.current.latest ?? state.current.page,
      wrote(written: string) {
        state.current.written.add(written);
        state.current.latest = written;
      },
      forget() {
        state.current.written.clear();
        state.current.latest = null;
      },
    }),
    [],
  );
}

function TickProblem({ problem, onReload }: { problem: Problem; onReload: () => void }) {
  const messages = useMessages();
  return (
    <div role="alert" className="card raised sticky bottom-4 my-2 flex flex-wrap items-center gap-3 px-4 py-3">
      <p>{messages.checkboxes[problem]}</p>
      {problem === 'conflict' && (
        <button type="button" className="btn btn-sm" onClick={onReload}>
          {messages.checkboxes.reload}
        </button>
      )}
    </div>
  );
}

export function Checkbox({
  line,
  checked,
  label,
}: {
  line?: number | undefined;
  checked: boolean;
  label?: string | undefined;
}) {
  const ticking = use(TickingContext);
  const [pending, setPending] = useState<boolean | null>(null);
  const [rendered, setRendered] = useState(checked);
  if (rendered !== checked) {
    setRendered(checked);
    setPending(null);
  }
  const shown = pending ?? checked;

  if (!ticking || line === undefined) {
    return <input type="checkbox" checked={checked} disabled readOnly aria-label={label} />;
  }

  async function change(tick: Ticking['tick'], boxLine: number) {
    const wanted = !shown;
    const sent = tick({ line: boxLine, checked: wanted });
    setPending(wanted);
    if (!(await sent)) setPending(null);
  }

  return (
    <input
      type="checkbox"
      className="cursor-pointer"
      checked={shown}
      aria-label={label}
      onChange={() => void change(ticking.tick, line)}
    />
  );
}
