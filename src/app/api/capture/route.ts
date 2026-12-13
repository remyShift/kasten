import { z } from 'zod';
import { fileCapture } from './file-capture';
import { vaultNotOpen } from '../vault-guard';

const bodySchema = z.object({ title: z.string().max(500), text: z.string().max(200_000) });

/** Files a quick Capture into the Capture folder. */
export async function POST(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid capture' }, { status: 400 });
  return fileCapture(parsed.data.title, parsed.data.text);
}
