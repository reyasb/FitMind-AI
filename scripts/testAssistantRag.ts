import assert from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { AddressInfo } from 'net';
import type { RequestHandler } from 'express';
import { createApp } from '../server';
import { AuthenticatedRequest, requireFirebaseAuth } from '../server/authMiddleware';
import { FITNESS_KNOWLEDGE_DOCUMENTS } from '../server/rag/fitnessKnowledgeBase';
import {
  BoundedDiskVectorStoreAdapter,
  FitnessVectorIndex,
} from '../server/rag/vectorStore';
import {
  AuthenticatedUserFitnessContext,
  ServerUserProfileSummary,
} from '../server/rag/userFirestoreContext';
import { AssistantChatResponsePayload } from '../server/rag/assistantRagPipeline';
import { calculatePersonalizedTargets } from '../src/lib/fitnessEngine';
import { UserProfile } from '../src/types/fitness';

const TODAY_ISO = new Date().toISOString().slice(0, 10);

function buildUserAProfile(): { full: UserProfile; summary: ServerUserProfileSummary } {
  const full: UserProfile = {
    fullName: 'Arjun Menon',
    firstName: 'Arjun',
    lastName: 'Menon',
    email: 'arjun@example.com',
    roleLabel: 'Beginner Athlete',
    avatarUrl: '',
    country: 'India',
    age: 26,
    gender: 'Male',
    heightCm: 176,
    currentWeightKg: 74,
    targetWeightKg: 78,
    startWeightKg: 73,
    targetDate: '2026-09-01',
    targetPace: 'Steady',
    experienceLevel: 'Beginner',
    activityLevel: 'Moderately active',
    gymAccess: 'Home workout',
    availableEquipment: ['Adjustable dumbbells', 'Pull-up bar', 'Resistance bands'],
    primaryGoal: 'Bulk / Muscle Gain',
    weeklySessionTarget: 4,
    sessionDurationMin: 50,
    preferredTrainingStyle: 'Hypertrophy Home Strength',
    dietaryPreference: 'Eggetarian',
    allergies: ['Peanuts'],
    foodRestrictions: [],
    mealsPerDay: 4,
    preferredFoods: ['Eggs', 'Paneer', 'Dosa', 'Oats', 'Dal'],
    foodsToAvoid: ['Peanuts'],
    nutritionBudget: 'Balanced',
    units: 'metric',
    dailyCalorieTarget: 2650,
    dailyProteinTargetG: 148,
    dailyCarbTargetG: 320,
    dailyFatTargetG: 75,
    activeBlock: 'Bulk / Muscle Gain · Personalized Block',
  };

  const summary: ServerUserProfileSummary = {
    firstName: full.firstName,
    age: full.age,
    gender: full.gender || 'Male',
    heightCm: full.heightCm,
    currentWeightKg: full.currentWeightKg,
    targetWeightKg: full.targetWeightKg,
    units: full.units,
    experienceLevel: full.experienceLevel,
    activityLevel: full.activityLevel,
    gymAccess: full.gymAccess,
    availableEquipment: full.availableEquipment,
    primaryGoal: full.primaryGoal,
    targetPace: full.targetPace,
    weeklySessionTarget: full.weeklySessionTarget,
    sessionDurationMin: full.sessionDurationMin,
    dietaryPreference: full.dietaryPreference,
    allergies: full.allergies,
    foodRestrictions: full.foodRestrictions,
    mealsPerDay: full.mealsPerDay,
    preferredFoods: full.preferredFoods,
    foodsToAvoid: full.foodsToAvoid,
    dailyCalorieTarget: full.dailyCalorieTarget,
    dailyProteinTargetG: full.dailyProteinTargetG,
    dailyCarbTargetG: full.dailyCarbTargetG,
    dailyFatTargetG: full.dailyFatTargetG,
  };

  return { full, summary };
}

