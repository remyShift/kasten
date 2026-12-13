export const HTTP_CREATED = 201;
export const HTTP_BAD_REQUEST = 400;
export const HTTP_NOT_FOUND = 404;
export const HTTP_CONFLICT = 409;
export const HTTP_UNPROCESSABLE = 422;

export function refusal(
  status: number | undefined,
  messages: Partial<Record<number, string>>,
  fallback: string,
): string {
  return (status === undefined ? undefined : messages[status]) ?? fallback;
}

export function sendJson(url: string, method: 'POST' | 'PATCH' | 'DELETE', body: unknown): Promise<Response | null> {
  return fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(
    () => null,
  );
}
