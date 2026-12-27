import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Workplace } from './claude-answerer';

export async function enterEmptyFolder(): Promise<Workplace> {
  const folder = await mkdtemp(join(tmpdir(), 'kasten-archivist-'));
  return { folder, leave: () => rm(folder, { recursive: true, force: true }) };
}
