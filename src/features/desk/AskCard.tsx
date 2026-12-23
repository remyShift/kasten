import type { ComponentType, ReactNode } from 'react';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { MAX_QUESTION_LENGTH } from '@/shared/limits';

export interface AskFormProps {
  className: string;
  children: ReactNode;
}

export interface AskCardProps {
  messages: Pick<SharedMessages, 'desk'>;
  /** Once sent, opens the archivist's page on what its field `q` holds. */
  Form: ComponentType<AskFormProps>;
}

/** Takes the question to the archivist's page, where it is asked with one click. */
export function AskCard({ messages: { desk }, Form }: AskCardProps) {
  return (
    <Form className="paper ruled margin-rule bg-position-[0_16px] pt-4 pr-7 pb-6.5 pl-16 [--margin-rule:44px]">
      <div className="flex flex-wrap justify-between gap-2 text-13 leading-rule text-muted">
        <span>{desk.askLabel}</span>
        <span>{desk.askHint}</span>
      </div>
      <label htmlFor="ask" className="mt-2 block max-w-[14em] font-grotesk text-32 leading-10 font-bold tracking-tight">
        {desk.askTitle}
      </label>
      <input
        id="ask"
        name="q"
        className="line-input mt-3.5"
        placeholder={desk.askPlaceholder}
        maxLength={MAX_QUESTION_LENGTH}
        required
        autoComplete="off"
      />
      <button type="submit" className="sr-only">
        {desk.askSubmit}
      </button>
    </Form>
  );
}
