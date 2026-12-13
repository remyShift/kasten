// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { I18nProvider } from '@/shared/i18n/I18nProvider';
import type { Language } from '@/shared/i18n/language';
import { Archivist, type PastQuestion } from './Archivist';

afterEach(cleanup);

const page = (language: Language, history: PastQuestion[]) => (
  <I18nProvider language={language}>
    <Archivist
      modes={['search']}
      defaultMode="search"
      initialQuestion={null}
      entry={null}
      history={history}
      strictLineBreaks={false}
      dataviewJsKeyword="dataviewjs"
    />
  </I18nProvider>
);

describe('Archivist', () => {
  it('shows the history the server sends after a language switch, not the one it first got', () => {
    const { rerender } = render(page('fr', [{ id: 1, question: 'CQRS ?', mode: 'search', when: '12 déc. · 14:03' }]));
    expect(screen.getByText(/12 déc\. · 14:03/)).toBeTruthy();

    rerender(page('en', [{ id: 1, question: 'CQRS ?', mode: 'search', when: 'Dec 12 · 14:03' }]));
    expect(screen.getByText(/Dec 12 · 14:03 · Search only/)).toBeTruthy();
    expect(screen.queryByText(/12 déc\./)).toBeNull();
  });
});
