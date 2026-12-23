import type { Answerer } from './answerer';
import { promptFor, systemPrompt, type ArchivistContext } from './context';
import { linesOf } from './lines';

export interface LocalModel {
  url: string;
  model: string;
  options?: Record<string, unknown>;
  instructions?: string;
}

const MAX_ERROR_CHARS = 500;
const FIELD = 'data:';
const END = '[DONE]';

interface StreamedEvent {
  error?: { message?: string };
  choices?: { delta?: { content?: string | null } }[];
}

/** Any OpenAI-compatible chat completions endpoint, streamed as server-sent events. */
export function createLocalAnswerer(local: LocalModel): Answerer {
  return {
    async *answer(context, signal) {
      const response = await fetch(local.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(requestFor(local, context)),
        signal,
      });
      if (!response.ok || !response.body) {
        const reason = (await response.text()).slice(0, MAX_ERROR_CHARS);
        throw new Error(`The local model answered ${response.status}: ${reason}`);
      }
      yield* textsIn(response.body);
      signal.throwIfAborted();
    },
  };
}

function requestFor({ model, options = {}, instructions = '' }: LocalModel, context: ArchivistContext) {
  return {
    temperature: 0.2,
    // The config's extra fields may change the defaults above, never the model, the streaming or the messages.
    ...options,
    // Only the config's `model` names the model: an empty one leaves the endpoint's default.
    model: model || undefined,
    stream: true,
    messages: [
      { role: 'system', content: systemPrompt(instructions) },
      { role: 'user', content: promptFor(context) },
    ],
  };
}

async function* textsIn(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  for await (const line of linesOf(decoded(body))) {
    if (!line.startsWith(FIELD)) continue; // comments, event names, blank separators
    const sent = line.slice(FIELD.length).trim();
    if (sent === END) return;
    const event = JSON.parse(sent) as StreamedEvent;
    if (event.error) throw new Error(`The local model failed: ${event.error.message ?? sent}`);
    // Reasoning models also stream `reasoning_content`: only the answer is kept.
    const text = event.choices?.[0]?.delta?.content;
    if (text) yield text;
  }
}

async function* decoded(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  const reader = body.getReader();
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    yield decoder.decode(read.value, { stream: true });
  }
  yield decoder.decode();
}
