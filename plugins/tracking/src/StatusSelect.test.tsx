// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PluginProvider } from './context';
import { fr } from './i18n/fr';
import type { Answer, Kasten } from './kasten';
import { StatusSelect } from './StatusSelect';

afterEach(cleanup);

function renderSelect(answer: Answer) {
  const request = vi.fn(async () => answer);
  const reload = vi.fn(async () => {});
  const kasten = { init: { locale: 'fr' }, request } as unknown as Kasten;
  render(
    <PluginProvider plugin={{ kasten, messages: fr, reload }}>
      <StatusSelect
        path="Jobs/Acme.md"
        title="Acme"
        status="Applied"
        rawStatus="Applied"
        columns={['Found', 'Applied', 'Interview']}
        colors={{}}
      />
    </PluginProvider>,
  );
  const select = screen.getByRole('combobox', { name: fr.pinned.statusOf('Acme') });
  return { request, reload, select, user: userEvent.setup() };
}

describe('StatusSelect in the plugin', () => {
  it('asks Kasten to change the status against the one the note wrote, then reads the folder again', async () => {
    const { request, reload, select, user } = renderSelect({ status: 200, body: { ok: true } });
    await user.selectOptions(select, 'Interview');
    expect(request).toHaveBeenCalledWith({
      type: 'setProperties',
      path: 'Jobs/Acme.md',
      set: { status: 'Interview' },
      expect: { status: 'Applied' },
    });
    expect(reload).toHaveBeenCalledOnce();
  });

  it('shows the status found on disk when it changed meanwhile, and writes nothing over it', async () => {
    const { reload, select, user } = renderSelect({ status: 409, body: { properties: { status: 'Found' } } });
    await user.selectOptions(select, 'Interview');
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', fr.pinned.conflict('Found'));
    expect(select).toHaveProperty('value', 'Found');
    expect(reload).not.toHaveBeenCalled();
  });

  it('says the note is gone, or that the change failed, and puts the status back', async () => {
    const gone = renderSelect({ status: 404, body: { error: 'gone' } });
    await gone.user.selectOptions(gone.select, 'Interview');
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', fr.pinned.gone);
    expect(gone.select).toHaveProperty('value', 'Applied');
    cleanup();
    const down = renderSelect({ status: 503, body: { error: 'Kasten did not answer' } });
    await down.user.selectOptions(down.select, 'Interview');
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', fr.pinned.failed);
    cleanup();
    const rewritten = renderSelect({ status: 409, body: { error: 'the note kept changing' } });
    await rewritten.user.selectOptions(rewritten.select, 'Interview');
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', fr.pinned.failed);
    expect(rewritten.select, 'a conflict without the properties found wrote nothing').toHaveProperty(
      'value',
      'Applied',
    );
  });
});
