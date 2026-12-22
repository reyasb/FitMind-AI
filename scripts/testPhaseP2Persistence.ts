/**
 * FitMind AI — Phase P2: Data Persistence & Integrity Verification Suite
 *
 * Exercises real application engines, migration helpers, date utilities,
 * Storage validation/ownership guards, Firestore/Storage security rules,
 * blueprint alignment, and rollback/idempotency guarantees.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  addDaysLocalIso,
  formatFriendlyDateLabel,
  getDayShortFromLocalIso,
  getLocalDateIso,
  getPastLocalDateIsos,
  isValidIsoDate,
} from '../src/lib/dateUtils';
import {
  buildMigratedDailyHealthLogFromLegacy,
  mergeRecordsByIdIdempotent,
  normalizeLegacyLocalProgressPhoto,
  normalizeLegacyNutritionLog,
  normalizeLegacyWorkoutRecord,
  recalculateWorkoutMetrics,
} from '../src/lib/dataMigration';
import {
  MAX_RAW_IMAGE_BYTES,
  validateLocalImageFile,
} from '../src/lib/localImageHelper';
import {
  buildResolvedItemFromRecord,
  convertResolvedItemToFoodLog,
} from '../src/lib/nutritionRagEngine';
import { FOOD_RECORD_BY_ID } from '../src/data/indianFoodKnowledgeBase';
import {
  buildUserRecipeObject,
  resolveRecipeIngredient,
} from '../src/lib/recipeNutritionEngine';
import { deriveWeeklyStepsFromDailyLogs } from '../src/services/firebaseService';
import {
  CompletedWorkoutRecord,
  DailyHealthLogRecord,
  FoodLogItem,
  ProgressPhoto,
} from '../src/types/fitness';

const ROOT = process.cwd();

interface TestResult {
  name: string;
  passed: boolean;
  detail: string;
}

const results: TestResult[] = [];

async function runScenario(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    results.push({ name, passed: true, detail: 'PASS' });
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, detail: msg });
    console.error(`  [FAIL] ${name}: ${msg}`);
  }
}

async function main() {
  console.log('\n=== FitMind AI — Phase P2: Data Persistence & Integrity Tests ===\n');

  const draftRules = fs.readFileSync(path.join(ROOT, 'DRAFT_firestore.rules'), 'utf8');
  const deployedRules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
  const firebaseJsonRaw = fs.readFileSync(path.join(ROOT, 'firebase.json'), 'utf8');
  const blueprintRaw = fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8');

  // 1. Recipe creation, text-only & local-only image handling & rules alignment
  await runScenario('1. Recipe CRUD (text-only / optional HTTPS) & DRAFT_firestore.rules alignment', () => {
    const milk = resolveRecipeIngredient({ query: 'milk', quantity: 250, servingUnit: 'ml' });
    const banana = resolveRecipeIngredient({ query: 'banana', quantity: 1, servingUnit: 'piece' });
    assert.ok(milk.ingredient.calories > 0, 'Milk ingredient must resolve deterministically');
    assert.ok(banana.ingredient.calories > 0, 'Banana ingredient must resolve deterministically');

    const textOnlyRecipe = buildUserRecipeObject({
      id: 'rec_shake',
      userId: 'user_alpha_123',
      draft: {
        recipeName: 'Peanut Banana Shake',
        description: 'Post-workout shake',
        foodCategory: 'Beverages',
        servingCount: 2,
        preparationMethod: 'Blend 45s',
        imageUrl: '',
        isFavorite: true,
        ingredients: [milk.ingredient, banana.ingredient],
      },
    });

    assert.equal(textOnlyRecipe.imageUrl, '', 'Text-only recipe must allow empty imageUrl');
    assert.equal(
      textOnlyRecipe.totalCalories,
      Math.round(milk.ingredient.calories + banana.ingredient.calories),
      'Total recipe calories must equal sum of ingredients'
    );
    assert.equal(
      textOnlyRecipe.perServingNutrition.calories,
      Math.round(textOnlyRecipe.totalCalories / 2),
      'Per-serving calories must equal total / servingCount'
    );
    assert.ok(draftRules.includes('match /recipes/{recipeId}'), 'DRAFT rules must include recipes');
    assert.ok(
      !draftRules.includes('imageStoragePath'),
      'DRAFT rules must not require Firebase Storage imageStoragePath'
    );
    assert.ok(
      draftRules.includes(
        "isBoundedString(data.imageUrl, 10, 1000) && data.imageUrl.matches('^https://.*')"
      ),
      'DRAFT rules must allow empty imageUrl or HTTPS URLs up to 1000 chars and block non-HTTPS schemes'
    );
  });

  // 2. AI Assistant conversation persistence & honest rule-pending UI
  await runScenario('2. AI Assistant conversation cloud persistence & rule-pending honesty', () => {
    const aiModuleSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/modules/AiAssistantModule.tsx'),
      'utf8'
    );
    const fbSvcSrc = fs.readFileSync(path.join(ROOT, 'src/services/firebaseService.ts'), 'utf8');

    assert.ok(
      draftRules.includes('match /assistantConversations/{conversationId}'),
      'DRAFT rules must include assistantConversations'
    );
    assert.ok(
      draftRules.includes('function isValidAssistantConversation'),
      'DRAFT rules must validate assistantConversations schema'
    );
    assert.ok(
      fbSvcSrc.includes('export function subscribeAssistantConversations'),
      'firebaseService must expose real-time cross-device conversation sync'
    );
    assert.ok(
      aiModuleSrc.includes('Local Device Only') && aiModuleSrc.includes('conversationsRulePending'),
      'AiAssistantModule must explicitly show local-only notice when rules are pending'
    );
  });

  // 3. Nutrition log persistence (fiber, serving unit/weight, provenance) & deterministic totals
  await runScenario('3. Nutrition log full metadata persistence & deterministic macro consistency', () => {
    const idliRecord = FOOD_RECORD_BY_ID['idli'] ?? Object.values(FOOD_RECORD_BY_ID)[0];
    assert.ok(idliRecord, 'Knowledge base must have verified food records');

    const resolved = buildResolvedItemFromRecord(idliRecord, 2, 'piece', 'medium', 'homemade');
    const today = getLocalDateIso();
    const logItem: FoodLogItem = {
      id: 'log_001',
      ...convertResolvedItemToFoodLog(resolved, 'Breakfast', today),
    };

    const normalized = normalizeLegacyNutritionLog(logItem);
    assert.equal(normalized.calories, logItem.calories, 'Calories must stay deterministic');
    assert.equal(normalized.proteinG, logItem.proteinG, 'Protein must stay deterministic');
    assert.equal(normalized.fiberG, logItem.fiberG, 'Fiber must persist');
    assert.ok(normalized.servingUnit, 'servingUnit must persist');
    assert.ok((normalized.servingWeightGrams ?? 0) > 0, 'servingWeightGrams must persist');
    assert.ok(normalized.sourceName, 'sourceName must persist');
    assert.ok(normalized.sourceReference, 'sourceReference must persist');
    assert.ok(normalized.dataType, 'dataType must persist');
    assert.ok(normalized.confidence, 'confidence must persist');
    assert.ok(normalized.loggedAt, 'loggedAt must persist');

    // Legacy record backward compatibility (missing fiberG / provenance)
    const legacyLog = normalizeLegacyNutritionLog({
      id: 'legacy_001',
      date: '2026-01-10',
      slot: 'Lunch',
      name: 'Grilled Chicken Bowl',
      category: 'Protein',
      servingSize: '1 bowl',
      quantity: 1,
      calories: 520,
      proteinG: 46,
      carbsG: 42,
      fatG: 14,
      time: '01:00 PM',
    });
    assert.equal(legacyLog.fiberG, 0, 'Legacy nutrition log without fiberG normalizes cleanly to 0');
    assert.equal(legacyLog.calories, 520, 'Legacy nutrition log calories preserved');

    for (const field of [
      'fiberG',
      'servingUnit',
      'servingWeightGrams',
      'sourceName',
      'sourceReference',
      'dataType',
      'confidence',
      'loggedAt',
    ]) {
      assert.ok(
        draftRules.includes(`'${field}'`),
        `DRAFT_firestore.rules nutritionLogs must validate field "${field}"`
      );
    }
  });

  // 4. Detailed workout history create/read/edit/delete & legacy compatibility
  await runScenario('4. Detailed workout history create/edit/delete & legacy summary compatibility', () => {
    const detailedWorkout: CompletedWorkoutRecord = {
      id: 'w_detailed_1',
      date: '2026-03-10',
      dayShort: 'Tue',
      title: 'Upper Body Push',
      durationMin: 52,
      totalExercises: 2,
      completedSets: 3,
      totalVolumeKg: 2100,
      calories: 320,
      muscleGroups: ['Chest', 'Shoulders'],
      personalRecords: [],
      notes: 'Clean pause reps on bench press',
      exercises: [
        {
          id: 'ex_1',
          name: 'Barbell Bench Press',
          muscleGroup: 'Chest',
          restSeconds: 120,
          notes: '',
          sets: [
            { setNumber: 1, weightKg: 80, reps: 8, completed: true },
            { setNumber: 2, weightKg: 85, reps: 6, completed: true },
            { setNumber: 3, weightKg: 85, reps: 6, completed: false },
          ],
        },
        {
          id: 'ex_2',
          name: 'Overhead Dumbbell Press',
          muscleGroup: 'Shoulders',
          restSeconds: 90,
          notes: '',
          sets: [{ setNumber: 1, weightKg: 20, reps: 10, completed: true }],
        },
      ],
    };

    // Edit set #3 to completed and bump set #2 weight -> deterministic recalculation
    const edited = recalculateWorkoutMetrics({
      ...detailedWorkout,
      exercises: detailedWorkout.exercises!.map((ex) =>
        ex.id === 'ex_1'
          ? {
              ...ex,
              sets: ex.sets.map((s) =>
                s.setNumber === 3 ? { ...s, completed: true, weightKg: 90, reps: 5 } : s
              ),
            }
          : ex
      ),
    });

    const expectedVolume = 80 * 8 + 85 * 6 + 90 * 5 + 20 * 10; // 640 + 510 + 450 + 200 = 1800
    assert.equal(edited.totalVolumeKg, expectedVolume, 'Edited workout volume must recalculate deterministically');
    assert.equal(edited.completedSets, 4, 'Edited completed sets count must update accurately');
    assert.equal(edited.totalExercises, 2, 'Total exercises must remain 2');
    assert.ok(edited.updatedAt, 'Edited workout must stamp updatedAt');

    // Legacy summary-only record compatibility
    const legacyNormalized = normalizeLegacyWorkoutRecord({
      id: 'w_legacy_1',
      date: '2026-01-04',
      dayShort: 'Sun',
      title: 'Legacy Leg Day',
      durationMin: 45,
      totalExercises: 5,
      completedSets: 16,
      totalVolumeKg: 6400,
      calories: 310,
      muscleGroups: ['Legs'],
      personalRecords: ['Squat PR'],
    });
    assert.equal(legacyNormalized.totalVolumeKg, 6400);
    assert.equal(
      (legacyNormalized.exercises ?? []).length,
      0,
      'Legacy workout must not invent fake exercises'
    );

    assert.ok(
      draftRules.includes('match /workouts/{workoutId}') &&
        draftRules.includes('allow update: if isOwnExistingDoc(userId)\n          && isValidId(workoutId)\n          && isValidWorkout(request.resource.data, userId, workoutId)'),
      'DRAFT_firestore.rules must allow owner updates on workouts'
    );
  });

  // 5. Daily health log date separation (local dates) & healthLogs/current migration
  await runScenario('5. Daily health log local-date separation & legacy current migration', () => {
    const today = getLocalDateIso();
    const yesterday = addDaysLocalIso(today, -1);
    assert.ok(isValidIsoDate(today), 'Local today ISO must be valid YYYY-MM-DD');
    assert.ok(isValidIsoDate(yesterday), 'Yesterday ISO must be valid YYYY-MM-DD');
    assert.notEqual(today, yesterday, 'Today and yesterday must differ');
    assert.equal(formatFriendlyDateLabel(today), 'Today');
    assert.equal(formatFriendlyDateLabel(yesterday), 'Yesterday');
    assert.equal(getPastLocalDateIsos(7, today).length, 7);

    // Migrate legacy single-doc healthLogs/current non-destructively
    const migratedYesterday = buildMigratedDailyHealthLogFromLegacy(
      {
        waterGoalMl: 3000,
        waterEntries: [{ id: 'w1', amountMl: 500, time: '09:00 AM' }],
        sleepGoalHours: 8,
        sleepEntries: [
          {
            id: 's1',
            date: yesterday,
            bedtime: '23:00',
            wakeTime: '07:00',
            durationHours: 8,
            quality: 'Optimal',
          },
        ],
        stepsToday: 7500,
        stepGoal: 9000,
      },
      {},
      yesterday
    );

    assert.ok(migratedYesterday, 'Legacy health log migration must produce a date-based record');
    assert.equal(migratedYesterday.date, yesterday);
    assert.equal(migratedYesterday.waterEntries.length, 1);
    assert.equal(migratedYesterday.stepsToday, 7500);

    // New day starts fresh; updating today never overwrites yesterday
    const dayMap: Record<string, DailyHealthLogRecord> = {
      [yesterday]: {
        ...migratedYesterday,
        habitCompletions: { h1: true },
        recoveryNote: 'Slept well yesterday',
      },
      [today]: {
        id: today,
        date: today,
        waterGoalMl: 3000,
        waterEntries: [{ id: 'w2', amountMl: 750, time: '10:30 AM' }],
        sleepGoalHours: 8,
        sleepEntries: [],
        stepsToday: 4200,
        stepGoal: 9000,
        habitCompletions: { h1: false, h2: true },
        recoveryNote: 'Fresh start today',
      },
    };

    assert.equal(dayMap[yesterday].stepsToday, 7500, 'Yesterday steps must remain intact');
    assert.equal(dayMap[today].stepsToday, 4200, 'Today steps must be independent');
    assert.equal(dayMap[yesterday].habitCompletions?.h1, true, 'Yesterday habit completion preserved');
    assert.equal(dayMap[today].habitCompletions?.h1, false, 'Today habit starts independent');

    const weekly = deriveWeeklyStepsFromDailyLogs(dayMap, today);
    assert.equal(weekly.length, 7, 'Weekly steps array must cover 7 local calendar days');
    const todayBar = weekly[weekly.length - 1];
    assert.equal(todayBar.day, getDayShortFromLocalIso(today));
    assert.equal(todayBar.steps, 4200);
    const yesterdayBar = weekly[weekly.length - 2];
    assert.equal(yesterdayBar.steps, 7500);
  });

  // 6. Local-only image validation & zero Firebase Storage runtime dependency
  await runScenario('6. Local image validation & zero Firebase Storage runtime dependency', () => {
    const okJpg = validateLocalImageFile({ type: 'image/jpeg', size: 1_200_000 });
    assert.equal(okJpg.valid, true, 'Valid JPEG under limit must pass');

    const okWebp = validateLocalImageFile({ type: 'image/webp', size: 400_000 });
    assert.equal(okWebp.valid, true, 'Valid WebP under limit must pass');

    const badSvg = validateLocalImageFile({ type: 'image/svg+xml', size: 12_000 });
    assert.equal(badSvg.valid, false, 'SVG must be rejected to prevent XSS');

    const badPdf = validateLocalImageFile({ type: 'application/pdf', size: 12_000 });
    assert.equal(badPdf.valid, false, 'Non-image MIME types must be rejected');

    const tooBig = validateLocalImageFile({
      type: 'image/png',
      size: MAX_RAW_IMAGE_BYTES + 1,
    });
    assert.equal(tooBig.valid, false, 'Oversized images (>10MB) must be rejected');

    // Confirm Firebase Storage is completely decoupled from runtime and config
    const firebaseTs = fs.readFileSync(path.join(ROOT, 'src/lib/firebase.ts'), 'utf8');
    assert.ok(!firebaseTs.includes('firebase/storage'), 'firebase.ts must not import firebase/storage');
    assert.ok(!firebaseTs.includes('getStorage'), 'firebase.ts must not initialize Firebase Storage');
    assert.equal(
      fs.existsSync(path.join(ROOT, 'src/services/storageService.ts')),
      false,
      'storageService.ts must be removed'
    );
    assert.equal(
      fs.existsSync(path.join(ROOT, 'storage.rules')),
      false,
      'storage.rules must be removed'
    );
    const firebaseJson = JSON.parse(firebaseJsonRaw) as Record<string, unknown>;
    assert.equal(firebaseJson.storage, undefined, 'firebase.json must not configure Storage deployment');
  });

  // 7. Cross-user access rejection, untouched deployed firestore.rules & blueprint sync
  await runScenario('7. Strict UID ownership in DRAFT rules, untouched firestore.rules & blueprint sync', () => {
    const requiredCollections = [
      'workouts/{workoutId}',
      'nutritionLogs/{logId}',
      'measurements/{measurementId}',
      'healthLogs/{logId}',
      'habits/{habitId}',
      'recipes/{recipeId}',
      'assistantConversations/{conversationId}',
    ];

    for (const coll of requiredCollections) {
      assert.ok(
        draftRules.includes(`match /${coll}`),
        `DRAFT_firestore.rules missing collection rule for ${coll}`
      );
    }

    assert.ok(
      !draftRules.includes('match /progressPhotos/{photoId}'),
      'DRAFT_firestore.rules must not expose Storage-backed progressPhotos collection'
    );

    assert.ok(
      draftRules.includes('match /{document=**} {\n      allow read, write: if false;'),
      'DRAFT_firestore.rules must deny all unmatched paths by default'
    );

    // Ensure deployed /firestore.rules was NEVER overwritten or modified
    assert.ok(
      !deployedRules.includes('match /recipes/{recipeId}'),
      'Deployed firestore.rules must remain untouched'
    );

    const blueprint = JSON.parse(blueprintRaw) as {
      entities: Record<string, unknown>;
      firestore: Record<string, unknown>;
    };
    assert.equal(blueprint.entities.ProgressPhoto, undefined, 'Blueprint must not define ProgressPhoto');
    assert.ok(blueprint.entities.Recipe, 'Blueprint must define Recipe entity');
    assert.ok(
      blueprint.entities.AssistantConversation,
      'Blueprint must define AssistantConversation entity'
    );
    assert.equal(
      blueprint.firestore['/users/{userId}/progressPhotos/{photoId}'],
      undefined,
      'Blueprint must not define progressPhotos collection'
    );
  });

  // 8. Local-only progress photo normalization (no Firebase Storage dependency)
  await runScenario('8. Local-only progress photo normalization (no cloud Storage dependency)', () => {
    const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    const normalized: ProgressPhoto | null = normalizeLegacyLocalProgressPhoto({
      id: 'photo_local_1',
      date: '2026-03-01',
      label: 'Week 1 Front',
      weightKg: 76,
      dataUrl: tinyPng,
    });
    assert.ok(normalized, 'Valid local photo must normalize cleanly');
    assert.equal(normalized.dataUrl, tinyPng);
    assert.equal(normalized.label, 'Week 1 Front');
    assert.equal(normalizeLegacyLocalProgressPhoto({ id: '', dataUrl: '' }), null);
  });

  // 9. Idempotent merge & reload/login persistence round-trip
  await runScenario('9. Cross-device idempotent merge & reload round-trip integrity', () => {
    const cloudList = [
      { id: 'c1', updatedAt: '2026-03-11T10:00:00.000Z', title: 'Cloud Newer' },
      { id: 'c2', updatedAt: '2026-03-10T08:00:00.000Z', title: 'Cloud Only' },
    ];
    const localList = [
      { id: 'c1', updatedAt: '2026-03-11T09:00:00.000Z', title: 'Local Older' },
      { id: 'c3', updatedAt: '2026-03-11T11:00:00.000Z', title: 'Local Unsynced' },
    ];

    const mergedOnce = mergeRecordsByIdIdempotent(cloudList, localList);
    const mergedTwice = mergeRecordsByIdIdempotent(mergedOnce, localList);

    assert.equal(mergedOnce.length, 3, 'Merged set must contain all 3 unique IDs with 0 duplicates');
    assert.equal(mergedTwice.length, 3, 'Re-merging must remain strictly idempotent');
    assert.equal(
      mergedOnce.find((r) => r.id === 'c1')?.title,
      'Cloud Newer',
      'Newer updatedAt timestamp must win conflict resolution'
    );
  });

  // 10. Local recipe thumbnail handling & server RAG Phase P2 context
  await runScenario('10. Local recipe thumbnail safety & server RAG Phase P2 context', () => {
    const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    const localImgRecipe = buildUserRecipeObject({
      id: 'rec_local_thumb',
      userId: 'uid_tester',
      draft: {
        recipeName: 'Local Thumbnail Recipe',
        description: 'Keeps thumbnail local-only while macros sync to Firestore',
        foodCategory: 'Indian Meals',
        servingCount: 1,
        preparationMethod: 'Boil 10 min',
        imageUrl: tinyPng,
        isFavorite: false,
        ingredients: [resolveRecipeIngredient({ query: 'egg', quantity: 2, servingUnit: 'piece' }).ingredient],
      },
    });
    assert.equal(localImgRecipe.imageUrl, tinyPng, 'Client recipe object retains local data URL preview');

    // Verify server RAG context reads Phase P2 fields
    const ragCtxSrc = fs.readFileSync(
      path.join(ROOT, 'server/rag/userFirestoreContext.ts'),
      'utf8'
    );
    assert.ok(ragCtxSrc.includes('fiberG'), 'Server RAG context must read persisted nutrition fiberG');
    assert.ok(ragCtxSrc.includes('exercises'), 'Server RAG context must read detailed workout exercises');
    assert.ok(
      ragCtxSrc.includes('recoveryScore') && ragCtxSrc.includes('recoveryNote') && ragCtxSrc.includes('targetDate'),
      'Server RAG context must read date-based daily healthLogs fields'
    );
  });

  // Summary
  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\n=== Phase P2 Persistence Results: ${passedCount}/${results.length} passed ===\n`);

  if (passedCount !== results.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
