import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AddressInfo } from 'node:net';
import { FieldValue, Firestore } from 'firebase-admin/firestore';
import { createApp } from '../server';
import { createFirebaseAuthMiddleware } from '../server/authMiddleware';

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

const SERVER_TS_SENTINEL = FieldValue.serverTimestamp();

function isServerTimestampValue(val: unknown): boolean {
  return (
    val !== null &&
    typeof val === 'object' &&
    typeof (val as { isEqual?: unknown }).isEqual === 'function' &&
    (val as { isEqual: (other: unknown) => boolean }).isEqual(SERVER_TS_SENTINEL)
  );
}

class InMemoryFirestore {
  readonly docs = new Map<string, Record<string, unknown>>();
  private tick = 1000;

  private materializeTimestamps(data: Record<string, unknown>): Record<string, unknown> {
    const copy: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data)) {
      if (isServerTimestampValue(v)) {
        copy[k] = { __serverTimestamp: true, seq: ++this.tick };
      } else {
        copy[k] = v;
      }
    }
    return copy;
  }

  private createDocRef(docPath: string) {
    const store = this.docs;
    const materialize = this.materializeTimestamps.bind(this);
    return {
      path: docPath,
      collection(subName: string) {
        return {
          doc(subId: string) {
            return createRef(`${docPath}/${subName}/${subId}`);
          },
        };
      },
      async get() {
        const data = store.get(docPath);
        return {
          exists: data !== undefined,
          data: () => (data ? { ...data } : undefined),
        };
      },
      async create(data: Record<string, unknown>) {
        if (store.has(docPath)) {
          const err = new Error('ALREADY_EXISTS') as Error & { code?: number };
          err.code = 6;
          throw err;
        }
        store.set(docPath, materialize(data));
      },
      async set(data: Record<string, unknown>) {
        store.set(docPath, materialize(data));
      },
      async update(patch: Record<string, unknown>) {
        const existing = store.get(docPath);
        if (!existing) {
          const err = new Error('NOT_FOUND') as Error & { code?: number };
          err.code = 5;
          throw err;
        }
        store.set(docPath, { ...existing, ...materialize(patch) });
      },
      async delete() {
        store.delete(docPath);
      },
    };

    function createRef(p: string) {
      return selfRef(p);
    }

    function selfRef(p: string) {
      return {
        path: p,
        collection(subName: string) {
          return {
            doc(subId: string) {
              return selfRef(`${p}/${subName}/${subId}`);
            },
          };
        },
        async get() {
          const data = store.get(p);
          return {
            exists: data !== undefined,
            data: () => (data ? { ...data } : undefined),
          };
        },
        async create(data: Record<string, unknown>) {
          if (store.has(p)) {
            const err = new Error('ALREADY_EXISTS') as Error & { code?: number };
            err.code = 6;
            throw err;
          }
          store.set(p, materialize(data));
        },
        async set(data: Record<string, unknown>) {
          store.set(p, materialize(data));
        },
        async update(patch: Record<string, unknown>) {
          const existing = store.get(p);
          if (!existing) {
            const err = new Error('NOT_FOUND') as Error & { code?: number };
            err.code = 5;
            throw err;
          }
          store.set(p, { ...existing, ...materialize(patch) });
        },
        async delete() {
          store.delete(p);
        },
      };
    }
  }

  collection(name: string) {
    return {
      doc: (id: string) => this.createDocRef(`${name}/${id}`),
    };
  }

  async runTransaction<T>(
    fn: (tx: {
      get: (ref: ReturnType<InMemoryFirestore['createDocRef']>) => ReturnType<ReturnType<InMemoryFirestore['createDocRef']>['get']>;
      set: (ref: ReturnType<InMemoryFirestore['createDocRef']>, data: Record<string, unknown>) => void;
    }) => Promise<T>
  ): Promise<T> {
    const ops: Array<() => Promise<void>> = [];
    const result = await fn({
      get: (ref) => ref.get(),
      set: (ref, data) => {
        ops.push(() => ref.set(data));
      },
    });
    for (const op of ops) {
      await op();
    }
    return result;
  }
}

