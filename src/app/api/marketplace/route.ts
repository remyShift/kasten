import { marketplaceData } from '@/features/settings/marketplace-data';

/** The registry's plugins and whether each is installed (ADR 0033). */
export async function GET() {
  return Response.json(await marketplaceData());
}
