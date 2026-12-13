import { z } from 'zod';
import { MAX_CAPTURE_LENGTH, MAX_TITLE_LENGTH } from '@/shared/limits';
import { fileCapture } from '../capture/file-capture';
import { vaultNotOpen } from '../vault-guard';

const bodySchema = z.object({ title: z.string().max(MAX_TITLE_LENGTH), body: z.string().max(MAX_CAPTURE_LENGTH) });

export async function POST(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid draft' }, { status: 400 });
  return fileCapture(parsed.data.title, parsed.data.body);
}
