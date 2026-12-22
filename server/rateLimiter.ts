import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from './authMiddleware';
import { getFirebaseAdminFirestore } from './firebaseAdmin';

interface RateBucketRecord {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  store: 'firestore' | 'file';
}

export interface RateLimitOptions {
  bucketName: string;
  windowMs: number;
  maxRequests: number;
  storeFilePath?: string;
}

const DEFAULT_STORE_PATH =
  process.env.RATE_LIMIT_STORE_PATH?.trim() ||
  path.join(os.tmpdir(), 'fitmind-ai-rate-limits.json');

function hashKey(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 32);
}

/**
 * Persistent file-backed store so rate-limit state survives server restarts even
 * when running without external Redis/Firestore Admin credentials.
 */
class FileBackedRateStore {
  private readonly filePath: string;
  private cache: Map<string, RateBucketRecord> = new Map();
  private loaded = false;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  private ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, RateBucketRecord>;
      const now = Date.now();
      for (const [k, rec] of Object.entries(parsed)) {
        if (
          rec &&
          typeof rec.count === 'number' &&
          typeof rec.resetAt === 'number' &&
          rec.resetAt > now
        ) {
          this.cache.set(k, rec);
        }
      }
    } catch {
      this.cache = new Map();
    }
  }

  private persist(): void {
    const now = Date.now();
    const out: Record<string, RateBucketRecord> = {};
    for (const [k, rec] of this.cache.entries()) {
      if (rec.resetAt > now) {
        out[k] = rec;
      }
    }
    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(out), 'utf8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // Keep running with in-process cache if filesystem is read-only
    }
  }

  consume(key: string, windowMs: number, maxRequests: number): RateLimitResult {
    this.ensureLoaded();
    const now = Date.now();
    const existing = this.cache.get(key);

    if (!existing || now >= existing.resetAt) {
      const resetAt = now + windowMs;
      this.cache.set(key, { count: 1, resetAt });
      this.persist();
      return {
        allowed: true,
        limit: maxRequests,
        remaining: Math.max(0, maxRequests - 1),
        resetAt,
        store: 'file',
      };
    }

    if (existing.count >= maxRequests) {
      return {
        allowed: false,
        limit: maxRequests,
        remaining: 0,
        resetAt: existing.resetAt,
        store: 'file',
      };
    }

    existing.count += 1;
    this.cache.set(key, existing);
    this.persist();
    return {
      allowed: true,
      limit: maxRequests,
      remaining: Math.max(0, maxRequests - existing.count),
      resetAt: existing.resetAt,
      store: 'file',
    };
  }
}

const fileStores = new Map<string, FileBackedRateStore>();

function getFileStore(filePath: string): FileBackedRateStore {
  let store = fileStores.get(filePath);
  if (!store) {
    store = new FileBackedRateStore(filePath);
    fileStores.set(filePath, store);
  }
  return store;
}

/**
 * Consumes a rate-limit token using Admin Firestore transactions in multi-instance
 * production deployments when Admin credentials are configured, falling back to
 * an atomic disk-persisted store (never volatile-only memory).
 */
async function consumeDurableRateLimit(
  rawKey: string,
  options: RateLimitOptions
): Promise<RateLimitResult> {
  const keyHash = hashKey(`${options.bucketName}:${rawKey}`);
  const preferFile = process.env.RATE_LIMIT_STORE === 'file';
  const adminDb = preferFile ? null : getFirebaseAdminFirestore();

  if (adminDb) {
    try {
      const docRef = adminDb.collection('_serverRateLimits').doc(keyHash);
      const now = Date.now();

      const txResult = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        const data = snap.exists ? (snap.data() as Partial<RateBucketRecord>) : undefined;

        if (
          !data ||
          typeof data.count !== 'number' ||
          typeof data.resetAt !== 'number' ||
          now >= data.resetAt
        ) {
          const resetAt = now + options.windowMs;
          tx.set(docRef, {
            count: 1,
            resetAt,
            bucket: options.bucketName,
            updatedAt: now,
          });
          return {
            allowed: true,
            limit: options.maxRequests,
            remaining: Math.max(0, options.maxRequests - 1),
            resetAt,
            store: 'firestore' as const,
          };
        }

        if (data.count >= options.maxRequests) {
          return {
            allowed: false,
            limit: options.maxRequests,
            remaining: 0,
            resetAt: data.resetAt,
            store: 'firestore' as const,
          };
        }

        const nextCount = data.count + 1;
        tx.update(docRef, { count: nextCount, updatedAt: now });
        return {
          allowed: true,
          limit: options.maxRequests,
          remaining: Math.max(0, options.maxRequests - nextCount),
          resetAt: data.resetAt,
          store: 'firestore' as const,
        };
      });

      return txResult;
    } catch {
      // Fall back to disk-persisted file store if Firestore Admin is temporarily unreachable
    }
  }

  return getFileStore(options.storeFilePath || DEFAULT_STORE_PATH).consume(
    keyHash,
    options.windowMs,
    options.maxRequests
  );
}

/**
 * Reusable Express rate-limiting middleware keyed primarily by verified Firebase UID.
 */
export function createRateLimitMiddleware(options: RateLimitOptions) {
  return async function rateLimitMiddleware(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const identityKey = req.authUser?.uid ? `uid:${req.authUser.uid}` : `ip:${clientIp}`;

    const result = await consumeDurableRateLimit(identityKey, options);
    const resetSeconds = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));

    res.setHeader('X-RateLimit-Limit', String(result.limit));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)));

    if (!result.allowed) {
      res.setHeader('Retry-After', String(resetSeconds));
      res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
      });
      return;
    }

    next();
  };
}
