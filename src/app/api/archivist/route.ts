import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { answererFor } from '@/archivist/answerer';
import { ask } from '@/archivist/ask';
import { configuredSemanticSearch } from '@/archivist/configured-search';
import { buildContext } from '@/archivist/context';
import { enterEmptyFolder } from '@/archivist/empty-folder';
import { openHistory, saveAnswer } from '@/archivist/history';
import { availableModes } from '@/archivist/modes';
import { createLinkResolver } from '@/vault-index/link-resolver';
import { searchAnyWord } from '@/vault-index/graph-queries';
import { MAX_QUESTION_LENGTH } from '@/shared/limits';
import { resolveVaultPath } from '@/shared/resolve-vault-path';
import { getIndex } from '@/vault-index/index-service';
import { vaultNotOpen } from '../vault-guard';
import { pluck } from '@/vault-index/sqlite';

const bodySchema = z.object({ question: z.string().trim().min(1).max(MAX_QUESTION_LENGTH), mode: z.string() });

/** NDJSON events (see `ArchivistEvent`); closing the request stops the model. */
export async function POST(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid question' }, { status: 400 });
  const { db, settings } = getIndex();
  const { question, mode } = parsed.data;
  if (!(availableModes(settings.archivist) as string[]).includes(mode))
    return Response.json({ error: 'mode not configured' }, { status: 400 });

  const stop = new AbortController();
  request.signal.addEventListener('abort', () => stop.abort(), { once: true });
  const resolve = createLinkResolver(pluck(db.prepare('SELECT path FROM notes')).all() as string[]);
  const events = ask(
    question,
    mode,
    {
      context: (q) =>
        buildContext(q, {
          read: (path) => readNote(settings.vaultDir, path),
          semantic: configuredSemanticSearch(settings, db),
          fullText: (text, limit) => searchAnyWord(db, text, limit),
        }),
      answerer: answererFor(mode, settings.archivist, enterEmptyFolder),
      save: (answer) => saveAnswer(openHistory(), answer),
      resolveNote: (target) => resolve(target),
    },
    stop.signal,
  );
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await events.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
    },
    async cancel() {
      stop.abort();
      await events.return(undefined);
    },
  });
  return new Response(stream, {
    headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' },
  });
}

async function readNote(vaultDir: string, path: string): Promise<string | null> {
  const absolute = resolveVaultPath(vaultDir, path);
  return absolute && readFile(absolute, 'utf8');
}
