import { z } from 'zod';
import { fileCapture } from '../capture/file-capture';
import { vaultNotOpen } from '../vault-guard';

const bodySchema = z.object({ title: z.string().max(500), body: z.string().max(200_000) });

/** Files an accepted Draft into the Capture folder, like a Capture. */
export async function POST(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid draft' }, { status: 400 });
  return fileCapture(parsed.data.title, parsed.data.body);
}