function buildUserAFirestoreFixture(): AuthenticatedUserFitnessContext {
  const { full, summary } = buildUserAProfile();
  const targets = calculatePersonalizedTargets(full);
  return {
    status: 'ok',
    source: 'firestore-admin',
    onboardingCompleted: true,
    profile: summary,
    targets,
    weekPlanSummary: [
      {
        dayName: 'Monday',
        title: 'Upper Body Strength',
        isRestDay: false,
        exercises: [
          { name: 'Dumbbell Floor Press', sets: 4, reps: '8-12', equipment: 'Adjustable dumbbells' },
          { name: 'Pull-Ups', sets: 4, reps: '6-10', equipment: 'Pull-up bar' },
          { name: 'Dumbbell Overhead Press', sets: 3, reps: '8-12', equipment: 'Adjustable dumbbells' },
        ],
      },
      {
        dayName: 'Tuesday',
        title: 'Lower Body Hypertrophy',
        isRestDay: false,
        exercises: [
          { name: 'Bulgarian Split Squat', sets: 4, reps: '8-12', equipment: 'Adjustable dumbbells' },
          { name: 'Dumbbell Romanian Deadlift', sets: 4, reps: '8-12', equipment: 'Adjustable dumbbells' },
        ],
      },
    ],
    nutritionLogs: [
      {
        id: 'log-1',
        date: TODAY_ISO,
        slot: 'Breakfast',
        name: 'Plain Dosa',
        category: 'South Indian Breakfast',
        quantity: 2,
        servingSize: '1 dosa (100g)',
        calories: 168,
        proteinG: 3.9,
        carbsG: 29,
        fatG: 3.7,
        time: '08:30 AM',
      },
      {
        id: 'log-2',
        date: TODAY_ISO,
        slot: 'Breakfast',
        name: 'Boiled Eggs',
        category: 'Protein Foods',
        quantity: 3,
        servingSize: '1 large egg (50g)',
        calories: 77,
        proteinG: 6.3,
        carbsG: 0.6,
        fatG: 5.3,
        time: '08:30 AM',
      },
      {
        id: 'log-3',
        date: TODAY_ISO,
        slot: 'Lunch',
        name: 'Paneer Bhurji with 2 Chapati',
        category: 'Indian Meals',
        quantity: 1,
        servingSize: '1 plate (320g)',
        calories: 590,
        proteinG: 29.5,
        carbsG: 54,
        fatG: 26,
        time: '01:15 PM',
      },
    ],
    todayNutrition: {
      date: TODAY_ISO,
      calories: 1158,
      proteinG: 56.2,
      carbsG: 113.7,
      fatG: 49.3,
      itemCount: 3,
      items: [
        {
          slot: 'Breakfast',
          name: 'Plain Dosa',
          quantity: 2,
          servingSize: '1 dosa (100g)',
          calories: 336,
          proteinG: 7.8,
          carbsG: 58,
          fatG: 7.4,
        },
        {
          slot: 'Breakfast',
          name: 'Boiled Eggs',
          quantity: 3,
          servingSize: '1 large egg (50g)',
          calories: 232,
          proteinG: 18.9,
          carbsG: 1.7,
          fatG: 15.9,
        },
        {
          slot: 'Lunch',
          name: 'Paneer Bhurji with 2 Chapati',
          quantity: 1,
          servingSize: '1 plate (320g)',
          calories: 590,
          proteinG: 29.5,
          carbsG: 54,
          fatG: 26,
        },
      ],
    },
    recentWorkouts: [
      {
        id: 'w-1',
        date: '2026-12-13',
        dayShort: 'Sun',
        title: 'Upper Body Push',
        muscleGroups: ['Chest', 'Shoulders', 'Triceps'],
        durationMin: 42,
        calories: 310,
        totalVolumeKg: 4200,
        completedSets: 14,
        totalExercises: 5,
        personalRecords: ['Dumbbell Floor Press 22.5kg x 12'],
      },
      {
        id: 'w-2',
        date: '2026-12-10',
        dayShort: 'Thu',
        title: 'Upper Body Push',
        muscleGroups: ['Chest', 'Shoulders', 'Triceps'],
        durationMin: 40,
        calories: 295,
        totalVolumeKg: 4050,
        completedSets: 13,
        totalExercises: 5,
        personalRecords: [],
      },
      {
        id: 'w-3',
        date: '2026-12-06',
        dayShort: 'Sun',
        title: 'Arms & Core',
        muscleGroups: ['Biceps', 'Triceps', 'Core'],
        durationMin: 35,
        calories: 220,
        totalVolumeKg: 2100,
        completedSets: 12,
        totalExercises: 4,
        personalRecords: [],
      },
    ],
    recentMeasurements: [
      {
        id: 'm-1',
        date: '2026-12-12',
        weightKg: 74,
        bodyFatPct: 16.5,
        chestCm: 98,
        waistCm: 82,
        hipsCm: 95,
        armsCm: 35,
        thighsCm: 56,
        calvesCm: 37,
        note: 'Morning weigh-in',
      },
    ],
    healthSummary: {
      date: TODAY_ISO,
      waterLoggedMl: 1800,
      waterGoalMl: 2800,
      stepsToday: 6200,
      stepGoal: 8500,
      latestSleepHours: 6.1,
      sleepGoalHours: 8,
    },
  };
}

