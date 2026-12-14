/**
 * The plugin's side of Kasten's API v1 (ADR 0031): `init` brings a port, every request goes through
 * it with an id, and the reply carrying that id settles it.
 */

export interface Typeface {
  family: string;
  url: string;
  weight: string;
  style: string;
  unicodeRange: string;
}

export interface Init {
  type: 'init';
  apiVersion: number;
  locale: string;
  /** The tab's `tabLabel` and `folder`, and the plugin's own settings. */
  settings: Record<string, string>;
  tokens: {
    colors: Record<string, string>;
    statusColors: Record<string, string>;
    fonts: Record<string, string>;
    typefaces: Typeface[];
  };
}

export interface Answer<T = unknown> {
  status: number;
  body: T;
}

export type Request = { type: string } & Record<string, unknown>;

export interface Kasten {
  init: Init;
  request: <T = unknown>(request: Request) => Promise<Answer<T>>;
}

export function connect(frame: Window): Promise<Kasten> {
  return new Promise((resolve) => {
    const onMessage = (event: MessageEvent) => {
      const port = event.ports[0];
      if (!isInit(event.data) || !port) return;
      frame.removeEventListener('message', onMessage);
      applyTokens(event.data.tokens, frame.document);
      resolve({ init: event.data, request: requester(port) });
    };
    frame.addEventListener('message', onMessage);
  });
}

function requester(port: MessagePort): Kasten['request'] {
  let lastId = 0;
  const pending = new Map<number, (answer: Answer) => void>();
  port.addEventListener('message', ({ data }: MessageEvent<{ id: number } & Answer>) => {
    const { id, ...answer } = data;
    pending.get(id)?.(answer);
    pending.delete(id);
  });
  port.start();
  return <T>(request: Request) =>
    new Promise<Answer<T>>((resolve) => {
      lastId += 1;
      pending.set(lastId, resolve as (answer: Answer) => void);
      port.postMessage({ id: lastId, ...request });
    });
}

/** Under the design system's names, so the plugin's styles read `var(--color-ink)` as Kasten's do. */
function applyTokens(tokens: Init['tokens'], document: Document): void {
  const root = document.documentElement.style;
  for (const [name, value] of Object.entries(tokens.colors)) root.setProperty(`--color-${name}`, value);
  for (const [name, value] of Object.entries(tokens.fonts)) root.setProperty(`--font-${name}`, value);
  // Added, not loaded: as on Kasten's pages, a face's file is fetched only when a character of its
  // unicode range shows, so a family's other subsets stay on the server.
  for (const face of tokens.typefaces) {
    const range = face.unicodeRange ? { unicodeRange: face.unicodeRange } : {};
    document.fonts.add(
      new FontFace(face.family, `url(${face.url})`, { weight: face.weight, style: face.style, ...range }),
    );
  }
}

function isInit(message: unknown): message is Init {
  return typeof message === 'object' && message !== null && 'type' in message && message.type === 'init';
}
