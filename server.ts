import { FieldValue, Firestore } from 'firebase-admin/firestore';
import { getFirebaseAdminFirestore } from './server/firebaseAdmin';
import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { NextFunction, Request, RequestHandler, Response } from 'express';
import { INDIAN_FOOD_KNOWLEDGE_BASE } from './src/data/indianFoodKnowledgeBase';
import {
  recalculateResolvedItem,
  resolveExtractedEntity,
  searchFoodKnowledgeBase,
  sumDeterministicMacros,
} from './src/lib/nutritionRagEngine';
import { extractFoodEntitiesWithGemini } from './server/geminiClient';
import { AuthenticatedRequest, requireFirebaseAuth } from './server/authMiddleware';
import { createRateLimitMiddleware } from './server/rateLimiter';
import {
  validateAssistantChatBody,
  validateAssistantConversationWriteBody,
  validateDocumentId,
  validateKbSearchQuery,
  validateNutritionParseBody,
  validateRecalculateBody,
  validateRecipeWriteBody,
} from './server/validation';
import {
  AssistantRagPipelineDependencies,
  runAssistantRagPipeline,
} from './server/rag/assistantRagPipeline';
import { NutritionParseResponse, ResolvedFoodItem } from './src/types/nutritionRag';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface CreateAppOptions {
  authMiddleware?: RequestHandler;
  adminFirestore?: Firestore | null;
  allowedOrigins?: string[];
  rateLimitStorePath?: string;
  parseRateLimit?: { windowMs: number; maxRequests: number };
  apiRateLimit?: { windowMs: number; maxRequests: number };
  assistantRateLimit?: { windowMs: number; maxRequests: number };
  disableStaticServing?: boolean;
  extractFoodFn?: typeof extractFoodEntitiesWithGemini;
  assistantPipelineDeps?: AssistantRagPipelineDependencies;
}

const DEFAULT_DEV_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:3000',
];

function normalizeOrigin(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === '*') return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function resolveAllowedOrigins(configured?: string[]): Set<string> {
  const allowlist = new Set<string>();
  const rawList =
    configured !== undefined
      ? configured
      : (process.env.ALLOWED_ORIGINS ?? '')
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean);

  for (const entry of rawList) {
    const normalized = normalizeOrigin(entry);
    if (normalized) {
      allowlist.add(normalized);
    }
  }

  if (configured === undefined && process.env.NODE_ENV !== 'production') {
    for (const devOrigin of DEFAULT_DEV_ORIGINS) {
      allowlist.add(devOrigin);
    }
  }

  return allowlist;
}

function resolveDistDir(): string {
  // Works both when running `tsx server.ts` (root dir) and `node dist/server.mjs` (inside dist/)
  if (fs.existsSync(path.join(__dirname, 'index.html'))) {
    return __dirname;
  }
  return path.resolve(process.cwd(), 'dist');
}

