import Form from 'next/form';
import { getMessages } from '@/shared/i18n/server';
import { MAX_QUESTION_LENGTH } from '@/shared/limits';

/** Takes the question to the archivist page, where it is asked with one click. */
export async function AskCard() {
  const t = await getMessages();
  return (
    <Form
      action="/archivist"
      className="paper ruled margin-rule bg-position-[0_16px] pt-4 pr-7 pb-6.5 pl-16 [--margin-rule:44px]"
    >
      <div className="flex flex-wrap justify-between gap-2 text-13 leading-rule text-muted">
        <span>{t.desk.askLabel}</span>
        <span>{t.desk.askHint}</span>
      </div>
      <label htmlFor="ask" className="mt-2 block max-w-[14em] font-grotesk text-32 leading-10 font-bold tracking-tight">
        {t.desk.askTitle}
      </label>
      <input
        id="ask"
        name="q"
        className="line-input mt-3.5"
        placeholder={t.desk.askPlaceholder}
        maxLength={MAX_QUESTION_LENGTH}
        required
        autoComplete="off"
      />
      <button type="submit" className="sr-only">
        {t.desk.askSubmit}
      </button>
    </Form>
  );
}
