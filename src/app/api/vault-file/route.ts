import { readVaultFile } from '@/features/note/vault-file';
import { getIndex } from '@/vault-index/index-service';
import { vaultNotOpen } from '../vault-guard';

export async function GET(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const path = new URL(request.url).searchParams.get('path') ?? '';
  const { settings, attachments } = getIndex();
  const file = await readVaultFile(settings.vaultDir, attachments, path);
  if (!file) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(file.body), {
    headers: {
      'Content-Type': file.contentType,
      'Cache-Control': 'private, max-age=60',
      // SVG files from the vault must not run scripts in the app's origin, nor be framed by another site.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox; frame-ancestors 'none'",
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
