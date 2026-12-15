import { marketplaceData } from '@/features/settings/marketplace-data';
import { isOwnPageRequest } from '@/shared/loopback';

const HTTP_FORBIDDEN = 403;

/**
 * The registry's plugins and whether each is installed (ADR 0033). Asking for them fetches the
 * registry, which only the user opening it on the settings page may do: another site's page cannot.
 */
export async function GET(request: Request) {
  if (!isOwnPageRequest(request.headers.get('sec-fetch-site')))
    return Response.json({ error: 'only Kasten’s own pages open the registry' }, { status: HTTP_FORBIDDEN });
  return Response.json(await marketplaceData());
}
