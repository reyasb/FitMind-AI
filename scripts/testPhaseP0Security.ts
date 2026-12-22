import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AddressInfo } from 'node:net';
import { createApp } from '../server';
import {
  assertOwnResourceAccess,
  AuthenticatedRequest,
  createFirebaseAuthMiddleware,
} from '../server/authMiddleware';
import { INDIAN_FOOD_KNOWLEDGE_BASE } from '../src/data/indianFoodKnowledgeBase';
import { buildResolvedItemFromRecord } from '../src/lib/nutritionRagEngine';
import {
  sanitizeClientRecipeImage,
  validateExternalHttpsImageUrl,
} from '../src/lib/urlValidation';

interface TestResult {
  name: string;
  passed: boolean;
  detail?: string;
}

const results: TestResult[] = [];

async function runTest(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log(`PASS: ${name}`);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, detail });
    console.error(`FAIL: ${name} -> ${detail}`);
  }
}

async function main() {
  // Force file store during isolated unit test so tests verify durable disk persistence cleanly
  process.env.RATE_LIMIT_STORE = 'file';

  const tempRateFile1 = path.join(os.tmpdir(), `fitmind-p0-rl-1-${Date.now()}.json`);
  const tempRateFile2 = path.join(os.tmpdir(), `fitmind-p0-rl-2-${Date.now()}.json`);

  const realAuthApp = await createApp({
    disableStaticServing: true,
    rateLimitStorePath: tempRateFile1,
  });

  const testTokens: Record<string, { uid: string; email: string; email_verified: boolean }> = {
    'valid-token-user-a-000000000000000': {
      uid: 'uid-user-a-verified',
      email: 'usera@fitmind.test',
      email_verified: true,
    },
    'valid-token-user-b-000000000000000': {
      uid: 'uid-user-b-verified',
      email: 'userb@fitmind.test',
      email_verified: true,
    },
    'valid-token-user-d-000000000000000': {
      uid: 'uid-user-d-verified',
      email: 'userd@fitmind.test',
      email_verified: true,
    },
    'unverified-token-user-c-0000000000': {
      uid: 'uid-user-c-unverified',
      email: 'userc@fitmind.test',
      email_verified: false,
    },
  };

  const controlledAuthMiddleware = createFirebaseAuthMiddleware({
    requireEmailVerified: true,
    verifyIdToken: async (token: string) => {
      const match = testTokens[token];
      if (!match) {
        throw new Error('Firebase ID token verification failed');
      }
      return match;
    },
  });

  const controlledApp = await createApp({
    disableStaticServing: true,
    authMiddleware: controlledAuthMiddleware,
    rateLimitStorePath: tempRateFile2,
    parseRateLimit: { windowMs: 60_000, maxRequests: 2 },
    extractFoodFn: async () => ({
      items: [
        {
          rawPhrase: '3 dosa',
          foodName: 'Plain Dosa',
          normalizedQuery: 'plain dosa',
          quantity: 3,
          servingUnit: 'piece',
          portionSize: 'medium',
          preparationMethod: null,
          preparationStyle: 'standard',
          cookedStateHint: 'cooked',
          isAmbiguous: false,
          clarificationQuestion: null,
        },
      ],
      assistantNote: 'Parsed test meal',
    }),
  });

  const realServer = await new Promise<ReturnType<typeof realAuthApp.listen>>((resolve) => {
    const srv = realAuthApp.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const controlledServer = await new Promise<ReturnType<typeof controlledApp.listen>>((resolve) => {
    const srv = controlledApp.listen(0, '127.0.0.1', () => resolve(srv));
  });

  const realPort = (realServer.address() as AddressInfo).port;
  const ctrlPort = (controlledServer.address() as AddressInfo).port;
  const realBase = `http://127.0.0.1:${realPort}`;
  const ctrlBase = `http://127.0.0.1:${ctrlPort}`;

  try {
    await runTest('1. GET /api/health returns 200 OK without sensitive fields', async () => {
      const res = await fetch(`${realBase}/api/health`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as Record<string, unknown>;
      assert.equal(body.status, 'ok');
      assert.equal(body.service, 'fitmind-ai-api');
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(res.headers.get('x-powered-by'), null);
    });

    await runTest('2. Unauthenticated requests to all protected /api/* routes return 401', async () => {
      const kbRes = await fetch(`${realBase}/api/nutrition/kb?q=dosa`);
      assert.equal(kbRes.status, 401);

      const parseRes = await fetch(`${realBase}/api/nutrition/parse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: '3 dosa', mealSlot: 'Breakfast' }),
      });
      assert.equal(parseRes.status, 401);

      const recalcRes = await fetch(`${realBase}/api/nutrition/recalculate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item: { tempId: 't1' }, updates: {} }),
      });
      assert.equal(recalcRes.status, 401);

      const futureRes = await fetch(`${realBase}/api/assistant/query`, { method: 'POST' });
      assert.equal(futureRes.status, 401);
    });

    await runTest('3. Invalid/forged Bearer tokens are rejected with 401 by real Firebase Admin SDK', async () => {
      const forgedJwt =
        'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJmYWtlLXVpZCIsImVtYWlsX3ZlcmlmaWVkIjp0cnVlfQ.forgedSignatureValue1234567890';
      const res = await fetch(`${realBase}/api/nutrition/kb?q=dosa`, {
        headers: { Authorization: `Bearer ${forgedJwt}` },
      });
      assert.equal(res.status, 401);
      const body = (await res.json()) as { error?: string };
      assert.ok(typeof body.error === 'string' && body.error.length > 0);
      assert.ok(!body.error.includes('at '), 'Error must not leak stack trace');

      const badScheme = await fetch(`${realBase}/api/nutrition/kb`, {
        headers: { Authorization: 'Basic dXNlcjpwYXNz' },
      });
      assert.equal(badScheme.status, 401);
    });

    await runTest('4. Unverified-email Firebase token is rejected with 401', async () => {
      const res = await fetch(`${ctrlBase}/api/nutrition/kb?q=idli`, {
        headers: { Authorization: 'Bearer unverified-token-user-c-0000000000' },
      });
      assert.equal(res.status, 401);
      const body = (await res.json()) as { error?: string };
      assert.ok(body.error?.toLowerCase().includes('verification'));
    });

    await runTest('5. Valid authenticated User A succeeds on /api/nutrition/kb and /api/nutrition/recalculate', async () => {
      const kbRes = await fetch(`${ctrlBase}/api/nutrition/kb?q=dosa`, {
        headers: { Authorization: 'Bearer valid-token-user-a-000000000000000' },
      });
      assert.equal(kbRes.status, 200);
      assert.ok(kbRes.headers.get('x-ratelimit-limit'));
      const kbData = (await kbRes.json()) as { total: number; results: unknown[] };
      assert.ok(kbData.total > 0 && kbData.results.length > 0);

      const dosaRecord = INDIAN_FOOD_KNOWLEDGE_BASE.find((r) => r.foodId === 'si-plain-dosa');
      assert.ok(dosaRecord, 'Plain dosa KB record must exist');
      const resolved = buildResolvedItemFromRecord(dosaRecord, 2, 'piece', 'medium', 'standard');

      const recalcRes = await fetch(`${ctrlBase}/api/nutrition/recalculate`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer valid-token-user-a-000000000000000',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          item: resolved,
          updates: { quantity: 3 },
        }),
      });
      assert.equal(recalcRes.status, 200);
      const recalcData = (await recalcRes.json()) as { item: { quantity: number; macros: { calories: number } } };
      assert.equal(recalcData.item.quantity, 3);
      assert.ok(recalcData.item.macros.calories > resolved.macros.calories);
    });

    await runTest('6. User A cannot spoof or access User B data (HTTP 403 + ownership helper)', async () => {
      const querySpoof = await fetch(
        `${ctrlBase}/api/nutrition/kb?q=dosa&uid=uid-user-b-verified`,
        {
          headers: { Authorization: 'Bearer valid-token-user-a-000000000000000' },
        }
      );
      assert.equal(querySpoof.status, 403);

      const bodySpoof = await fetch(`${ctrlBase}/api/nutrition/parse`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer valid-token-user-a-000000000000000',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: '2 idli with sambar',
          mealSlot: 'Breakfast',
          userId: 'uid-user-b-verified',
        }),
      });
      assert.equal(bodySpoof.status, 403);

      const fakeReq = {
        authUser: { uid: 'uid-user-a-verified', email: 'usera@fitmind.test', emailVerified: true },
      } as AuthenticatedRequest;
      assert.equal(assertOwnResourceAccess(fakeReq, 'uid-user-a-verified'), true);
      assert.equal(assertOwnResourceAccess(fakeReq, 'uid-user-b-verified'), false);
    });

    await runTest('7. Strict request validation rejects invalid queries, oversized inputs, and malformed JSON with 400', async () => {
      const authHeader = { Authorization: 'Bearer valid-token-user-a-000000000000000' };

      const badCat = await fetch(`${ctrlBase}/api/nutrition/kb?category=InvalidCategory`, {
        headers: authHeader,
      });
      assert.equal(badCat.status, 400);

      const longText = await fetch(`${ctrlBase}/api/nutrition/parse`, {
        method: 'POST',
        headers: { ...authHeader, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'a'.repeat(650), mealSlot: 'Lunch' }),
      });
      assert.equal(longText.status, 400);

      const badSlot = await fetch(`${ctrlBase}/api/nutrition/parse`, {
        method: 'POST',
        headers: { ...authHeader, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: '2 dosa', mealSlot: 'MidnightFeast' }),
      });
      assert.equal(badSlot.status, 400);

      const badQty = await fetch(`${ctrlBase}/api/nutrition/recalculate`, {
        method: 'POST',
        headers: { ...authHeader, 'Content-Type': 'application/json' },
        body: JSON.stringify({ item: { tempId: 'x1' }, updates: { quantity: 999999 } }),
      });
      assert.equal(badQty.status, 400);

      const malformedJson = await fetch(`${ctrlBase}/api/nutrition/parse`, {
        method: 'POST',
        headers: { ...authHeader, 'Content-Type': 'application/json' },
        body: '{"text": "unterminated',
      });
      assert.equal(malformedJson.status, 400);
      const errBody = (await malformedJson.json()) as { error?: string };
      assert.equal(errBody.error, 'Malformed JSON request body.');
    });

    await runTest('8. Durable UID-keyed rate limiting persists to disk, enforces 429, and isolates users', async () => {
      const userDHeaders = {
        Authorization: 'Bearer valid-token-user-d-000000000000000',
        'Content-Type': 'application/json',
      };
      const userBHeaders = {
        Authorization: 'Bearer valid-token-user-b-000000000000000',
        'Content-Type': 'application/json',
      };

      const r1 = await fetch(`${ctrlBase}/api/nutrition/parse`, {
        method: 'POST',
        headers: userDHeaders,
        body: JSON.stringify({ text: '3 dosa', mealSlot: 'Breakfast' }),
      });
      assert.equal(r1.status, 200);

      const r2 = await fetch(`${ctrlBase}/api/nutrition/parse`, {
        method: 'POST',
        headers: userDHeaders,
        body: JSON.stringify({ text: '3 dosa', mealSlot: 'Breakfast' }),
      });
      assert.equal(r2.status, 200);

      const r3 = await fetch(`${ctrlBase}/api/nutrition/parse`, {
        method: 'POST',
        headers: userDHeaders,
        body: JSON.stringify({ text: '3 dosa', mealSlot: 'Breakfast' }),
      });
      assert.equal(r3.status, 429);
      assert.ok(r3.headers.get('retry-after'));

      // Verify persistent rate-limit file exists on disk
      assert.equal(fs.existsSync(tempRateFile2), true);
      const persisted = JSON.parse(fs.readFileSync(tempRateFile2, 'utf8')) as Record<string, unknown>;
      assert.ok(Object.keys(persisted).length >= 1);

      // User B must not be blocked by User D's rate limit
      const rUserB = await fetch(`${ctrlBase}/api/nutrition/parse`, {
        method: 'POST',
        headers: userBHeaders,
        body: JSON.stringify({ text: '3 dosa', mealSlot: 'Lunch' }),
      });
      assert.equal(rUserB.status, 200);
    });

    await runTest('9. External recipe image URL validation enforces HTTPS-only public hosts', () => {
      assert.equal(validateExternalHttpsImageUrl('').valid, true);
      assert.equal(
        validateExternalHttpsImageUrl('https://images.unsplash.com/photo-123.jpg').valid,
        true
      );
      assert.equal(
        validateExternalHttpsImageUrl('http://images.unsplash.com/photo-123.jpg').valid,
        false
      );
      assert.equal(validateExternalHttpsImageUrl('javascript:alert(1)').valid, false);
      assert.equal(
        validateExternalHttpsImageUrl('data:text/html,<script>alert(1)</script>').valid,
        false
      );
      assert.equal(validateExternalHttpsImageUrl('https://localhost/dosa.png').valid, false);
      assert.equal(validateExternalHttpsImageUrl('https://127.0.0.1/dosa.png').valid, false);
      assert.equal(
        validateExternalHttpsImageUrl('https://169.254.169.254/latest/meta-data').valid,
        false
      );
      assert.equal(
        validateExternalHttpsImageUrl('https://user:secret@example.com/a.jpg').valid,
        false
      );

      assert.equal(
        sanitizeClientRecipeImage('http://insecure.example.com/pic.jpg'),
        ''
      );
      assert.equal(
        sanitizeClientRecipeImage('https://cdn.example.com/pic.jpg'),
        'https://cdn.example.com/pic.jpg'
      );
    });
  } finally {
    await new Promise<void>((resolve) => realServer.close(() => resolve()));
    await new Promise<void>((resolve) => controlledServer.close(() => resolve()));
    for (const f of [tempRateFile1, tempRateFile2]) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // ignore cleanup errors
      }
    }
  }

  const passed = results.filter((r) => r.passed).length;
  console.log(`\nPhase P0 Security Verification: ${passed}/${results.length} tests passed.`);
  if (passed !== results.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Phase P0 security test suite crashed:', err);
  process.exit(1);
});