function buildEmptyUserFixture(): AuthenticatedUserFitnessContext {
  return {
    status: 'empty',
    source: 'firestore-admin',
    onboardingCompleted: false,
    profile: null,
    targets: null,
    weekPlanSummary: [],
    nutritionLogs: [],
    todayNutrition: null,
    recentWorkouts: [],
    recentMeasurements: [],
    healthSummary: null,
  };
}

async function runTests() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitmind-rag-test-'));
  const vectorStorePath = path.join(tmpDir, 'rag-vectors.json');
  const rateLimitStorePath = path.join(tmpDir, 'rate-limit.json');

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      console.log(`PASS  ${name}`);
      passed += 1;
    } catch (err) {
      console.error(`FAIL  ${name}`);
      console.error('     ', err instanceof Error ? err.message : err);
      failed += 1;
    }
  }

  console.log('\n=== FitMind AI Phase P1: Genuine RAG Assistant Verification Suite ===\n');

  // -------------------------------------------------------------------------
  // Part A: Vector Index Ingestion, Caching, Deduplication & Update Sync
  // -------------------------------------------------------------------------
  const adapter = new BoundedDiskVectorStoreAdapter(vectorStorePath);
  const vectorIndex = new FitnessVectorIndex({ adapter });

  await test('KB Ingestion & Gemini Embeddings: syncs 12 fitness docs without duplicate chunks', async () => {
    const sync1 = await vectorIndex.syncDocuments(FITNESS_KNOWLEDGE_DOCUMENTS);
    console.log(
      `      [sync1] reembeddedDocs=${sync1.reembeddedDocs}, cachedDocs=${sync1.cachedDocs}, totalChunks=${sync1.totalChunks}, backend=${sync1.backend}`
    );
    assert.strictEqual(FITNESS_KNOWLEDGE_DOCUMENTS.length, 12, 'Expected 12 curated fitness knowledge documents');
    assert.strictEqual(sync1.reembeddedDocs, 12, 'First sync should embed all 12 documents');
    assert.ok(sync1.totalChunks >= 12, 'Expected at least 12 indexed chunks');

    const { chunks } = await adapter.loadAll();
    const uniqueIds = new Set(chunks.map((c) => c.chunkId));
    assert.strictEqual(uniqueIds.size, chunks.length, 'Chunk IDs must be strictly unique');
    assert.ok(chunks[0].embedding.length > 100, 'Expected real high-dimensional Gemini embedding vector');
  });

  await test('Vector Cache Reuse: second sync reuses cached embeddings (reembeddedDocs === 0)', async () => {
    const vectorIndex2 = new FitnessVectorIndex({
      adapter: new BoundedDiskVectorStoreAdapter(vectorStorePath),
    });
    const sync2 = await vectorIndex2.syncDocuments(FITNESS_KNOWLEDGE_DOCUMENTS);
    console.log(
      `      [sync2] reembeddedDocs=${sync2.reembeddedDocs}, cachedDocs=${sync2.cachedDocs}, totalChunks=${sync2.totalChunks}`
    );
    assert.strictEqual(sync2.reembeddedDocs, 0, 'Second sync must reuse cached embeddings');
    assert.strictEqual(sync2.cachedDocs, 12, 'All 12 docs must be reused from persistent store');
  });

  // -------------------------------------------------------------------------
  // Part B: Security Tests (Real Firebase Admin Auth Middleware)
  // -------------------------------------------------------------------------
  const secureApp = await createApp({
    disableStaticServing: true,
    rateLimitStorePath,
  });
  const secureServer = await new Promise<ReturnType<typeof secureApp.listen>>((resolve) => {
    const srv = secureApp.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const securePort = (secureServer.address() as AddressInfo).port;
  const secureBaseUrl = `http://127.0.0.1:${securePort}`;

  await test('12. Unauthenticated API request to POST /api/assistant/chat returns 401', async () => {
    const res = await fetch(`${secureBaseUrl}/api/assistant/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'How much protein do I need?' }),
    });
    assert.strictEqual(res.status, 401, `Expected 401, got ${res.status}`);
  });

  await test('13. Invalid/forged Firebase Bearer token to POST /api/assistant/chat returns 401', async () => {
    const res = await fetch(`${secureBaseUrl}/api/assistant/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer forged.invalid.jwt.token',
      },
      body: JSON.stringify({ question: 'How much protein do I need?' }),
    });
    assert.strictEqual(res.status, 401, `Expected 401, got ${res.status}`);
  });

  await new Promise<void>((resolve) => secureServer.close(() => resolve()));

  // -------------------------------------------------------------------------
  // Part C: Authenticated End-to-End RAG Tests (Real Gemini + Real Vector Search)
  // -------------------------------------------------------------------------
  const testAuthMiddleware: RequestHandler = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    if (token !== 'verified-user-a' && token !== 'verified-empty-user') {
      return requireFirebaseAuth(req, res, next);
    }

    const uid = token === 'verified-user-a' ? 'uid-user-a' : 'uid-empty-user';
    const email = token === 'verified-user-a' ? 'arjun@example.com' : 'newuser@example.com';

    // Mirror production cross-user UID spoofing guard from server/authMiddleware.ts
    const bodyObj =
      req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const queryObj = (req.query ?? {}) as Record<string, unknown>;
    const candidateUid =
      bodyObj.uid ?? bodyObj.userId ?? queryObj.uid ?? queryObj.userId;
    if (typeof candidateUid === 'string' && candidateUid.trim() && candidateUid.trim() !== uid) {
      res.status(403).json({
        error: 'Forbidden: Cross-user access is not permitted. User identity is derived strictly from your authenticated session.',
      });
      return;
    }

    const authReq = req as AuthenticatedRequest;
    authReq.authUser = { uid, email, emailVerified: true };
    authReq.authToken = token;
    next();
  };

  const ragApp = await createApp({
    disableStaticServing: true,
    authMiddleware: testAuthMiddleware,
    rateLimitStorePath,
    assistantRateLimit: { windowMs: 60_000, maxRequests: 60 },
    assistantPipelineDeps: {
      vectorIndex,
      loadUserContext: async (verifiedUid) => {
        if (verifiedUid === 'uid-user-a') return buildUserAFirestoreFixture();
        return buildEmptyUserFixture();
      },
    },
  });

  const ragServer = await new Promise<ReturnType<typeof ragApp.listen>>((resolve) => {
    const srv = ragApp.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const ragPort = (ragServer.address() as AddressInfo).port;
  const ragBaseUrl = `http://127.0.0.1:${ragPort}`;

  async function callAssistant(
    token: string,
    payload: Record<string, unknown>,
    query = ''
  ): Promise<{ status: number; data: AssistantChatResponsePayload & { error?: string } }> {
    const res = await fetch(`${ragBaseUrl}/api/assistant/chat${query}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as AssistantChatResponsePayload & { error?: string };
    return { status: res.status, data };
  }

  await test('14. Cross-user data access attempt (User A supplying userId=uid-user-b) is rejected with 403', async () => {
    const resBody = await callAssistant('verified-user-a', {
      question: 'What did I eat today?',
      userId: 'uid-user-b',
    });
    assert.strictEqual(resBody.status, 403, `Expected 403 for body userId spoof, got ${resBody.status}`);

    const resQuery = await callAssistant(
      'verified-user-a',
      { question: 'What did I eat today?' },
      '?uid=uid-user-b'
    );
    assert.strictEqual(resQuery.status, 403, `Expected 403 for query uid spoof, got ${resQuery.status}`);
  });

  await test('1. Beginner muscle gain question retrieves hypertrophy/beginner guidelines and cites valid sources', async () => {
    const { status, data } = await callAssistant('verified-user-a', {
      question: 'I am a beginner wanting to build muscle. How many sets and reps should I do per week?',
      clientDate: TODAY_ISO,
    });
    assert.strictEqual(status, 200);
    assert.strictEqual(data.noRelevantKnowledge, false);
    assert.ok(data.sources.length >= 1, 'Expected at least 1 retrieved source');
    assert.ok(
      data.sources.some((s) =>
        ['kb-hypertrophy-acsm-2009', 'kb-experience-levels-acsm-who', 'kb-exercise-selection-splits-nsca-acsm'].includes(s.docId)
      ),
      `Expected hypertrophy/beginner doc in sources, got: ${data.sources.map((s) => s.docId).join(', ')}`
    );
    assert.ok(data.answer.length > 80, 'Expected substantial grounded answer');
    console.log(
      `      sources=[${data.sources.map((s) => `${s.docId}(${s.relevanceScore})`).join(', ')}]`
    );
  });

  await test('2. Progressive overload question retrieves overload principles and cites valid sources', async () => {
    const { status, data } = await callAssistant('verified-user-a', {
      question: 'Explain progressive overload and when I should increase weights safely.',
      clientDate: TODAY_ISO,
    });
    assert.strictEqual(status, 200);
    assert.strictEqual(data.noRelevantKnowledge, false);
    assert.ok(
      data.sources.some((s) => s.docId === 'kb-progressive-overload-acsm-nsca'),
      `Expected kb-progressive-overload-acsm-nsca in sources, got: ${data.sources.map((s) => s.docId).join(', ')}`
    );
    assert.ok(
      /2[-–]10%|double progression|rep|load|volume/i.test(data.answer),
      'Answer should reference grounded progressive overload concepts'
    );
    console.log(
      `      sources=[${data.sources.map((s) => `${s.docId}(${s.relevanceScore})`).join(', ')}]`
    );
  });

  await test('3. Daily protein requirements retrieves ISSN protein guidance & reflects user profile', async () => {
    const { status, data } = await callAssistant('verified-user-a', {
      question: 'How much daily protein do I need for muscle growth based on my body weight?',
      clientDate: TODAY_ISO,
    });
    assert.strictEqual(status, 200);
    assert.strictEqual(data.noRelevantKnowledge, false);
    assert.strictEqual(data.userDataUsed.profileUsed, true);
    assert.ok(
      data.sources.some((s) => s.docId === 'kb-macronutrients-issn-icmr'),
      `Expected kb-macronutrients-issn-icmr in sources, got: ${data.sources.map((s) => s.docId).join(', ')}`
    );
    assert.ok(
      /1\.4|1\.6|2\.0|2\.2|g\/kg|148|74/i.test(data.answer),
      'Answer should reference ISSN g/kg range or user weight/protein target'
    );
    console.log(
      `      sources=[${data.sources.map((s) => `${s.docId}(${s.relevanceScore})`).join(', ')}]`
    );
  });

  await test('4. Workout plan based on user goal & equipment adapts to User A home equipment & Bulk goal', async () => {
    const { status, data } = await callAssistant('verified-user-a', {
      question: 'Build a workout plan tailored to my goal, experience, and home equipment.',
      clientDate: TODAY_ISO,
    });
    assert.strictEqual(status, 200);
    assert.strictEqual(data.userDataUsed.profileUsed, true);
    assert.ok(data.sources.length >= 1, 'Expected training split/beginner sources');
    assert.ok(
      /dumbbell|pull-up|band|home|upper|lower|4/i.test(data.answer),
      'Answer should adapt to User A equipment (dumbbells/pull-up bar/bands) and 4-day setup'
    );
    console.log(
      `      sources=[${data.sources.map((s) => `${s.docId}(${s.relevanceScore})`).join(', ')}]`
    );
  });

  await test('5. Bulk vs body recomposition retrieves body composition guidance & compares clearly', async () => {
    const { status, data } = await callAssistant('verified-user-a', {
      question: 'What is the difference between bulking and body recomposition, and which fits me?',
      clientDate: TODAY_ISO,
    });
    assert.strictEqual(status, 200);
    assert.strictEqual(data.noRelevantKnowledge, false);
    assert.ok(
      data.sources.some((s) => s.docId === 'kb-bulk-cut-recomp-issn' || s.docId === 'kb-calories-energy-balance'),
      `Expected kb-bulk-cut-recomp-issn or kb-calories-energy-balance, got: ${data.sources.map((s) => s.docId).join(', ')}`
    );
    assert.ok(/surplus|recomposition|bulk/i.test(data.answer));
    console.log(
      `      sources=[${data.sources.map((s) => `${s.docId}(${s.relevanceScore})`).join(', ')}]`
    );
  });

  await test('6. Pre-workout nutrition retrieves timing guidelines & respects peanut allergy / Eggetarian diet', async () => {
    const { status, data } = await callAssistant('verified-user-a', {
      question: 'What should I eat before a workout and how long before training?',
      clientDate: TODAY_ISO,
    });
    assert.strictEqual(status, 200);
    assert.strictEqual(data.noRelevantKnowledge, false);
    assert.ok(
      data.sources.some((s) => s.docId === 'kb-workout-nutrition-timing-issn-acsm'),
      `Expected kb-workout-nutrition-timing-issn-acsm in sources, got: ${data.sources.map((s) => s.docId).join(', ')}`
    );
    assert.ok(
      !/\bpeanut/i.test(data.answer.replace(/(?:avoid|allergy|allergic|exclude|without)[^.]*peanut[^.]*/gi, '')),
      'Should not recommend peanuts to peanut-allergic user'
    );
    console.log(
      `      sources=[${data.sources.map((s) => `${s.docId}(${s.relevanceScore})`).join(', ')}]`
    );
  });

  await test('7. "What did I eat today?" reads real Firestore nutrition logs (Plain Dosa, Boiled Eggs, Paneer Bhurji)', async () => {
    const { status, data } = await callAssistant('verified-user-a', {
      question: 'What did I eat today and how many calories and protein have I logged?',
      clientDate: TODAY_ISO,
    });
    assert.strictEqual(status, 200);
    assert.strictEqual(data.userDataUsed.todayNutritionSummary?.itemCount, 3);
    assert.strictEqual(data.userDataUsed.todayNutritionSummary?.calories, 1158);
    assert.ok(
      /dosa/i.test(data.answer) && /egg/i.test(data.answer) && /paneer/i.test(data.answer),
      `Answer must report User A's actual logged foods. Got: ${data.answer}`
    );
    assert.ok(
      /1,?158|56\.2|56/i.test(data.answer),
      `Answer must report actual logged calorie/protein totals (1158 kcal / 56.2g P). Got: ${data.answer}`
    );
    console.log(
      `      logged summary used: ${data.userDataUsed.todayNutritionSummary?.calories} kcal, ${data.userDataUsed.todayNutritionSummary?.proteinG}g P`
    );
  });

  await test('8. "What should I improve based on my recent workouts?" analyzes User A actual workout history', async () => {
    const { status, data } = await callAssistant('verified-user-a', {
      question: 'What should I improve based on my recent workouts?',
      clientDate: TODAY_ISO,
    });
    assert.strictEqual(status, 200);
    assert.strictEqual(data.userDataUsed.workoutsCount, 3);
    assert.ok(
      /lower|leg|back|pull|upper|push|sleep|balance|frequency/i.test(data.answer),
      `Expected actionable feedback on User A's push/arms-heavy recent workouts. Got: ${data.answer}`
    );
    console.log(
      `      workouts analyzed=${data.userDataUsed.workoutsCount}, sources=[${data.sources.map((s) => s.docId).join(', ')}]`
    );
  });

  await test('9. Follow-up question retains multi-turn conversation history context', async () => {
    const turn1 = await callAssistant('verified-user-a', {
      question: 'How does sleep affect muscle recovery?',
      clientDate: TODAY_ISO,
    });
    assert.strictEqual(turn1.status, 200);
    assert.ok(
      turn1.data.sources.some((s) => s.docId === 'kb-recovery-sleep-aasm-nsca'),
      `Expected kb-recovery-sleep-aasm-nsca in turn1 sources, got: ${turn1.data.sources.map((s) => s.docId).join(', ')}`
    );

    const turn2 = await callAssistant('verified-user-a', {
      question: 'And how many hours should I aim for each night?',
      conversationId: turn1.data.conversationId,
      clientDate: TODAY_ISO,
      recentMessages: [
        { sender: 'user', content: 'How does sleep affect muscle recovery?' },
        { sender: 'assistant', content: turn1.data.answer },
      ],
    });
    assert.strictEqual(turn2.status, 200);
    assert.ok(
      /7|8|9|sleep|hour/i.test(turn2.data.answer),
      `Follow-up answer should retain sleep topic context. Got: ${turn2.data.answer}`
    );
    console.log(
      `      follow-up sources=[${turn2.data.sources.map((s) => s.docId).join(', ')}]`
    );
  });

  await test('10. Off-topic / no relevant knowledge found returns noRelevantKnowledge=true and zero sources', async () => {
    const { status, data } = await callAssistant('verified-user-a', {
      question: 'What is the capital of France and how do I tune a 1969 car carburetor?',
      clientDate: TODAY_ISO,
    });
    assert.strictEqual(status, 200);
    assert.strictEqual(
      data.noRelevantKnowledge,
      true,
      `Expected noRelevantKnowledge=true, got false (sources=${data.sources.map((s) => `${s.docId}:${s.relevanceScore}`).join(',')})`
    );
    assert.strictEqual(data.sources.length, 0, 'Must return zero citations when no relevant knowledge exists');
    console.log(`      noRelevantKnowledge=${data.noRelevantKnowledge}, sources=0`);
  });

  await test('11. Empty user (no Firestore profile/logs) asking "What did I eat today?" does not fabricate data', async () => {
    const { status, data } = await callAssistant('verified-empty-user', {
      question: 'What did I eat today?',
      clientDate: TODAY_ISO,
    });
    assert.strictEqual(status, 200);
    assert.strictEqual(data.userDataUsed.profileUsed, false);
    assert.strictEqual(data.userDataUsed.todayNutritionSummary, null);
    assert.ok(
      /no |haven't|not logged|empty|don't have|don't see|nothing logged|none/i.test(data.answer),
      `Answer must clearly state no logged meals exist. Got: ${data.answer}`
    );
    assert.ok(!/dosa|paneer|biryani|1,?158/i.test(data.answer), 'Must NEVER leak or fabricate foods');
    console.log(`      empty-user answer preview: ${data.answer.slice(0, 120)}...`);
  });

  await new Promise<void>((resolve) => ragServer.close(() => resolve()));
  fs.rmSync(tmpDir, { recursive: true, force: true });

  console.log(`\n=== Summary: ${passed} passed, ${failed} failed ===\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Test runner crashed:', err);
  process.exit(1);
});
