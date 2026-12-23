import { useState, type FormEvent } from 'react';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { MAX_QUESTION_LENGTH } from '@/shared/limits';
import type { AskedQuestion } from './archivist-host';

export interface QuestionFormProps {
  modes: string[];
  first: AskedQuestion;
  focused: boolean;
  busy: boolean;
  ask: (asked: AskedQuestion) => void;
  stop: () => void;
}

export function QuestionForm({ modes, first, focused, busy, ask, stop }: QuestionFormProps) {
  const texts = useSharedMessages().archivist;
  const [question, setQuestion] = useState(first.question);
  const [mode, setMode] = useState(first.mode);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (question.trim()) ask({ question: question.trim(), mode });
  }

  return (
    <form
      className="paper ruled margin-rule bg-position-[0_14px] pt-3.5 pr-9 pb-7 pl-19 max-md:pr-4.5 max-md:pl-10 max-md:[--margin-rule:24px]"
      onSubmit={onSubmit}
    >
      <div className="flex justify-between gap-2 text-13 leading-rule text-muted">
        <span>{texts.label}</span>
      </div>
      <label htmlFor="question" className="mt-1 block font-grotesk text-28 leading-10 font-bold">
        {texts.question}
      </label>
      <input
        id="question"
        className="line-input mt-2"
        maxLength={MAX_QUESTION_LENGTH}
        value={question}
        placeholder={texts.placeholder}
        onChange={(event) => setQuestion(event.target.value)}
        autoFocus={focused}
        autoComplete="off"
      />
      <div className="mt-4.5 flex flex-wrap items-center justify-between gap-3">
        <ModeChoice modes={modes} mode={mode} setMode={setMode} />
        <AskOrStop busy={busy} stop={stop} empty={!question.trim()} />
      </div>
    </form>
  );
}

function AskOrStop({ busy, stop, empty }: Pick<QuestionFormProps, 'busy' | 'stop'> & { empty: boolean }) {
  const texts = useSharedMessages().archivist;
  // Distinct keys: reusing the element would turn it into a submit button during the click, asking again.
  return busy ? (
    <button key="stop" type="button" className="btn" onClick={stop}>
      {texts.stop}
    </button>
  ) : (
    <button key="ask" type="submit" className="btn btn-primary" disabled={empty}>
      {texts.ask}
    </button>
  );
}

interface ModeChoiceProps {
  modes: string[];
  mode: string;
  setMode: (mode: string) => void;
}

function ModeChoice({ modes, mode: chosen, setMode }: ModeChoiceProps) {
  const texts = useSharedMessages().archivist;
  return (
    <fieldset className="flex flex-wrap items-center gap-2">
      <legend className="eyebrow float-left mr-1.5 px-0.5">{texts.modeLabel}</legend>
      {modes.map((mode) => (
        <label
          key={mode}
          className="inline-flex cursor-pointer items-center gap-1.5 border border-line bg-card px-2.5 py-1 text-14 has-checked:border-ink [&_input]:accent-accent"
        >
          <input type="radio" name="mode" value={mode} checked={mode === chosen} onChange={() => setMode(mode)} />
          {texts.modes[mode] ?? mode}
        </label>
      ))}
    </fieldset>
  );
}
