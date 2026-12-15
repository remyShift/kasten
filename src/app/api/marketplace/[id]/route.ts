import { installFromRegistry, removeInstalled, type MarketplaceChange } from '@/features/settings/marketplace-data';

const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_UNPROCESSABLE = 422;
const HTTP_BAD_GATEWAY = 502;
const HTTP_INTERNAL_ERROR = 500;

type Refusal = Extract<MarketplaceChange, { ok: false }>['reason'];

const STATUS_OF: Record<Refusal, number> = {
  'not-in-registry': HTTP_NOT_FOUND,
  unreachable: HTTP_BAD_GATEWAY,
  unreadable: HTTP_BAD_GATEWAY,
  'unreadable-archive': HTTP_UNPROCESSABLE,
  'hash-mismatch': HTTP_UNPROCESSABLE,
  'manifest-mismatch': HTTP_UNPROCESSABLE,
  'needs-newer-kasten': HTTP_UNPROCESSABLE,
  'not-installed-here': HTTP_CONFLICT,
  active: HTTP_CONFLICT,
  'write-failed': HTTP_INTERNAL_ERROR,
};

/** Installs the plugin, or updates it, as the registry lists it now (ADR 0033). */
export async function PUT(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return answer(await installFromRegistry(id));
}

/** Removes a plugin installed from the registry, its files unchanged and the config not activating it. */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return answer(await removeInstalled(id));
}

function answer(change: MarketplaceChange): Response {
  if (change.ok) return Response.json({ ok: true });
  return Response.json({ reason: change.reason }, { status: STATUS_OF[change.reason] });
}
