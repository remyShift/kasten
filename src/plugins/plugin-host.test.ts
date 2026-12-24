import { describe, expect, it, vi } from 'vitest';
import { answerFromHost, type PluginHost } from './plugin-host';

const host = (): PluginHost => ({
  request: vi.fn(async () => ({ status: 200, body: { path: 'Private/Diary.md' } })),
  openNote: vi.fn(),
  openLink: vi.fn(),
});

describe('what a host does with a request of its plugin', () => {
  it('opens a web address, and nothing else', async () => {
    const opening = host();
    const open = (url: unknown) => answerFromHost({ type: 'openLink', url }, opening);
    expect(await open('https://acme.test/job')).toEqual({ status: 200, body: null });
    for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'obsidian://open', 'not a url', 42])
      expect(await open(url), String(url)).toMatchObject({ status: 400 });
    expect(opening.openLink).toHaveBeenCalledExactlyOnceWith('https://acme.test/job');
  });

  it('opens the note a link leads to, without telling the plugin which one', async () => {
    const opening = host();
    const answer = await answerFromHost({ type: 'openWikilink', path: 'Jobs/Acme.md', target: 'Diary' }, opening);
    expect(answer).toEqual({ status: 200, body: null });
    expect(opening.openNote).toHaveBeenCalledWith('Private/Diary.md');
  });
});
