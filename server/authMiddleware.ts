import { NextFunction, Request, Response } from 'express';
import { getFirebaseAdminAuth } from './firebaseAdmin';

export interface VerifiedAuthUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

export interface AuthenticatedRequest extends Request {
  authUser?: VerifiedAuthUser;
  authToken?: string;
}

export interface DecodedTokenLike {
  uid: string;
  email?: string;
  email_verified?: boolean;
}

export interface FirebaseAuthMiddlewareOptions {
  requireEmailVerified?: boolean;
  /**
   * Optional verifier injection for automated unit tests only.
   * Defaults to real Firebase Admin SDK `verifyIdToken`.
   */
  verifyIdToken?: (token: string) => Promise<DecodedTokenLike>;
}

const CLIENT_UID_KEYS = ['uid', 'userId', 'targetUid', 'targetUserId', 'ownerId'] as const;

function extractBearerToken(headerValue?: string): string | null {
  if (!headerValue || typeof headerValue !== 'string') return null;
  const match = /^Bearer\s+([A-Za-z0-9\-._~+/]+=*)$/i.exec(headerValue.trim());
  if (!match || !match[1]) return null;
  const token = match[1].trim();
  if (token.length < 20 || token.length > 8192) return null;
  return token;
}

function findMismatchedClientUid(req: Request, verifiedUid: string): string | null {
  const sources: Array<Record<string, unknown> | undefined> = [
    req.params as Record<string, unknown> | undefined,
    req.query as Record<string, unknown> | undefined,
    req.body && typeof req.body === 'object' && !Array.isArray(req.body)
      ? (req.body as Record<string, unknown>)
      : undefined,
  ];

  for (const source of sources) {
    if (!source) continue;
    for (const key of CLIENT_UID_KEYS) {
      const val = source[key];
      if (typeof val === 'string' && val.trim().length > 0 && val.trim() !== verifiedUid) {
        return val.trim();
      }
    }
  }
  return null;
}

/**
 * Verifies that a target user ID matches the authenticated request's verified Firebase UID.
 * Always use this helper in any route that accesses user-owned records.
 */
export function assertOwnResourceAccess(
  req: AuthenticatedRequest,
  targetUserId: string
): boolean {
  return Boolean(req.authUser?.uid && req.authUser.uid === targetUserId);
}

/**
 * Reusable server-side Firebase Authentication middleware.
 * - Verifies Firebase ID token from `Authorization: Bearer <token>` via Firebase Admin SDK
 * - Rejects missing, malformed, invalid, or expired tokens with HTTP 401
 * - Enforces `email_verified === true` (matching Firestore rules) with HTTP 401
 * - Rejects cross-user UID spoofing in params/query/body with HTTP 403
 * - Derives `req.authUser.uid` strictly from the verified token
 */
export function createFirebaseAuthMiddleware(options: FirebaseAuthMiddlewareOptions = {}) {
  const requireEmailVerified = options.requireEmailVerified ?? true;
  const verifyFn =
    options.verifyIdToken ??
    (async (token: string): Promise<DecodedTokenLike> => {
      const adminAuth = getFirebaseAdminAuth();
      return adminAuth.verifyIdToken(token);
    });

  return async function firebaseAuthMiddleware(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      res.status(401).json({
        error: 'Authentication required. Please sign in to continue.',
      });
      return;
    }

    let decoded: DecodedTokenLike;
    try {
      decoded = await verifyFn(token);
    } catch {
      res.status(401).json({
        error: 'Invalid or expired authentication token. Please sign in again.',
      });
      return;
    }

    if (!decoded || typeof decoded.uid !== 'string' || !decoded.uid.trim()) {
      res.status(401).json({
        error: 'Invalid authentication token.',
      });
      return;
    }

    const isEmailVerified = decoded.email_verified === true;
    if (requireEmailVerified && !isEmailVerified) {
      res.status(401).json({
        error: 'Email verification is required before accessing FitMind AI services.',
      });
      return;
    }

    const verifiedUid = decoded.uid.trim();
    const mismatched = findMismatchedClientUid(req, verifiedUid);
    if (mismatched) {
      res.status(403).json({
        error: 'Access denied. You can only access your own account records.',
      });
      return;
    }

    req.authUser = {
      uid: verifiedUid,
      email: typeof decoded.email === 'string' ? decoded.email : null,
      emailVerified: isEmailVerified,
    };
    req.authToken = token;
    next();
  };
}

export const requireFirebaseAuth = createFirebaseAuthMiddleware({
  requireEmailVerified: true,
});
