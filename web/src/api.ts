export const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export type JsonResult<T> =
  | { ok: true; data: T; status: number }
  | { ok: false; error: string; status: number };

/** Parse a response body as JSON without throwing on empty or non-JSON bodies (e.g. HTTP 502 HTML pages). */
export async function readJson<T = unknown>(res: Response): Promise<JsonResult<T>> {
  try {
    const text = await res.text();
    return { ok: true, data: JSON.parse(text) as T, status: res.status };
  } catch {
    return {
      ok: false,
      error: `Server returned an unreadable response (HTTP ${res.status})`,
      status: res.status,
    };
  }
}

/** fetch the API and parse JSON. Throws an Error with a user-readable message on network or parse failure. */
export async function requestJson<T = unknown>(
  path: string,
  init?: RequestInit
): Promise<{ res: Response; data: T }> {
  let res: Response;
  try {
    res = await fetch(apiUrl(path), init);
  } catch {
    throw new Error('Could not reach the API server. Check your connection and try again.');
  }
  const parsed = await readJson<T>(res);
  if (!parsed.ok) throw new Error(parsed.error);
  return { res, data: parsed.data };
}
