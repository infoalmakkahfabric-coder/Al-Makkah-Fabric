export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const rawBase = String(import.meta.env?.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return rawBase ? `${rawBase}${normalizedPath}` : normalizedPath;
}

export class ApiRequestError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.details = details;
  }
}

export async function safeParseJsonResponse<T = unknown>(
  res: Response,
  options?: { allowEmpty?: boolean }
): Promise<T> {
  const allowEmpty = options?.allowEmpty ?? false;
  const contentType = (res.headers.get('content-type') || '').toLowerCase();

  if (res.status === 204 || res.status === 205) {
    if (!res.ok) {
      throw new ApiRequestError(`Request failed (${res.status})`, res.status);
    }
    return {} as T;
  }

  let rawText = '';
  try {
    rawText = await res.text();
  } catch (err) {
    throw new ApiRequestError(
      err instanceof Error ? err.message : 'সার্ভারের উত্তর পড়তে সমস্যা হয়েছে।',
      res.status
    );
  }

  const trimmed = rawText.trim();
  const looksLikeJson =
    contentType.includes('application/json') ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[');

  let parsed: unknown = null;
  if (trimmed.length > 0 && looksLikeJson) {
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      if (!res.ok) {
        throw new ApiRequestError(
          `সার্ভার ত্রুটি (${res.status}): অবৈধ JSON উত্তর এসেছে।`,
          res.status
        );
      }
      throw new ApiRequestError('সার্ভার থেকে অবৈধ JSON তথ্য পাওয়া গেছে।', res.status);
    }
  }

  if (!res.ok) {
    const errObj =
      parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    const message =
      (typeof errObj?.error === 'string' && errObj.error) ||
      (typeof errObj?.message === 'string' && errObj.message) ||
      (typeof errObj?.providerMessage === 'string' && errObj.providerMessage) ||
      (res.status === 404 && !looksLikeJson
        ? 'API ব্যাকএন্ড সার্ভার পাওয়া যায়নি (HTTP 404) — স্ট্যাটিক হোস্টিংয়ে (যেমন Netlify) Node.js ব্যাকএন্ড বা VITE_API_BASE_URL যুক্ত না থাকলে এই এরর আসে।'
        : `সার্ভার অনুরোধ ব্যর্থ হয়েছে (HTTP ${res.status})`);
    throw new ApiRequestError(message, res.status, parsed ?? trimmed.slice(0, 200));
  }

  if (trimmed.length === 0) {
    if (allowEmpty) {
      return {} as T;
    }
    throw new ApiRequestError('সার্ভার থেকে কোনো ডেটা পাওয়া যায়নি (Empty response)।', res.status);
  }

  if (parsed === null) {
    throw new ApiRequestError(
      'সার্ভার থেকে JSON-এর বদলে অন্য ফরম্যাটের উত্তর এসেছে।',
      res.status,
      trimmed.slice(0, 200)
    );
  }

  return parsed as T;
}

export async function safeFetchJson<T = unknown>(
  url: string,
  init?: RequestInit & { allowEmpty?: boolean }
): Promise<T> {
  const { allowEmpty, headers, body, ...rest } = init || {};
  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has('Accept')) {
    mergedHeaders.set('Accept', 'application/json');
  }
  if (body !== undefined && !mergedHeaders.has('Content-Type')) {
    mergedHeaders.set('Content-Type', 'application/json');
  }

  const targetUrl = resolveApiUrl(url);

  let res: Response;
  try {
    res = await fetch(targetUrl, {
      ...rest,
      headers: mergedHeaders,
      ...(body !== undefined ? { body } : {}),
    });
  } catch (err) {
    throw new ApiRequestError(
      err instanceof Error
        ? `নেটওয়ার্ক সংযোগ ব্যর্থ হয়েছে: ${err.message}`
        : 'সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।',
      0
    );
  }

  return safeParseJsonResponse<T>(res, { allowEmpty });
}