export async function createApp(options: CreateAppOptions = {}) {
  const app = express();
  const authGuard: RequestHandler = options.authMiddleware ?? requireFirebaseAuth;
  const extractFood = options.extractFoodFn ?? extractFoodEntitiesWithGemini;
  const adminFirestore =
  options.adminFirestore !== undefined
    ? options.adminFirestore
    : getFirebaseAdminFirestore();

  const parseRateLimiter = createRateLimitMiddleware({
    bucketName: 'nutrition-parse',
    windowMs: options.parseRateLimit?.windowMs ?? 60_000,
    maxRequests: options.parseRateLimit?.maxRequests ?? 25,
    storeFilePath: options.rateLimitStorePath,
  });

  const standardApiRateLimiter = createRateLimitMiddleware({
    bucketName: 'nutrition-api',
    windowMs: options.apiRateLimit?.windowMs ?? 60_000,
    maxRequests: options.apiRateLimit?.maxRequests ?? 120,
    storeFilePath: options.rateLimitStorePath,
  });

  const assistantChatRateLimiter = createRateLimitMiddleware({
    bucketName: 'assistant-chat',
    windowMs: options.assistantRateLimit?.windowMs ?? 60_000,
    maxRequests: options.assistantRateLimit?.maxRequests ?? 20,
    storeFilePath: options.rateLimitStorePath,
  });

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const allowedOrigins = resolveAllowedOrigins(options.allowedOrigins);
  const disableStaticServing =
    options.disableStaticServing ??
    ['true', '1'].includes((process.env.DISABLE_STATIC_SERVING ?? '').trim().toLowerCase());

  // Security headers compatible with embedded preview and production hosting
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Strict CORS allowlist for cross-origin API requests (e.g. Vercel -> Render).
  // Never emits wildcard '*'. Runs before auth so OPTIONS preflights succeed.
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const originHeader = req.headers.origin;
    if (typeof originHeader !== 'string' || originHeader.trim().length === 0) {
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
      return;
    }

    res.setHeader('Vary', 'Origin');
    const normalizedOrigin = normalizeOrigin(originHeader);
    if (!normalizedOrigin || !allowedOrigins.has(normalizedOrigin)) {
      res.status(403).json({ error: 'Origin is not allowed by CORS policy.' });
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Max-Age', '600');

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  });

  const defaultJsonParser = express.json({ limit: '64kb' });
  const recipeJsonParser = express.json({ limit: '128kb' });
  const conversationJsonParser = express.json({ limit: '512kb' });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/assistant/conversations')) {
      return conversationJsonParser(req, res, next);
    }
    if (req.path.startsWith('/api/recipes')) {
      return recipeJsonParser(req, res, next);
    }
    return defaultJsonParser(req, res, next);
  });

  // =========================================================================
  // Public Health Endpoint (no sensitive internals exposed)
  // =========================================================================

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok', service: 'fitmind-ai-api' });
  });

  // =========================================================================
  // Default Firebase ID-Token Auth Guard for ALL Protected `/api/*` Endpoints
  // (Covers nutrition routes and all future assistant & analytics API routes)
  // =========================================================================

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/health' && req.method === 'GET') {
      next();
      return;
    }
    return authGuard(req, res, next);
  });

  // =========================================================================
  // Protected Nutrition RAG API Routes
  // =========================================================================

  // 1. Direct Knowledge Base Search (verified Firebase token required)
  app.get(
    '/api/nutrition/kb',
    standardApiRateLimiter,
    (req: AuthenticatedRequest, res: Response) => {
      const validation = validateKbSearchQuery(req.query as Record<string, unknown>);
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const { q, category } = validation;
      if (!q) {
        const items = category
          ? INDIAN_FOOD_KNOWLEDGE_BASE.filter((r) => r.foodCategory === category)
          : INDIAN_FOOD_KNOWLEDGE_BASE;
        res.json({
          total: items.length,
          results: items.map((record) => ({ record, score: 1 })),
        });
        return;
      }

      const results = searchFoodKnowledgeBase(q, { category }, 12);
      res.json({ total: results.length, results });
    }
  );

  // 2. Natural-Language Food Parsing (Gemini NLP Extraction -> RAG Retrieval -> Deterministic Math)
  app.post(
    '/api/nutrition/parse',
    parseRateLimiter,
    async (req: AuthenticatedRequest, res: Response) => {
      const validation = validateNutritionParseBody(req.body);
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const { text: rawText, mealSlot } = validation;

      try {
        const extraction = await extractFood(rawText, mealSlot);
        const resolvedItems: ResolvedFoodItem[] = extraction.items.map((entity, idx) =>
          resolveExtractedEntity(entity, idx)
        );
        const totals = sumDeterministicMacros(resolvedItems);

        const payload: NutritionParseResponse = {
          originalInput: rawText,
          mealSlot,
          parserMode: 'gemini',
          assistantNote: extraction.assistantNote,
          items: resolvedItems,
          totals,
        };
        res.json(payload);
      } catch (err: unknown) {
        const errStatus = (err as { status?: unknown })?.status;
        const rawMessage = err instanceof Error ? err.message : 'Unexpected server error';
        const status =
          typeof errStatus === 'number' && errStatus >= 400 && errStatus < 600
            ? errStatus
            : rawMessage.includes('GEMINI_API_KEY')
            ? 503
            : 502;

        // Log minimal non-secret diagnostic context on server only
        console.error(
          `[FitMind /api/nutrition/parse] status=${status} uid=${req.authUser?.uid ?? 'unknown'}`
        );

        res.status(status).json({
          error:
            status === 429
              ? 'AI food recognition rate limit reached. Please retry shortly or use Manual Food Search.'
              : status === 503
              ? 'AI food recognition service is temporarily unavailable. You can still use Manual Food Search below.'
              : 'Could not analyze your meal right now. Please retry or use Manual Food Search.',
        });
      }
    }
  );

  // 3. Deterministic Recalculation Endpoint for Edited Portions/Variants
  app.post(
    '/api/nutrition/recalculate',
    standardApiRateLimiter,
    (req: AuthenticatedRequest, res: Response) => {
      const validation = validateRecalculateBody(req.body);
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const updated = recalculateResolvedItem(validation.item, validation.updates);
      res.json({ item: updated });
    }
  );

  // =========================================================================
  // Protected RAG-Powered AI Fitness Assistant API Route
  // =========================================================================

  app.post(
    '/api/assistant/chat',
    assistantChatRateLimiter,
    async (req: AuthenticatedRequest, res: Response) => {
      const verifiedUid = req.authUser?.uid;
      if (!verifiedUid) {
        res.status(401).json({ error: 'Authentication required. Please sign in again.' });
        return;
      }

      const validation = validateAssistantChatBody(req.body);
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      try {
        const result = await runAssistantRagPipeline(
          {
            verifiedUid,
            verifiedIdToken: req.authToken,
            question: validation.payload.question,
            conversationId: validation.payload.conversationId,
            recentMessages: validation.payload.recentMessages,
            clientDate: validation.payload.clientDate,
          },
          options.assistantPipelineDeps
        );

        res.status(200).json(result);
      } catch (err: unknown) {
        const errStatus = (err as { status?: unknown })?.status;
        const rawMessage = err instanceof Error ? err.message : 'Unexpected server error';
        const status =
          typeof errStatus === 'number' && errStatus >= 400 && errStatus < 600
            ? errStatus
            : rawMessage.includes('GEMINI_API_KEY')
            ? 503
            : 502;

        console.error(`[FitMind /api/assistant/chat] status=${status} uid=${verifiedUid}`);

        res.status(status).json({
          error:
            status === 429
              ? 'AI Assistant rate limit reached. Please wait a moment and try again.'
              : status === 503
              ? 'FitMind AI Assistant is temporarily unavailable because the AI service is not configured.'
              : 'Could not generate a grounded fitness response right now. Please retry shortly.',
        });
      }
    }
  );

  // =========================================================================
  // Protected Recipe Persistence API Routes (Admin Firestore Writes)
  // =========================================================================

  const requireAdminDb = (res: Response): Firestore | null => {
    if (!adminFirestore) {
      res.status(503).json({
        error: 'Cloud persistence is temporarily unavailable. Please try again later.',
      });
      return null;
    }
    return adminFirestore;
  };

  const isFirestoreAlreadyExists = (err: unknown): boolean => {
    const code = (err as { code?: unknown })?.code;
    const msg = err instanceof Error ? err.message : '';
    return code === 6 || code === 'already-exists' || msg.includes('ALREADY_EXISTS');
  };

  const isFirestoreNotFound = (err: unknown): boolean => {
    const code = (err as { code?: unknown })?.code;
    const msg = err instanceof Error ? err.message : '';
    return code === 5 || code === 'not-found' || msg.includes('NOT_FOUND');
  };

  const generateServerId = (prefix: string): string =>
    `${prefix}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

  app.post(
    '/api/recipes',
    standardApiRateLimiter,
    async (req: AuthenticatedRequest, res: Response) => {
      const verifiedUid = req.authUser?.uid;
      if (!verifiedUid) {
        res.status(401).json({ error: 'Authentication required. Please sign in again.' });
        return;
      }

      const db = requireAdminDb(res);
      if (!db) return;

      const validation = validateRecipeWriteBody(req.body, { mode: 'create' });
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const recipeId = validation.payload.id ?? generateServerId('rcp');
      const { id: _ignoredId, ...recipeFields } = validation.payload;
      const docRef = db.collection('users').doc(verifiedUid).collection('recipes').doc(recipeId);

      try {
        await docRef.create({
          ...recipeFields,
          id: recipeId,
          userId: verifiedUid,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

        res.status(201).json({
          id: recipeId,
          recipe: {
            ...recipeFields,
            id: recipeId,
            userId: verifiedUid,
          },
        });
      } catch (err: unknown) {
        if (isFirestoreAlreadyExists(err)) {
          res.status(409).json({ error: 'A recipe with this ID already exists.' });
          return;
        }
        console.error(`[FitMind POST /api/recipes] uid=${verifiedUid}`);
        res.status(500).json({ error: 'Could not save recipe right now. Please try again.' });
      }
    }
  );

  app.put(
    '/api/recipes/:recipeId',
    standardApiRateLimiter,
    async (req: AuthenticatedRequest, res: Response) => {
      const verifiedUid = req.authUser?.uid;
      if (!verifiedUid) {
        res.status(401).json({ error: 'Authentication required. Please sign in again.' });
        return;
      }

      const db = requireAdminDb(res);
      if (!db) return;

      const idCheck = validateDocumentId(req.params.recipeId, 'recipe ID');
      if (!idCheck.ok) {
        res.status(400).json({ error: idCheck.error });
        return;
      }

      const validation = validateRecipeWriteBody(req.body, { mode: 'update' });
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const recipeId = idCheck.id;
      const { id: _ignoredId, ...recipeFields } = validation.payload;
      const docRef = db.collection('users').doc(verifiedUid).collection('recipes').doc(recipeId);

      try {
        const existing = await docRef.get();
        if (!existing.exists) {
          res.status(404).json({ error: 'Recipe not found.' });
          return;
        }

        const existingUserId = existing.data()?.userId;
        if (typeof existingUserId === 'string' && existingUserId !== verifiedUid) {
          res.status(403).json({
            error: 'Access denied. You can only modify your own recipes.',
          });
          return;
        }

        await docRef.update({
          ...recipeFields,
          updatedAt: FieldValue.serverTimestamp(),
        });

        res.status(200).json({
          id: recipeId,
          recipe: {
            ...recipeFields,
            id: recipeId,
            userId: verifiedUid,
          },
        });
      } catch (err: unknown) {
        if (isFirestoreNotFound(err)) {
          res.status(404).json({ error: 'Recipe not found.' });
          return;
        }
        console.error(`[FitMind PUT /api/recipes] uid=${verifiedUid}`);
        res.status(500).json({ error: 'Could not update recipe right now. Please try again.' });
      }
    }
  );

  app.delete(
    '/api/recipes/:recipeId',
    standardApiRateLimiter,
    async (req: AuthenticatedRequest, res: Response) => {
      const verifiedUid = req.authUser?.uid;
      if (!verifiedUid) {
        res.status(401).json({ error: 'Authentication required. Please sign in again.' });
        return;
      }

      const db = requireAdminDb(res);
      if (!db) return;

      const idCheck = validateDocumentId(req.params.recipeId, 'recipe ID');
      if (!idCheck.ok) {
        res.status(400).json({ error: idCheck.error });
        return;
      }

      const recipeId = idCheck.id;
      const docRef = db.collection('users').doc(verifiedUid).collection('recipes').doc(recipeId);

      try {
        const existing = await docRef.get();
        if (!existing.exists) {
          res.status(404).json({ error: 'Recipe not found.' });
          return;
        }

        const existingUserId = existing.data()?.userId;
        if (typeof existingUserId === 'string' && existingUserId !== verifiedUid) {
          res.status(403).json({
            error: 'Access denied. You can only delete your own recipes.',
          });
          return;
        }

        await docRef.delete();
        res.status(200).json({ id: recipeId, deleted: true });
      } catch {
        console.error(`[FitMind DELETE /api/recipes] uid=${verifiedUid}`);
        res.status(500).json({ error: 'Could not delete recipe right now. Please try again.' });
      }
    }
  );

  // =========================================================================
  // Protected Assistant Conversation Persistence API Routes (Admin Firestore)
  // =========================================================================

  app.post(
    '/api/assistant/conversations',
    standardApiRateLimiter,
    async (req: AuthenticatedRequest, res: Response) => {
      const verifiedUid = req.authUser?.uid;
      if (!verifiedUid) {
        res.status(401).json({ error: 'Authentication required. Please sign in again.' });
        return;
      }

      const db = requireAdminDb(res);
      if (!db) return;

      const validation = validateAssistantConversationWriteBody(req.body, { mode: 'create' });
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const conversationId = validation.payload.id ?? generateServerId('conv');
      const { id: _ignoredId, ...convFields } = validation.payload;
      const docRef = db
        .collection('users')
        .doc(verifiedUid)
        .collection('assistantConversations')
        .doc(conversationId);

      try {
        await docRef.create({
          ...convFields,
          id: conversationId,
          userId: verifiedUid,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

        res.status(201).json({
          id: conversationId,
          conversation: {
            ...convFields,
            id: conversationId,
            userId: verifiedUid,
          },
        });
      } catch (err: unknown) {
        if (isFirestoreAlreadyExists(err)) {
          res.status(409).json({ error: 'A conversation with this ID already exists.' });
          return;
        }
        console.error(`[FitMind POST /api/assistant/conversations] uid=${verifiedUid}`);
        res.status(500).json({ error: 'Could not save conversation right now. Please try again.' });
      }
    }
  );

  app.put(
    '/api/assistant/conversations/:conversationId',
    standardApiRateLimiter,
    async (req: AuthenticatedRequest, res: Response) => {
      const verifiedUid = req.authUser?.uid;
      if (!verifiedUid) {
        res.status(401).json({ error: 'Authentication required. Please sign in again.' });
        return;
      }

      const db = requireAdminDb(res);
      if (!db) return;

      const idCheck = validateDocumentId(req.params.conversationId, 'conversation ID');
      if (!idCheck.ok) {
        res.status(400).json({ error: idCheck.error });
        return;
      }

      const validation = validateAssistantConversationWriteBody(req.body, { mode: 'upsert' });
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const conversationId = idCheck.id;
      const { id: _ignoredId, ...convFields } = validation.payload;
      const docRef = db
        .collection('users')
        .doc(verifiedUid)
        .collection('assistantConversations')
        .doc(conversationId);

      try {
        const ownershipResult = await db.runTransaction(async (tx) => {
          const existing = await tx.get(docRef);
          if (existing.exists) {
            const existingData = existing.data() as Record<string, unknown> | undefined;
            const existingUserId = existingData?.userId;
            if (typeof existingUserId === 'string' && existingUserId !== verifiedUid) {
              return 'forbidden' as const;
            }
            const preservedCreatedAt =
              existingData?.createdAt !== undefined
                ? existingData.createdAt
                : FieldValue.serverTimestamp();
            tx.set(docRef, {
              ...convFields,
              id: conversationId,
              userId: verifiedUid,
              createdAt: preservedCreatedAt,
              updatedAt: FieldValue.serverTimestamp(),
            });
            return 'updated' as const;
          }

          tx.set(docRef, {
            ...convFields,
            id: conversationId,
            userId: verifiedUid,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
          return 'created' as const;
        });

        if (ownershipResult === 'forbidden') {
          res.status(403).json({
            error: 'Access denied. You can only modify your own conversations.',
          });
          return;
        }

        res.status(200).json({
          id: conversationId,
          created: ownershipResult === 'created',
          conversation: {
            ...convFields,
            id: conversationId,
            userId: verifiedUid,
          },
        });
      } catch {
        console.error(`[FitMind PUT /api/assistant/conversations] uid=${verifiedUid}`);
        res.status(500).json({ error: 'Could not save conversation right now. Please try again.' });
      }
    }
  );

  app.delete(
    '/api/assistant/conversations/:conversationId',
    standardApiRateLimiter,
    async (req: AuthenticatedRequest, res: Response) => {
      const verifiedUid = req.authUser?.uid;
      if (!verifiedUid) {
        res.status(401).json({ error: 'Authentication required. Please sign in again.' });
        return;
      }

      const db = requireAdminDb(res);
      if (!db) return;

      const idCheck = validateDocumentId(req.params.conversationId, 'conversation ID');
      if (!idCheck.ok) {
        res.status(400).json({ error: idCheck.error });
        return;
      }

      const conversationId = idCheck.id;
      const docRef = db
        .collection('users')
        .doc(verifiedUid)
        .collection('assistantConversations')
        .doc(conversationId);

      try {
        const existing = await docRef.get();
        if (!existing.exists) {
          res.status(404).json({ error: 'Conversation not found.' });
          return;
        }

        const existingUserId = existing.data()?.userId;
        if (typeof existingUserId === 'string' && existingUserId !== verifiedUid) {
          res.status(403).json({
            error: 'Access denied. You can only delete your own conversations.',
          });
          return;
        }

        await docRef.delete();
        res.status(200).json({ id: conversationId, deleted: true });
      } catch {
        console.error(`[FitMind DELETE /api/assistant/conversations] uid=${verifiedUid}`);
        res.status(500).json({ error: 'Could not delete conversation right now. Please try again.' });
      }
    }
  );

  // Unknown API route handler (returns safe JSON 404 instead of HTML)
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // =========================================================================
  // Vite Dev Middleware / Production Static Serving
  // =========================================================================

  if (!disableStaticServing) {
    if (process.env.NODE_ENV !== 'production') {
      // Dynamic import ensures production builds never load Vite at runtime
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = resolveDistDir();
      const indexHtml = path.join(distDir, 'index.html');
      app.use(express.static(distDir, { index: 'index.html' }));
      app.get('*', (_req: Request, res: Response) => {
        if (!fs.existsSync(indexHtml)) {
          res.status(503).send('Application assets are not built. Run npm run build first.');
          return;
        }
        res.sendFile(indexHtml);
      });
    }
  } else {
    app.use((_req: Request, res: Response) => {
      res.status(404).json({ error: 'Not found.' });
    });
  }

  // =========================================================================
  // Safe Error Handler (never leaks stack traces, secrets, or internal paths)
  // =========================================================================

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const typedErr = err as { type?: string; status?: number };
    if (typedErr?.type === 'entity.too.large') {
      res.status(413).json({ error: 'Request payload is too large.' });
      return;
    }
    if (typedErr?.type === 'entity.parse.failed' || typedErr?.status === 400) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }

    console.error('[FitMind Server] Unhandled request error');
    if (!res.headersSent) {
      res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
    }
  });

  return app;
}

export async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const app = await createApp();

  return app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `FitMind AI server running on http://0.0.0.0:${PORT} (${process.env.NODE_ENV || 'development'})`
    );
  });
}

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  startServer().catch((err) => {
    console.error('Failed to start FitMind AI server:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
