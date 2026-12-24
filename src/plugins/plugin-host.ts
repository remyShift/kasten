import type { PluginAnswer } from './plugin-answers';

/**
 * What the host of a plugin does with its requests (ADR 0031, 0035), the site's tab or another
 * (ADR 0049): those about notes go to what answers them, the navigations are the host's own.
 */

const NOTE_REQUESTS = new Set(['listNotes', 'readNote', 'setProperties', 'setBody', 'createNote']);
const OK = 200;
const SERVICE_UNAVAILABLE = 503;

export interface PluginHost {
  request: (request: unknown) => Promise<PluginAnswer>;
  openNote: (path: string) => void;
  openLink: (url: string) => void;
}

export type HostRequest = { type: string } & Record<string, unknown>;

const refused = (error: string): PluginAnswer => ({ status: 400, body: { error } });
const DONE: PluginAnswer = { status: OK, body: null };

export async function answerFromHost(request: HostRequest, host: PluginHost): Promise<PluginAnswer> {
  if (NOTE_REQUESTS.has(request.type)) return relay(request, host);
  if (request.type === 'openNote') return openNote(request.path, host);
  if (request.type === 'openWikilink') return openWikilink(request, host);
  if (request.type === 'openLink') return openLink(request.url, host);
  return refused(`unknown request ${request.type}`);
}

/** A server that does not answer (stopped, restarting) still gets the plugin an answer, never a wait. */
async function relay(request: HostRequest, host: PluginHost): Promise<PluginAnswer> {
  try {
    return await host.request(request);
  } catch {
    return { status: SERVICE_UNAVAILABLE, body: { error: 'Kasten did not answer' } };
  }
}

function openNote(path: unknown, host: PluginHost): PluginAnswer {
  if (typeof path !== 'string' || !path) return refused('openNote needs a path');
  host.openNote(path);
  return DONE;
}

/** The note may be outside the plugin's folder: the plugin hears that it opened, not where it is. */
async function openWikilink(request: HostRequest, host: PluginHost): Promise<PluginAnswer> {
  const found = await relay(request, host);
  return found.status === OK ? openNote((found.body as { path: string }).path, host) : found;
}

function openLink(url: unknown, host: PluginHost): PluginAnswer {
  if (!isWebAddress(url)) return refused('openLink opens an http or https address only');
  host.openLink(url);
  return DONE;
}

function isWebAddress(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}
