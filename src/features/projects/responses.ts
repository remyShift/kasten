export const HTTP_CREATED = 201;
export const HTTP_BAD_REQUEST = 400;
export const HTTP_NOT_FOUND = 404;
export const HTTP_CONFLICT = 409;
export const HTTP_UNPROCESSABLE = 422;

/** Null when the server could not be reached: a failure like any status `reasons` does not name. */
export function refusalOf<Reason extends string>(
  response: Response | null,
  reasons: Partial<Record<number, Reason>>,
): Reason | 'failed' {
  return (response ? reasons[response.status] : undefined) ?? 'failed';
}

export function sendJson(url: string, method: 'POST' | 'PATCH' | 'DELETE', body: unknown): Promise<Response | null> {
  return fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(
    () => null,
  );
}
