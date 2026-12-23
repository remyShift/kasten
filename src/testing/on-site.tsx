import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { TaskDeletion } from '@/features/projects/peek-data';
import { SiteProjectsHost } from '@/features/projects/SiteProjectsHost';
import type { DateNotation } from '@/shared/dates';
import { I18nProvider } from '@/shared/i18n/I18nProvider';
import type { Language } from '@/shared/i18n/language';

/** Draws a part of the project pages as the site does, its requests going to `fetch` (ADR 0041). */
export function renderOnSite(
  ui: ReactNode,
  {
    deletion = null,
    language = 'fr',
    dateNotation = { format: 'YYYY-MM-DD', locale: 'en' },
  }: { deletion?: TaskDeletion | null; language?: Language; dateNotation?: DateNotation } = {},
) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <I18nProvider language={language}>
      <SiteProjectsHost vaultName="Vault" dateNotation={dateNotation} deletion={deletion}>
        {children}
      </SiteProjectsHost>
    </I18nProvider>
  );
  return render(ui, { wrapper });
}
