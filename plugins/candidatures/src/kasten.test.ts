// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { connect } from './kasten';

const INIT = {
  type: 'init',
  apiVersion: 1,
  locale: 'fr',
  settings: { tabLabel: 'Candidatures', folder: 'Jobs' },
  tokens: {
    colors: { ink: 'rgb(1, 2, 3)' },
    statusColors: {},
    fonts: { grotesk: 'Grotesk, sans-serif' },
    typefaces: [],
  },
};

/** Kasten's side of the channel: answers each request with what `answer` gives for it. */
function kastenSide(answer: (request: { id: number; type: string }) => { status: number; body: unknown }) {
  const channel = new MessageChannel();
  const seen: unknown[] = [];
  channel.port1.onmessage = ({ data }: MessageEvent<{ id: number; type: string }>) => {
    seen.push(data);
    channel.port1.postMessage({ id: data.id, ...answer(data) });
  };
  window.dispatchEvent(new MessageEvent('message', { data: INIT, ports: [channel.port2] }));
  return { seen, close: () => channel.port1.close() };
}

afterEach(() => document.documentElement.removeAttribute('style'));

describe('connect', () => {
  it('waits for init, then answers each request with the reply of the same id', async () => {
    const connected = connect(window);
    const kasten = kastenSide((request) => ({ status: 200, body: { echo: request.type } }));
    const connection = await connected;
    expect(connection.init.settings.folder).toBe('Jobs');
    const [first, second] = await Promise.all([
      connection.request({ type: 'listNotes' }),
      connection.request({ type: 'readNote', path: 'Jobs/Acme.md' }),
    ]);
    expect(first).toEqual({ status: 200, body: { echo: 'listNotes' } });
    expect(second).toEqual({ status: 200, body: { echo: 'readNote' } });
    expect(kasten.seen).toEqual([
      { id: 1, type: 'listNotes' },
      { id: 2, type: 'readNote', path: 'Jobs/Acme.md' },
    ]);
    kasten.close();
  });

  it("sets the tokens under the design system's own names, so var(--color-ink) reads as in Kasten", async () => {
    const connected = connect(window);
    const kasten = kastenSide(() => ({ status: 200, body: null }));
    await connected;
    const style = document.documentElement.style;
    expect(style.getPropertyValue('--color-ink')).toBe('rgb(1, 2, 3)');
    expect(style.getPropertyValue('--font-grotesk')).toBe('Grotesk, sans-serif');
    kasten.close();
  });

  it('ignores a message that is not init, or that comes without a port', async () => {
    const connected = connect(window);
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'other' } }));
    window.dispatchEvent(new MessageEvent('message', { data: INIT }));
    const kasten = kastenSide(() => ({ status: 200, body: null }));
    expect((await connected).init.locale).toBe('fr');
    kasten.close();
  });
});
