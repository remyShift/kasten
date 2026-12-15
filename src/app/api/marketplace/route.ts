import { marketplaceData } from '@/features/settings/marketplace-data';

/** The registry's plugins and whether each is installed (ADR 0032). */
export async function GET() {
  return Response.json(await marketplaceData());
}
