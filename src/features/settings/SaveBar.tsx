import { useMessages } from '@/shared/i18n/I18nProvider';
import type { ConfigIssue } from './config-fields';
import type { Outcome } from './use-settings-form';

interface SaveBarProps {
  outcome: Outcome;
  canSave: boolean;
  reload: () => void;
  restartNeeded: boolean;
  /** What holds or refuses the save and no field of the tab shown says: in another tab, or at a key with no field. */
  elsewhere: ConfigIssue[];
}

export function SaveBar({ outcome, canSave, reload, restartNeeded, elsewhere }: SaveBarProps) {
  const messages = useMessages();
  return (
    <div className="card raised sticky bottom-4 flex flex-wrap items-center gap-3 px-4 py-3">
      <button type="submit" className="btn btn-primary" disabled={!canSave}>
        {outcome.state === 'saving' ? messages.editor.saving : messages.editor.save}
      </button>
      <SaveOutcome outcome={outcome} restartNeeded={restartNeeded} reload={reload} />
      <Elsewhere issues={elsewhere} />
    </div>
  );
}

function SaveOutcome({ outcome, restartNeeded, reload }: Omit<SaveBarProps, 'canSave' | 'elsewhere'>) {
  const messages = useMessages();
  if (outcome.state === 'saved')
    return <p className="text-14">{restartNeeded ? messages.settings.savedForRestart : messages.settings.saved}</p>;
  if (outcome.state === 'failed')
    return (
      <p role="alert" className="text-14">
        {outcome.message}
      </p>
    );
  if (outcome.state !== 'conflict') return null;
  return (
    <>
      <p role="alert" className="text-14">
        {messages.settings.conflict}
      </p>
      <button type="button" className="btn btn-sm" onClick={reload}>
        {messages.editor.reload}
      </button>
    </>
  );
}

/** Each refusal with its key. */
function Elsewhere({ issues }: { issues: ConfigIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="w-full text-13 leading-snug">
      {issues.map((issue) => (
        <li key={`${issue.path.join('.')} ${issue.message}`} className="flex gap-2">
          <code className="font-code">{issue.path.join('.')}</code>
          <span className="text-stamp">{issue.message}</span>
        </li>
      ))}
    </ul>
  );
}