function makeValidIngredient(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ing_1',
    query: 'rolled oats',
    foodId: 'oats_01',
    foodName: 'Rolled Oats',
    quantity: 50,
    servingUnit: 'g',
    portionSize: 'medium',
    preparationStyle: 'homemade',
    consumedWeightGrams: 50,
    weightResolutionNote: 'Exact gram weight',
    calories: 190,
    proteinG: 6.5,
    carbsG: 33,
    fatG: 3.5,
    fiberG: 5,
    sourceName: 'IFCT 2017',
    sourceReference: 'Ref A1',
    dataType: 'verified_composition',
    confidence: 'HIGH',
    assumptions: ['Dry weight'],
    status: 'matched',
    ...overrides,
  };
}

function makeValidRecipeBody(overrides: Record<string, unknown> = {}) {
  return {
    recipeName: 'High Protein Oats',
    description: 'Breakfast oats bowl',
    foodCategory: 'Indian Meals',
    ingredients: [makeValidIngredient()],
    totalWeightGrams: 250,
    totalCalories: 380,
    totalProtein: 28,
    totalCarbohydrates: 45,
    totalFat: 8,
    totalFiber: 6,
    servingCount: 2,
    perServingNutrition: {
      weightGrams: 125,
      calories: 190,
      proteinG: 14,
      carbsG: 22.5,
      fatG: 4,
      fiberG: 3,
    },
    preparationMethod: 'Simmer oats in milk for 5 minutes.',
    imageUrl: 'https://images.unsplash.com/photo-123456.jpg',
    isFavorite: true,
    provenanceSummary: 'verified_records',
    ...overrides,
  };
}

function makeValidSource(overrides: Record<string, unknown> = {}) {
  return {
    id: 'kb-hypertrophy-acsm-2009__chunk_0',
    docId: 'kb-hypertrophy-acsm-2009',
    title: 'ACSM Resistance Training',
    section: 'Hypertrophy',
    category: 'Training',
    organization: 'ACSM',
    reference: 'Med Sci Sports Exerc 2009',
    publicationYear: '2009',
    excerpt: 'Train each major muscle group 2-3 times per week.',
    relevanceScore: 0.92,
    ...overrides,
  };
}

function makeValidMessage(overrides: Record<string, unknown> = {}) {
  return {
    id: 'msg_1',
    sender: 'user',
    content: 'How much protein should I eat daily?',
    timestamp: '10:30 AM',
    createdAtIso: '2026-12-22T05:00:00.000Z',
    highlights: ['Protein intake'],
    sources: [],
    noRelevantKnowledge: false,
    ...overrides,
  };
}

