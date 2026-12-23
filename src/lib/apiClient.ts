import { auth } from './firebase';

function readViteApiBaseUrl(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.VITE_API_BASE_URL?.trim() ?? '';
}

/**
 * Resolves a backend API request URL.
 * - When `VITE_API_BASE_URL` is unset (local single-origin dev), returns `input` unchanged.
 * - When `VITE_API_BASE_URL` is set (e.g., Render backend URL from a Vercel frontend),
 *   validates it is an HTTP(S) URL and prefixes relative `/api/*` paths cleanly.
 */
export function resolveApiUrl(input: string, baseUrlOverride?: string): string {
  if (/^https?:\/\//i.test(input)) {
    return input;
  }

  const rawBase = (baseUrlOverride !== undefined ? baseUrlOverride : readViteApiBaseUrl()).trim();
  if (!rawBase) {
    return input;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawBase);
  } catch {
    throw new Error('Invalid VITE_API_BASE_URL configuration.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('VITE_API_BASE_URL must use https:// or http://.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('VITE_API_BASE_URL cannot contain embedded credentials.');
  }

  const normalizedBase = rawBase.replace(/\/+$/, '');
  const normalizedPath = input.startsWith('/') ? input : `/${input}`;
  return `${normalizedBase}${normalizedPath}`;
}

/**
 * Performs an authenticated fetch to FitMind AI server-side `/api/*` routes.
 * Automatically attaches the current verified Firebase user's ID token in
 * `Authorization: Bearer <idToken>` and retries once with a forced token refresh
 * if the server responds with HTTP 401 (e.g., recently expired token).
 */
export async function authenticatedFetch(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to use FitMind AI services.');
  }
  if (!user.emailVerified) {
    throw new Error('Please verify your email address before using FitMind AI services.');
  }

  const targetUrl = resolveApiUrl(input);

  const executeWithToken = async (forceRefresh: boolean): Promise<Response> => {
    const token = await user.getIdToken(forceRefresh);
    const headers = new Headers(init.headers ?? {});
    headers.set('Authorization', `Bearer ${token}`);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(targetUrl, {
      ...init,
      headers,
    });
  };

  const firstResponse = await executeWithToken(false);
  if (firstResponse.status === 401) {
    return executeWithToken(true);
  }
  return firstResponse;
}
