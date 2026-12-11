// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/shared/i18n/I18nProvider';
import type { Language } from '@/shared/i18n/language';
import { LanguageToggle } from './LanguageToggle';

const setLanguage = vi.fn(async (language: Language) => void language);
vi.mock('@/shared/i18n/actions', () => ({ setLanguage: (language: Language) => setLanguage(language) }));

afterEach(() => {
  cleanup();
  setLanguage.mockClear();
});

function renderIn(language: Language) {
  render(
    <I18nProvider language={language}>
      <LanguageToggle />
    </I18nProvider>,
  );
}

describe('LanguageToggle', () => {
  it('shows the current language as pressed, labelled in that language', () => {
    renderIn('fr');
    expect(screen.getByRole('group', { name: 'Langue' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Français' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'English' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('asks the server to switch to the other language', async () => {
    renderIn('fr');
    await userEvent.setup().click(screen.getByRole('button', { name: 'English' }));
    expect(setLanguage).toHaveBeenCalledExactlyOnceWith('en');
  });

  it('does nothing when the current language is picked again', async () => {
    renderIn('en');
    expect(screen.getByRole('group', { name: 'Language' })).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'English' }));
    expect(setLanguage).not.toHaveBeenCalled();
  });
});
