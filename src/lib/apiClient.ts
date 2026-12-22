import { auth } from './firebase';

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

  const executeWithToken = async (forceRefresh: boolean): Promise<Response> => {
    const token = await user.getIdToken(forceRefresh);
    const headers = new Headers(init.headers ?? {});
    headers.set('Authorization', `Bearer ${token}`);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(input, {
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
