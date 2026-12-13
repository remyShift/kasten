import { describe, expect, it } from 'vitest';
import { VAULT_NOT_OPEN } from './vault-guard';

// No vault was ever opened in this test file: the index is not there, as when the app starts without one.
const routes = {
  search: await import('./search/route'),
  notes: await import('./notes/route'),
  vaultFile: await import('./vault-file/route'),
  daily: await import('./daily/today/route'),
  archivist: await import('./archivist/route'),
  projects: await import('./projects/route'),
  template: await import('./projects/template/route'),
  generalTemplate: await import('./projects/general-template/route'),
  obsidianView: await import('./projects/obsidian-view/route'),
  tasks: await import('./tasks/route'),
  capture: await import('./capture/route'),
  drafts: await import('./drafts/route'),
};

const request = (method: string, body?: unknown) =>
  new Request('http://localhost/api/x?path=Note.md&q=note', {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe('the routes that need the vault, while none is open (ADR 0023)', () => {
  it('each answer 503 and say a vault must be chosen, instead of failing on the missing index', async () => {
    const calls: [string, () => Promise<Response>][] = [
      ['search', () => routes.search.GET(request('GET'))],
      ['note read', () => routes.notes.GET(request('GET'))],
      ['note save', () => routes.notes.PUT(request('PUT', { body: '', version: '0'.repeat(64) }))],
      ['vault file', () => routes.vaultFile.GET(request('GET'))],
      ['daily', () => routes.daily.POST()],
      ['archivist', () => routes.archivist.POST(request('POST', { question: 'q', mode: 'search' }))],
      ['project created', () => routes.projects.POST(request('POST', { name: 'P' }))],
      ['project changed', () => routes.projects.PATCH(request('PATCH', {}))],
      ['task template', () => routes.template.POST(request('POST', {}))],
      ['general task template', () => routes.generalTemplate.POST()],
      ['obsidian view', () => routes.obsidianView.POST(request('POST', {}))],
      ['task changed', () => routes.tasks.PATCH(request('PATCH', {}))],
      ['task created', () => routes.tasks.POST(request('POST', {}))],
      ['task deleted', () => routes.tasks.DELETE(request('DELETE', {}))],
      ['capture', () => routes.capture.POST(request('POST', { title: 't', text: '' }))],
      ['draft', () => routes.drafts.POST(request('POST', { title: 't', body: '' }))],
    ];
    for (const [name, call] of calls) {
      const response = await call();
      expect({ name, status: response.status }).toEqual({ name, status: 503 });
      expect(await response.json()).toEqual({ error: VAULT_NOT_OPEN });
    }
  });
});
