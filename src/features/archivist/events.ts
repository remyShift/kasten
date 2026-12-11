import type { ArchivistEvent } from '@/archivist/ask';

/** The events of an archivist response, one JSON object per line. An unfinished last line is dropped. */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ArchivistEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    pending += decoder.decode(read.value, { stream: true });
    const lines = pending.split('\n');
    pending = lines.pop() ?? '';
    for (const line of lines) if (line.trim()) yield JSON.parse(line) as ArchivistEvent;
  }
}
