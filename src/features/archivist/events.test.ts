import { describe, expect, it } from 'vitest';
import { readEvents } from './events';

function streamOf(...chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(encoder.encode(c));
      controller.close();
    },
  });
}

describe('readEvents', () => {
  it('parses one event per line, whatever the chunk boundaries', async () => {
    const events = [];
    for await (const e of readEvents(
      streamOf('{"type":"text","te', 'xt":"a"}\n{"type":"text","text":"é"}\n', '{"type":"done"'),
    ))
      events.push(e);
    expect(events).toEqual([
      { type: 'text', text: 'a' },
      { type: 'text', text: 'é' },
    ]);
  });
});
