import { describe, expect, it, vi } from 'vitest';
import type { PluginHost } from '@/plugins/plugin-host';
import { answerFrameMessage } from './plugin-bridge';

function deps(): PluginHost & { calls: unknown[] } {
  const calls: unknown[] = [];
  return {
    calls,
    request: vi.fn(async (body: unknown) => {
      calls.push(body);
      return { status: 200, body: { notes: [] } };
    }),
    openNote: vi.fn(),
    openLink: vi.fn(),
  };
}

describe('answerFrameMessage', () => {
  it.each(['listNotes', 'readNote', 'setProperties', 'setBody', 'createNote'])(
    'relays %s to the server and answers with its reply',
    async (type) => {
      const bridge = deps();
      const reply = await answerFrameMessage({ id: 7, type, path: 'Jobs/Acme.md' }, bridge);
      expect(bridge.calls).toEqual([{ type, path: 'Jobs/Acme.md' }]);
      expect(reply).toEqual({ id: 7, status: 200, body: { notes: [] } });
    },
  );

  it('answers a request the server never got, so the plugin can say so instead of waiting', async () => {
    const bridge = deps();
    bridge.request = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await answerFrameMessage({ id: 4, type: 'listNotes' }, bridge)).toEqual({
      id: 4,
      status: 503,
      body: { error: expect.any(String) },
    });
  });

  it("opens a note in Kasten's own router", async () => {
    const bridge = deps();
    const reply = await answerFrameMessage({ id: 1, type: 'openNote', path: 'Jobs/Acme.md' }, bridge);
    expect(bridge.openNote).toHaveBeenCalledWith('Jobs/Acme.md');
    expect(reply).toEqual({ id: 1, status: 200, body: null });
  });

  it('opens the note a link leads to, without telling the plugin which one', async () => {
    const bridge = deps();
    bridge.request = vi.fn(async () => ({ status: 200, body: { path: 'Private/Diary.md' } }));
    const message = { id: 5, type: 'openWikilink', path: 'Jobs/Acme.md', target: 'Diary' };
    expect(await answerFrameMessage(message, bridge)).toEqual({ id: 5, status: 200, body: null });
    expect(bridge.request).toHaveBeenCalledWith({ type: 'openWikilink', path: 'Jobs/Acme.md', target: 'Diary' });
    expect(bridge.openNote).toHaveBeenCalledWith('Private/Diary.md');
  });

  it('opens nothing for a link the server refuses, and gives the plugin its answer', async () => {
    const bridge = deps();
    bridge.request = vi.fn(async () => ({ status: 404, body: { error: 'the link leads to no note' } }));
    const message = { id: 6, type: 'openWikilink', path: 'Jobs/Acme.md', target: 'Nowhere' };
    expect(await answerFrameMessage(message, bridge)).toEqual({
      id: 6,
      status: 404,
      body: { error: 'the link leads to no note' },
    });
    expect(bridge.openNote).not.toHaveBeenCalled();
  });

  it('opens a web address in a new tab, and nothing else', async () => {
    const bridge = deps();
    expect(await answerFrameMessage({ id: 1, type: 'openLink', url: 'https://acme.test/job' }, bridge)).toMatchObject({
      status: 200,
    });
    expect(bridge.openLink).toHaveBeenCalledWith('https://acme.test/job');
    for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'not a url', 42]) {
      expect(await answerFrameMessage({ id: 2, type: 'openLink', url }, bridge), String(url)).toMatchObject({
        status: 400,
      });
    }
    expect(bridge.openLink).toHaveBeenCalledTimes(1);
  });

  it('refuses a request it does not know without reaching the server', async () => {
    const bridge = deps();
    expect(await answerFrameMessage({ id: 3, type: 'deleteNote', path: 'Jobs/Acme.md' }, bridge)).toMatchObject({
      id: 3,
      status: 400,
    });
    expect(bridge.calls).toEqual([]);
  });

  it('ignores a message that carries no request id, since nothing could wait for its answer', async () => {
    const bridge = deps();
    for (const message of [null, 'listNotes', { type: 'listNotes' }, { id: 'x', type: 'listNotes' }]) {
      expect(await answerFrameMessage(message, bridge)).toBeNull();
    }
    expect(bridge.calls).toEqual([]);
  });
});