async function main() {
  process.env.RATE_LIMIT_STORE = 'file';
  const rateFile1 = path.join(os.tmpdir(), `fitmind-writes-rl-1-${Date.now()}.json`);
  const rateFile2 = path.join(os.tmpdir(), `fitmind-writes-rl-2-${Date.now()}.json`);

  const testTokens: Record<string, { uid: string; email: string; email_verified: boolean }> = {
    'token-user-a-verified-000000000': {
      uid: 'uid-user-a',
      email: 'a@fitmind.test',
      email_verified: true,
    },
    'token-user-b-verified-000000000': {
      uid: 'uid-user-b',
      email: 'b@fitmind.test',
      email_verified: true,
    },
    'token-user-c-unverified-0000000': {
      uid: 'uid-user-c',
      email: 'c@fitmind.test',
      email_verified: false,
    },
  };

  const authMiddleware = createFirebaseAuthMiddleware({
    requireEmailVerified: true,
    verifyIdToken: async (token) => {
      const found = testTokens[token];
      if (!found) throw new Error('Invalid token');
      return found;
    },
  });

  const fakeDb = new InMemoryFirestore();

  const appWithDb = await createApp({
    disableStaticServing: true,
    authMiddleware,
    adminFirestore: fakeDb as unknown as Firestore,
    rateLimitStorePath: rateFile1,
    apiRateLimit: { windowMs: 60_000, maxRequests: 200 },
  });

  const appWithoutDb = await createApp({
    disableStaticServing: true,
    authMiddleware,
    adminFirestore: null,
    rateLimitStorePath: rateFile2,
    apiRateLimit: { windowMs: 60_000, maxRequests: 200 },
  });

  const serverWithDb = await new Promise<ReturnType<typeof appWithDb.listen>>((resolve) => {
    const srv = appWithDb.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const serverWithoutDb = await new Promise<ReturnType<typeof appWithoutDb.listen>>((resolve) => {
    const srv = appWithoutDb.listen(0, '127.0.0.1', () => resolve(srv));
  });

  const baseUrl = `http://127.0.0.1:${(serverWithDb.address() as AddressInfo).port}`;
  const noDbUrl = `http://127.0.0.1:${(serverWithoutDb.address() as AddressInfo).port}`;

  const authA = {
    Authorization: 'Bearer token-user-a-verified-000000000',
    'Content-Type': 'application/json',
  };
  const authB = {
    Authorization: 'Bearer token-user-b-verified-000000000',
    'Content-Type': 'application/json',
  };
  const authUnverified = {
    Authorization: 'Bearer token-user-c-unverified-0000000',
    'Content-Type': 'application/json',
  };

  try {
    await runTest('1. Missing authentication returns 401 on all recipe & conversation write routes', async () => {
      const checks = [
        fetch(`${baseUrl}/api/recipes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }),
        fetch(`${baseUrl}/api/recipes/rcp_1`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{}' }),
        fetch(`${baseUrl}/api/recipes/rcp_1`, { method: 'DELETE' }),
        fetch(`${baseUrl}/api/assistant/conversations`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }),
        fetch(`${baseUrl}/api/assistant/conversations/conv_1`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{}' }),
        fetch(`${baseUrl}/api/assistant/conversations/conv_1`, { method: 'DELETE' }),
      ];
      const responses = await Promise.all(checks);
      for (const r of responses) {
        assert.equal(r.status, 401);
      }
    });

    await runTest('2. Unverified email token returns 401 on recipe & conversation routes', async () => {
      const r1 = await fetch(`${baseUrl}/api/recipes`, {
        method: 'POST',
        headers: authUnverified,
        body: JSON.stringify(makeValidRecipeBody()),
      });
      assert.equal(r1.status, 401);

      const r2 = await fetch(`${baseUrl}/api/assistant/conversations/conv_1`, {
        method: 'PUT',
        headers: authUnverified,
        body: JSON.stringify({ title: 'Chat', messages: [] }),
      });
      assert.equal(r2.status, 401);
    });

    await runTest('3. Missing Admin Firestore returns controlled HTTP 503', async () => {
      const r1 = await fetch(`${noDbUrl}/api/recipes`, {
        method: 'POST',
        headers: authA,
        body: JSON.stringify(makeValidRecipeBody()),
      });
      assert.equal(r1.status, 503);
      const b1 = (await r1.json()) as { error?: string };
      assert.ok(b1.error && !b1.error.includes('at '));

      const r2 = await fetch(`${noDbUrl}/api/assistant/conversations/conv_1`, {
        method: 'PUT',
        headers: authA,
        body: JSON.stringify({ title: 'Chat', messages: [] }),
      });
      assert.equal(r2.status, 503);

      const r3 = await fetch(`${noDbUrl}/api/recipes/rcp_1`, {
        method: 'DELETE',
        headers: authA,
      });
      assert.equal(r3.status, 503);
    });

    await runTest('4. POST /api/recipes creates recipe with server ownership, timestamps, and duplicate 409', async () => {
      const res = await fetch(`${baseUrl}/api/recipes`, {
        method: 'POST',
        headers: authA,
        body: JSON.stringify(makeValidRecipeBody({ id: 'rcp_test_1' })),
      });
      assert.equal(res.status, 201);
      const data = (await res.json()) as { id: string; recipe: Record<string, unknown> };
      assert.equal(data.id, 'rcp_test_1');
      assert.equal(data.recipe.userId, 'uid-user-a');

      const stored = fakeDb.docs.get('users/uid-user-a/recipes/rcp_test_1');
      assert.ok(stored, 'Recipe must be stored at users/{uid}/recipes/{recipeId}');
      assert.equal(stored.userId, 'uid-user-a');
      assert.ok((stored.createdAt as { __serverTimestamp?: boolean })?.__serverTimestamp);
      assert.ok((stored.updatedAt as { __serverTimestamp?: boolean })?.__serverTimestamp);

      // Duplicate ID returns 409
      const dup = await fetch(`${baseUrl}/api/recipes`, {
        method: 'POST',
        headers: authA,
        body: JSON.stringify(makeValidRecipeBody({ id: 'rcp_test_1' })),
      });
      assert.equal(dup.status, 409);

      // Omitted ID is generated securely by server
      const autoRes = await fetch(`${baseUrl}/api/recipes`, {
        method: 'POST',
        headers: authA,
        body: JSON.stringify(makeValidRecipeBody()),
      });
      assert.equal(autoRes.status, 201);
      const autoData = (await autoRes.json()) as { id: string };
      assert.match(autoData.id, /^rcp_\d+_[a-f0-9]+$/);
      assert.ok(fakeDb.docs.has(`users/uid-user-a/recipes/${autoData.id}`));
    });

    await runTest('5. PUT /api/recipes/:id updates recipe without body id and preserves createdAt', async () => {
      const beforeDoc = fakeDb.docs.get('users/uid-user-a/recipes/rcp_test_1')!;
      const res = await fetch(`${baseUrl}/api/recipes/rcp_test_1`, {
        method: 'PUT',
        headers: authA,
        body: JSON.stringify(makeValidRecipeBody({ recipeName: 'Updated Oats', isFavorite: false })),
      });
      assert.equal(res.status, 200);
      const afterDoc = fakeDb.docs.get('users/uid-user-a/recipes/rcp_test_1')!;
      assert.equal(afterDoc.recipeName, 'Updated Oats');
      assert.equal(afterDoc.isFavorite, false);
      assert.deepEqual(afterDoc.createdAt, beforeDoc.createdAt);
      assert.notDeepEqual(afterDoc.updatedAt, beforeDoc.updatedAt);

      // Body containing id on PUT is rejected with 400
      const withId = await fetch(`${baseUrl}/api/recipes/rcp_test_1`, {
        method: 'PUT',
        headers: authA,
        body: JSON.stringify(makeValidRecipeBody({ id: 'rcp_test_1' })),
      });
      assert.equal(withId.status, 400);
    });

    await runTest('6. Cross-user ownership enforcement for recipes', async () => {
      // Spoofed userId in body rejected with 403
      const spoof = await fetch(`${baseUrl}/api/recipes`, {
        method: 'POST',
        headers: authA,
        body: JSON.stringify(makeValidRecipeBody({ userId: 'uid-user-b' })),
      });
      assert.equal(spoof.status, 403);

      // User B cannot update or delete User A's recipe (isolated under users/uid-user-b)
      const crossUpdate = await fetch(`${baseUrl}/api/recipes/rcp_test_1`, {
        method: 'PUT',
        headers: authB,
        body: JSON.stringify(makeValidRecipeBody({ recipeName: 'Stolen' })),
      });
      assert.equal(crossUpdate.status, 404);

      const crossDelete = await fetch(`${baseUrl}/api/recipes/rcp_test_1`, {
        method: 'DELETE',
        headers: authB,
      });
      assert.equal(crossDelete.status, 404);

      // Even if a corrupted doc under User A path has wrong userId, route returns 403
      fakeDb.docs.set('users/uid-user-a/recipes/rcp_corrupt', {
        ...makeValidRecipeBody(),
        id: 'rcp_corrupt',
        userId: 'uid-user-b',
      });
      const corruptUpdate = await fetch(`${baseUrl}/api/recipes/rcp_corrupt`, {
        method: 'PUT',
        headers: authA,
        body: JSON.stringify(makeValidRecipeBody()),
      });
      assert.equal(corruptUpdate.status, 403);
      const corruptDelete = await fetch(`${baseUrl}/api/recipes/rcp_corrupt`, {
        method: 'DELETE',
        headers: authA,
      });
      assert.equal(corruptDelete.status, 403);
    });

    await runTest('7. Recipe validation rejects invalid payloads, URLs, enums, numbers, and oversized arrays', async () => {
      const invalidCases: Array<[string, Record<string, unknown>]> = [
        ['unexpected field', makeValidRecipeBody({ extra: 'nope' })],
        ['client createdAt', makeValidRecipeBody({ createdAt: '2026-01-01' })],
        ['invalid foodCategory', makeValidRecipeBody({ foodCategory: 'Junk Food' })],
        ['invalid provenanceSummary', makeValidRecipeBody({ provenanceSummary: 'made_up' })],
        ['too many ingredients', makeValidRecipeBody({ ingredients: Array.from({ length: 31 }, (_, i) => makeValidIngredient({ id: `i${i}` })) })],
        ['too many assumptions', makeValidRecipeBody({ ingredients: [makeValidIngredient({ assumptions: ['1', '2', '3', '4', '5', '6'] })] })],
        ['string calories', makeValidRecipeBody({ totalCalories: '400' })],
        ['negative servingCount', makeValidRecipeBody({ servingCount: 0 })],
        ['extra perServingNutrition key', makeValidRecipeBody({ perServingNutrition: { weightGrams: 10, calories: 10, proteinG: 1, carbsG: 1, fatG: 1, fiberG: 1, sugarG: 5 } })],
        ['http image URL', makeValidRecipeBody({ imageUrl: 'http://example.com/a.jpg' })],
        ['loopback image URL', makeValidRecipeBody({ imageUrl: 'https://127.0.0.1/a.jpg' })],
        ['javascript image URL', makeValidRecipeBody({ imageUrl: 'javascript:alert(1)' })],
      ];

      for (const [label, body] of invalidCases) {
        const res = await fetch(`${baseUrl}/api/recipes`, {
          method: 'POST',
          headers: authA,
          body: JSON.stringify(body),
        });
        assert.equal(res.status, 400, `Expected 400 for case: ${label}`);
      }

      const badIdRes = await fetch(`${baseUrl}/api/recipes/bad$id`, {
        method: 'PUT',
        headers: authA,
        body: JSON.stringify(makeValidRecipeBody()),
      });
      assert.equal(badIdRes.status, 400);
    });

    await runTest('8. Recipe ingredient with foodId: null is accepted and normalized to empty string', async () => {
      const res = await fetch(`${baseUrl}/api/recipes`, {
        method: 'POST',
        headers: authA,
        body: JSON.stringify(
          makeValidRecipeBody({
            id: 'rcp_null_foodid',
            ingredients: [makeValidIngredient({ foodId: null, status: 'unmatched' })],
          })
        ),
      });
      assert.equal(res.status, 201);
      const stored = fakeDb.docs.get('users/uid-user-a/recipes/rcp_null_foodid')!;
      const ings = stored.ingredients as Array<{ foodId: string }>;
      assert.equal(ings[0].foodId, '');
    });

    await runTest('9. DELETE /api/recipes/:id deletes owned recipe and returns 404 when missing', async () => {
      const del = await fetch(`${baseUrl}/api/recipes/rcp_test_1`, {
        method: 'DELETE',
        headers: authA,
      });
      assert.equal(del.status, 200);
      assert.equal(fakeDb.docs.has('users/uid-user-a/recipes/rcp_test_1'), false);

      const missing = await fetch(`${baseUrl}/api/recipes/rcp_test_1`, {
        method: 'DELETE',
        headers: authA,
      });
      assert.equal(missing.status, 404);
    });

    await runTest('10. Assistant conversation POST/PUT upsert preserves createdAt and redacts PII', async () => {
      const createRes = await fetch(`${baseUrl}/api/assistant/conversations`, {
        method: 'POST',
        headers: authA,
        body: JSON.stringify({
          id: 'conv_test_1',
          title: 'Ask coach john.doe@example.com',
          messages: [
            makeValidMessage({
              id: 'm1',
              sender: 'user',
              content: 'Email me at alice@fitmind.io or call 987-654-3210 about protein.',
            }),
            makeValidMessage({
              id: 'm2',
              sender: 'assistant',
              content: 'Aim for 1.6-2.2 g/kg daily protein.',
              sources: [makeValidSource()],
            }),
          ],
        }),
      });
      assert.equal(createRes.status, 201);
      const created = fakeDb.docs.get('users/uid-user-a/assistantConversations/conv_test_1')!;
      assert.equal(created.userId, 'uid-user-a');
      assert.equal(created.messageCount, 2);
      assert.deepEqual(created.sourceIds, ['kb-hypertrophy-acsm-2009__chunk_0']);
      assert.ok(!(String(created.title)).includes('john.doe@example.com'));
      assert.ok(String(created.title).includes('[redacted-email]'));
      assert.ok(String(created.lastQuestionPreview).includes('[redacted-email]'));
      assert.ok(String(created.lastQuestionPreview).includes('[redacted-phone]'));

      // Upsert existing preserves createdAt and bumps updatedAt
      const upsertRes = await fetch(`${baseUrl}/api/assistant/conversations/conv_test_1`, {
        method: 'PUT',
        headers: authA,
        body: JSON.stringify({
          title: 'Updated Coaching Chat',
          messages: [
            makeValidMessage({ id: 'm1', sender: 'user', content: 'Updated question' }),
          ],
        }),
      });
      assert.equal(upsertRes.status, 200);
      const upsertBody = (await upsertRes.json()) as { created: boolean };
      assert.equal(upsertBody.created, false);
      const updated = fakeDb.docs.get('users/uid-user-a/assistantConversations/conv_test_1')!;
      assert.deepEqual(updated.createdAt, created.createdAt);
      assert.notDeepEqual(updated.updatedAt, created.updatedAt);
      assert.equal(updated.messageCount, 1);

      // Upsert brand-new ID creates it with server timestamps
      const upsertNew = await fetch(`${baseUrl}/api/assistant/conversations/conv_new_2`, {
        method: 'PUT',
        headers: authA,
        body: JSON.stringify({ title: 'Brand New', messages: [] }),
      });
      assert.equal(upsertNew.status, 200);
      assert.equal(((await upsertNew.json()) as { created: boolean }).created, true);
      assert.ok(fakeDb.docs.has('users/uid-user-a/assistantConversations/conv_new_2'));
    });

    await runTest('11. Conversation validation rejects oversized arrays, invalid sources, and extra fields', async () => {
      const invalidCases: Array<[string, Record<string, unknown>]> = [
        ['41 messages', { title: 'Chat', messages: Array.from({ length: 41 }, (_, i) => makeValidMessage({ id: `m${i}` })) }],
        ['6 sources', { title: 'Chat', messages: [makeValidMessage({ sources: Array.from({ length: 6 }, (_, i) => makeValidSource({ id: `src_${i}` })) })] }],
        ['7 highlights', { title: 'Chat', messages: [makeValidMessage({ highlights: ['1', '2', '3', '4', '5', '6', '7'] })] }],
        ['21 sourceIds', { title: 'Chat', messages: [], sourceIds: Array.from({ length: 21 }, (_, i) => `src_${i}`) }],
        ['invalid sourceId', { title: 'Chat', messages: [], sourceIds: ['bad source id!'] }],
        ['unexpected field', { title: 'Chat', messages: [], extra: true }],
        ['client createdAt', { title: 'Chat', messages: [], createdAt: '2026-01-01' }],
        ['id in PUT body', { id: 'conv_test_1', title: 'Chat', messages: [] }],
        ['invalid sender', { title: 'Chat', messages: [makeValidMessage({ sender: 'system' })] }],
        ['invalid relevanceScore', { title: 'Chat', messages: [makeValidMessage({ sources: [makeValidSource({ relevanceScore: 1.5 })] })] }],
      ];

      for (const [label, body] of invalidCases) {
        const res = await fetch(`${baseUrl}/api/assistant/conversations/conv_test_1`, {
          method: 'PUT',
          headers: authA,
          body: JSON.stringify(body),
        });
        assert.equal(res.status, 400, `Expected 400 for case: ${label}`);
      }
    });

    await runTest('12. Large valid 40-message conversation (>64KB) succeeds on conversation route', async () => {
      const largeMessages = Array.from({ length: 40 }, (_, i) =>
        makeValidMessage({
          id: `large_m_${i}`,
          sender: i % 2 === 0 ? 'user' : 'assistant',
          content: 'A'.repeat(2500),
        })
      );
      const payload = JSON.stringify({ title: 'Long Coaching Chat', messages: largeMessages });
      assert.ok(Buffer.byteLength(payload, 'utf8') > 64 * 1024, 'Payload should exceed 64KB');

      const res = await fetch(`${baseUrl}/api/assistant/conversations/conv_large_40`, {
        method: 'PUT',
        headers: authA,
        body: payload,
      });
      assert.equal(res.status, 200);
    });

    await runTest('13. DELETE /api/assistant/conversations/:id isolates users and returns 404 when missing', async () => {
      const crossDel = await fetch(`${baseUrl}/api/assistant/conversations/conv_test_1`, {
        method: 'DELETE',
        headers: authB,
      });
      assert.equal(crossDel.status, 404);

      const del = await fetch(`${baseUrl}/api/assistant/conversations/conv_test_1`, {
        method: 'DELETE',
        headers: authA,
      });
      assert.equal(del.status, 200);
      assert.equal(
        fakeDb.docs.has('users/uid-user-a/assistantConversations/conv_test_1'),
        false
      );
    });
  } finally {
    await new Promise<void>((resolve) => serverWithDb.close(() => resolve()));
    await new Promise<void>((resolve) => serverWithoutDb.close(() => resolve()));
    for (const f of [rateFile1, rateFile2]) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // ignore cleanup
      }
    }
  }

  const passed = results.filter((r) => r.passed).length;
  console.log(`\nBackend Write Migration Tests: ${passed}/${results.length} tests passed.`);
  if (passed !== results.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Backend write test suite crashed:', err);
  process.exit(1);
});
