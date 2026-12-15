import { z } from 'zod';

/**
 * What the tab's page does with a message from its plugin's port (ADR 0031, 0035): the requests about
 * notes go to the server, which holds the folder and the API version; the navigations are Kasten's own,
 * so the frame never has to leave its page.
 */

const SERVER_REQUESTS = new Set(['listNotes', 'readNote', 'setProperties', 'setBody', 'createNote']);
const OK = 200;
const SERVICE_UNAVAILABLE = 503;

const messageSchema = z.looseObject({ id: z.number().int(), type: z.string() });

export interface BridgeReply {
  id: number;
  status: number;
  body: unknown;
}

export interface BridgeDeps {
  request: (body: unknown) => Promise<{ status: number; body: unknown }>;
  openNote: (path: string) => void;
  openLink: (url: string) => void;
}

const refused = (id: number, error: string): BridgeReply => ({ id, status: 400, body: { error } });
const done = (id: number): BridgeReply => ({ id, status: OK, body: null });

export async function answerFrameMessage(message: unknown, deps: BridgeDeps): Promise<BridgeReply | null> {
  const parsed = messageSchema.safeParse(message);
  if (!parsed.success) return null;
  const { id, ...request } = parsed.data;
  if (SERVER_REQUESTS.has(request.type)) return relay(id, request, deps);
  if (request.type === 'openNote') return openNote(id, request.path, deps);
  if (request.type === 'openWikilink') return openWikilink(id, request, deps);
  if (request.type === 'openLink') return openLink(id, request.url, deps);
  return refused(id, `unknown request ${request.type}`);
}

/** A server that does not answer (stopped, restarting) still gets the plugin an answer, never a wait. */
async function relay(id: number, request: unknown, deps: BridgeDeps): Promise<BridgeReply> {
  try {
    return { id, ...(await deps.request(request)) };
  } catch {
    return { id, status: SERVICE_UNAVAILABLE, body: { error: 'Kasten did not answer' } };
  }
}

function openNote(id: number, path: unknown, deps: BridgeDeps): BridgeReply {
  if (typeof path !== 'string' || !path) return refused(id, 'openNote needs a path');
  deps.openNote(path);
  return done(id);
}

/** The note may be outside the plugin's folder: the plugin hears that it opened, not where it is. */
async function openWikilink(id: number, request: unknown, deps: BridgeDeps): Promise<BridgeReply> {
  const found = await relay(id, request, deps);
  return found.status === OK ? openNote(id, (found.body as { path: string }).path, deps) : found;
}

function openLink(id: number, url: unknown, deps: BridgeDeps): BridgeReply {
  if (!isWebAddress(url)) return refused(id, 'openLink opens an http or https address only');
  deps.openLink(url);
  return done(id);
}

function isWebAddress(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}
