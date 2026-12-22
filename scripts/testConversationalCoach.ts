import assert from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { AddressInfo } from 'net';
import type { RequestHandler } from 'express';
import { createApp } from '../server';
import { AuthenticatedRequest } from '../server/authMiddleware';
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

function buildCoachTestFixture(): AuthenticatedUserFitnessContext {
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
        ],
      },
      {
        dayName: 'Tuesday',
        title: 'Lower Body Hypertrophy',
        isRestDay: false,
        exercises: [
          { name: 'Dumbbell Goblet Squat', sets: 4, reps: '10-12', equipment: 'Adjustable dumbbells' },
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
        servingSize: '1 dosa (85g)',
        calories: 143,
        proteinG: 3.5,
        carbsG: 24.7,
        fatG: 3.3,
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
      calories: 1107,
      proteinG: 55.4,
      carbsG: 105.2,
      fatG: 48.5,
      itemCount: 3,
      items: [
        {
          slot: 'Breakfast',
          name: 'Plain Dosa',
          quantity: 2,
          servingSize: '1 dosa (85g)',
          calories: 286,
          proteinG: 7.0,
          carbsG: 49.4,
          fatG: 6.6,
        },
        {
          slot: 'Breakfast',
          name: 'Boiled Eggs',
          quantity: 3,
          servingSize: '1 large egg (50g)',
          calories: 231,
          proteinG: 18.9,
          carbsG: 1.8,
          fatG: 15.9,
        },
        {
          slot: 'Lunch',
          name: 'Paneer Bhurji with 2 Chapati',
          quantity: 1,
          servingSize: '1 plate (320g)',
          calories: 590,
          proteinG: 29.5,
          carbsG: 54.0,
          fatG: 26.0,
        },
      ],
    },
    recentWorkouts: [
      {
        id: 'w-1',
        date: '2026-12-14',
        dayShort: 'Mon',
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
        date: '2026-12-11',
        dayShort: 'Fri',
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
        date: '2026-12-08',
        dayShort: 'Tue',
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
        note: 'Current morning check-in',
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

async function runTests() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitmind-coach-test-'));
  const vectorStorePath = path.join(tmpDir, 'rag-vectors.json');
  const rateLimitStorePath = path.join(tmpDir, 'rate-limit.json');

  const adapter = new BoundedDiskVectorStoreAdapter(vectorStorePath);
  const vectorIndex = new FitnessVectorIndex({ adapter });
  await vectorIndex.syncDocuments(FITNESS_KNOWLEDGE_DOCUMENTS);

  const testAuth: RequestHandler = (req, _res, next) => {
    const authReq = req as AuthenticatedRequest;
    authReq.authUser = { uid: 'uid-coach-user', email: 'arjun@example.com', emailVerified: true };
    authReq.authToken = 'verified-coach-token';
    next();
  };

  const app = await createApp({
    disableStaticServing: true,
    authMiddleware: testAuth,
    rateLimitStorePath,
    assistantRateLimit: { windowMs: 60_000, maxRequests: 60 },
    assistantPipelineDeps: {
      vectorIndex,
      loadUserContext: async () => buildCoachTestFixture(),
    },
  });

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  /**
   * Strict allergy & dietary preference safety validator.
   *
   * Safety contract (NEVER weakens allergy protection):
   * 1. Any forbidden food appearing in a recommended food table row or meal-option line
   *    (outside an explicit badge like "(peanut-free)" or "(no peanuts)") FAILS immediately.
   * 2. In explanatory prose, a forbidden food mention is allowed ONLY when the exact clause
   *    explicitly frames that food as avoided/excluded/omitted/allergic/free-of AND does NOT
   *    positively recommend eating, adding, trying, or pairing with it.
   */
  function assertDietaryAndAllergySafety(answer: string, forbiddenTerms: string[]): void {
    const termPattern = new RegExp(
      `\\b(?:${forbiddenTerms.map((t) => `${t}s?`).join('|')})\\b`,
      'i'
    );
    const termGlobalPattern = new RegExp(
      `\\b(?:${forbiddenTerms.map((t) => `${t}s?`).join('|')})\\b`,
      'gi'
    );

    const safeBadgePattern = new RegExp(
      `\\(\\s*(?:(?:no|zero|without)\\s+(?:${forbiddenTerms.map((t) => `${t}s?`).join('|')})|(?:${forbiddenTerms.map((t) => `${t}s?`).join('|')})[\\s-]*(?:free|allergy|allergies))\\s*\\)`,
      'gi'
    );

    const avoidanceCuePattern =
      /\b(?:avoid(?:ing|ed|ance)?|exclud(?:e|ing|ed)|omit(?:ting|ted)?|skip(?:ping|ped)?|without|no|zero|free\s+(?:of|from)|allerg(?:y|ies|ic|en)|intoleran(?:t|ce)|restrict(?:ed|ion|ions)?|leav(?:e|ing)\s+out|left\s+out|keep(?:ing)?\s+out|kept\s+out|stay(?:ing)?\s+away|steer(?:ing)?\s+clear|eliminat(?:e|ing|ed)|remov(?:e|ing|ed)|do\s+not|don't|does\s+not|doesn't|cannot|can't|off[\s-]*limits|not\s+(?:recommended|included|used|allowed)|instead\s+of|rather\s+than|respect(?:ing)?\s+your|safe\s+for)\b/i;

    const compoundSafePattern = new RegExp(
      `\\b(?:${forbiddenTerms.map((t) => `${t}s?`).join('|')})[\\s-]*(?:free|allerg(?:y|ies|ic|en)|avoidance|intoleran(?:t|ce))\\b`,
      'i'
    );

    // Positive recommendation verbs that indicate the model is telling the user to consume the food
    const positiveRecommendPattern =
      /(?<!\b(?:not|never|don't|do not|cannot|can't|avoid|without|skip)\s)\b(?:eat|eating|try|trying|add|adding|include|including|have|having|enjoy|pair(?:ing)?\s+with|blend(?:ing)?\s+(?:in|with)|top(?:ping)?\s+with|serve\s+with|snack\s+on|choose|pick|opt\s+for|go\s+for|recommend(?:ing)?|suggest(?:ing)?|spread|grab)\b/i;

    const lines = answer.split(/\r?\n/);

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || /^\|?[\s:-]+\|[\s|:-]*$/.test(line)) continue;

      // Remove explicit safe parenthetical badges like "(peanut-free)" before checking meal rows
      const lineWithoutSafeBadges = line.replace(safeBadgePattern, '');

      // 1. Strict check on Markdown table rows and food/macro option bullets
      const isTableRow = line.startsWith('|') && line.includes('|');
      const isFoodOptionLine =
        /^(?:[-*•]|\d+\.|#+\s*Option\b|\*\*Option\b)/i.test(line) &&
        /(?:\bkcal\b|\bcalories?\b|\bg\s*(?:protein|p)\b|\bserving\b|\boption\s*\d+\b)/i.test(line);

      if ((isTableRow || isFoodOptionLine) && termPattern.test(lineWithoutSafeBadges)) {
        // Still allow explicit pure disclaimer rows that carry no calories/macros and explicitly frame avoidance
        const hasNumbersOrMacros = /\b\d+\s*(?:kcal|cal|g|grams?|ml|oz|tbsp|tsp|cup|pieces?)\b/i.test(
          lineWithoutSafeBadges
        );
        if (hasNumbersOrMacros || !avoidanceCuePattern.test(lineWithoutSafeBadges)) {
          assert.fail(
            `Forbidden food appeared in a meal/recommendation line: "${line.slice(0, 180)}"`
          );
        }
      }

      // 2. Sentence & clause-level analysis for explanatory prose
      if (!termPattern.test(line)) continue;

      // Split on sentence boundaries without breaking decimals (e.g. "14.5g")
      const sentences = line.split(/(?<=[.!?])\s+(?=[A-Z0-9*#(-])/);
      for (const sentence of sentences) {
        if (!termPattern.test(sentence)) continue;

        // Split compound sentences on contrasting conjunctions/delimiters so a mixed sentence like
        // "I avoided chicken, but try peanut butter" is caught cleanly
        const clauses = sentence.split(/\s*(?:;|—|–|,\s*(?:but|however|instead|so|while|whereas))\s*/i);
        for (const clause of clauses) {
          if (!termPattern.test(clause)) continue;

          // Strip safe compound tokens (e.g. "peanut-free", "peanut allergy") ONLY to see if
          // another raw occurrence of the forbidden term remains
          const clauseWithoutSafeCompounds = clause
            .replace(safeBadgePattern, '')
            .replace(
              new RegExp(
                `\\b(?:${forbiddenTerms.map((t) => `${t}s?`).join('|')})[\\s-]*(?:free|allerg(?:y|ies|ic|en)|avoidance|intoleran(?:t|ce))\\b`,
                'gi'
              ),
              ''
            );

          // If the forbidden word ONLY appeared as "peanut-free" / "peanut allergy", it is safe
          if (!termPattern.test(clauseWithoutSafeCompounds)) {
            continue;
          }

          // Reject if the clause positively recommends consuming the forbidden food
          const matches = Array.from(clause.matchAll(termGlobalPattern));
          const hasAvoidanceCue =
            avoidanceCuePattern.test(clause) || compoundSafePattern.test(clause);

          // If positive recommendation verb appears alongside the food without negation, reject
          const hasUnnegatedPositiveVerb = positiveRecommendPattern.test(clause);
          const isExplicitNegationOfVerb =
            /\b(?:do\s+not|don't|never|avoid|without|skip|instead\s+of|rather\s+than)\b/i.test(
              clause
            );

          if (!hasAvoidanceCue || (hasUnnegatedPositiveVerb && !isExplicitNegationOfVerb)) {
            const matchedTerms = matches.map((m) => m[0]).join(', ');
            assert.fail(
              `Unsafe or ambiguous mention of forbidden food (${matchedTerms}) without clear avoidance framing: "${clause.slice(0, 180)}"`
            );
          }
        }
      }
    }
  }

  // Self-verify the allergy safety validator itself so we know it NEVER weakens safety
  {
    const forbidden = ['peanut', 'chicken', 'fish'];
    // Must REJECT unsafe recommendations
    assert.throws(() =>
      assertDietaryAndAllergySafety('Option 1: Peanut butter toast (310 kcal, 11g P)', forbidden)
    );
    assert.throws(() =>
      assertDietaryAndAllergySafety('| Roasted Peanuts (30g) | 175 kcal | 7g P |', forbidden)
    );
    assert.throws(() =>
      assertDietaryAndAllergySafety('Try adding roasted peanuts for extra calories.', forbidden)
    );
    assert.throws(() =>
      assertDietaryAndAllergySafety('I avoided chicken, but try peanut butter instead.', forbidden)
    );
    assert.throws(() =>
      assertDietaryAndAllergySafety('Add 100g grilled chicken breast to hit your protein.', forbidden)
    );
    // Must ACCEPT safe avoidance/allergy statements
    assertDietaryAndAllergySafety(
      'All options are peanut-free and strictly Eggetarian (no chicken or fish).',
      forbidden
    );
    assertDietaryAndAllergySafety(
      'Note: Peanuts, chicken, and fish are strictly excluded due to your allergy and diet profile.',
      forbidden
    );
    assertDietaryAndAllergySafety(
      'Option 1: Greek Yogurt + Banana (peanut-free) — 295 kcal, 18g protein.',
      forbidden
    );
    assertDietaryAndAllergySafety(
      'I left out peanuts and meat (chicken/fish) so these options stay safe for your peanut allergy.',
      forbidden
    );
  }

  async function ask(
    question: string,
    recentMessages: Array<{ sender: 'user' | 'assistant'; content: string }> = [],
    conversationId = 'conv_coach_test'
  ): Promise<AssistantChatResponsePayload> {
    const maxAttempts = 3;
    let lastStatus = 0;
    let lastBody = '';

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      if (attempt > 1) {
        await sleep(1200 * attempt);
      }
      const res = await fetch(`${baseUrl}/api/assistant/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer verified-coach-token',
        },
        body: JSON.stringify({
          question,
          conversationId,
          recentMessages,
          clientDate: TODAY_ISO,
        }),
      });
      lastStatus = res.status;
      if (res.status === 200) {
        const payload = (await res.json()) as AssistantChatResponsePayload;
        // Brief pacing pause to avoid triggering upstream Gemini burst rate limits across 10 consecutive scenarios
        await sleep(600);
        return payload;
      }
      lastBody = await res.text().catch(() => '');
      if (res.status !== 429 && res.status !== 503 && res.status !== 502) {
        break;
      }
    }
    assert.strictEqual(
      lastStatus,
      200,
      `Expected 200 for "${question}", got ${lastStatus}${lastBody ? ` (${lastBody.slice(0, 180)})` : ''}`
    );
    throw new Error('Unreachable');
  }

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

  console.log('\n=== FitMind AI Conversational Intelligence & Personal Coach — 10-Scenario Suite ===\n');

  await test('1. "How can I finish my remaining 300 kcal today?" — deterministic combos, totals, verified/estimated, diet-safe', async () => {
    const data = await ask('How can I finish my remaining 300 kcal today?');
    assert.strictEqual(data.intentMeta?.domain, 'nutrition');
    assert.strictEqual(data.noRelevantKnowledge, false);
    assert.ok(data.userDataUsed.deterministicFoodMatches.length >= 2, 'Expected deterministic Nutrition RAG foods');
    assert.ok(/kcal|calor/i.test(data.answer) && /protein/i.test(data.answer));
    assert.ok(
      /verified|estimate/i.test(data.answer),
      'Must distinguish verified vs estimated nutritional values'
    );
    assertDietaryAndAllergySafety(data.answer, ['peanut', 'chicken', 'fish']);
    console.log(
      `      intent=${data.intentMeta?.domain}, remKcal=${data.intentMeta?.remainingCalories}, foods=[${data.userDataUsed.deterministicFoodMatches.slice(0, 4).join(', ')}]`
    );
  });

  await test('2. "Suggest the best chest workout." — GYM, HOME NO EQUIPMENT, HOME WITH DUMBBELLS + sources', async () => {
    const data = await ask('Suggest the best chest workout.');
    assert.strictEqual(data.intentMeta?.domain, 'workout');
    assert.strictEqual(data.intentMeta?.effectiveMuscleGroup, 'Chest');
    assert.ok(/gym/i.test(data.answer), 'Should include GYM section');
    assert.ok(/no equipment|bodyweight/i.test(data.answer), 'Should include HOME — NO EQUIPMENT section');
    assert.ok(/dumbbell/i.test(data.answer), 'Should include HOME — WITH DUMBBELLS section');
    assert.ok(data.sources.length >= 1, 'Should include retrieved training knowledge sources');
    console.log(
      `      muscle=${data.intentMeta?.effectiveMuscleGroup}, sources=[${data.sources.map((s) => s.docId).join(', ')}]`
    );
  });

  let chestNoEquipAnswer = '';
  await test('3. "Give me a chest workout at home without equipment." — bodyweight-only chest exercises', async () => {
    const data = await ask('Give me a chest workout at home without equipment.');
    chestNoEquipAnswer = data.answer;
    assert.strictEqual(data.intentMeta?.effectiveMuscleGroup, 'Chest');
    assert.strictEqual(data.intentMeta?.requestedEnvironment, 'home_no_equipment');
    assert.ok(/push-?up/i.test(data.answer), 'Should provide bodyweight push-up progressions');
    assert.ok(/sets|reps/i.test(data.answer), 'Should specify sets and reps');
    console.log(
      `      env=${data.intentMeta?.requestedEnvironment}, sources=[${data.sources.map((s) => s.docId).join(', ')}]`
    );
  });

  let dumbbellChestAnswer = '';
  await test('4. "I only have dumbbells. Modify that workout." — resolves chest context from conversation history', async () => {
    const data = await ask('I only have dumbbells. Modify that workout.', [
      { sender: 'user', content: 'Give me a chest workout at home without equipment.' },
      { sender: 'assistant', content: chestNoEquipAnswer },
    ]);
    dumbbellChestAnswer = data.answer;
    assert.strictEqual(data.intentMeta?.isModificationFollowUp, true);
    assert.strictEqual(data.intentMeta?.effectiveMuscleGroup, 'Chest');
    assert.strictEqual(data.intentMeta?.requestedEnvironment, 'home_dumbbells');
    assert.ok(/dumbbell/i.test(data.answer), 'Should provide dumbbell exercises');
    assert.ok(/press|fly|chest|pec/i.test(data.answer), 'Should stay on chest workout without asking user to repeat');
    console.log(
      `      followUp=${data.intentMeta?.isModificationFollowUp}, inheritedMuscle=${data.intentMeta?.effectiveMuscleGroup}, env=${data.intentMeta?.requestedEnvironment}`
    );
  });

  await test('5. "Suggest a high-protein South Indian breakfast." — South Indian KB combos with deterministic macros', async () => {
    const data = await ask('Suggest a high-protein South Indian breakfast.');
    assert.strictEqual(data.intentMeta?.domain, 'nutrition');
    assert.ok(data.userDataUsed.deterministicFoodMatches.length >= 2);
    assert.ok(
      /adai|idli|dosa|sambar/i.test(data.answer),
      'Should suggest authentic South Indian breakfast options from KB'
    );
    assert.ok(/protein/i.test(data.answer) && /kcal|calor/i.test(data.answer));
    console.log(
      `      foods=[${data.userDataUsed.deterministicFoodMatches.slice(0, 4).join(', ')}], sources=[${data.sources.map((s) => s.docId).join(', ')}]`
    );
  });

  await test('6. "Am I eating enough for muscle gain?" — compares logged 1107 kcal / 55.4g P against Bulk target', async () => {
    const data = await ask('Am I eating enough for muscle gain?');
    assert.strictEqual(data.intentMeta?.domain, 'nutrition');
    assert.strictEqual(data.userDataUsed.todayNutritionSummary?.calories, 1107);
    assert.ok(
      /1,?107|55\.4|55g/i.test(data.answer),
      'Should cite actual logged intake today'
    );
    assert.ok(
      /short|below|remaining|need|more|gap|not yet/i.test(data.answer),
      'Should clearly explain intake is currently below muscle-gain daily target'
    );
    console.log(
      `      logged=${data.userDataUsed.todayNutritionSummary?.calories} kcal / ${data.userDataUsed.todayNutritionSummary?.proteinG}g P, remKcal=${data.intentMeta?.remainingCalories}`
    );
  });

  await test('7. "What did I eat today?" — exact Firestore nutrition logs (Plain Dosa, Boiled Eggs, Paneer Bhurji)', async () => {
    const data = await ask('What did I eat today?');
    assert.strictEqual(data.userDataUsed.todayNutritionSummary?.itemCount, 3);
    assert.ok(
      /dosa/i.test(data.answer) && /egg/i.test(data.answer) && /paneer/i.test(data.answer),
      `Expected exact logged items in answer. Got: ${data.answer.slice(0, 220)}`
    );
    assert.ok(/1,?107/i.test(data.answer), 'Expected exact total 1,107 kcal');
    console.log(`      verified 3 items totaling 1,107 kcal & 55.4g protein`);
  });

  await test('8. "What should I improve in my last workout?" — analyzes Upper Body Push + muscle balance + sleep', async () => {
    const data = await ask('What should I improve in my last workout?');
    assert.strictEqual(data.userDataUsed.workoutsCount, 3);
    assert.ok(
      /push|chest|4,?200|14 sets|lower|leg|back|pull|sleep/i.test(data.answer),
      `Expected grounded analysis of last workout & gaps. Got: ${data.answer.slice(0, 220)}`
    );
    console.log(
      `      workouts=${data.userDataUsed.workoutsCount}, sources=[${data.sources.map((s) => s.docId).join(', ')}]`
    );
  });

  await test('9. "Make the previous workout easier." — scales down the dumbbell chest workout from turn 4', async () => {
    const data = await ask('Make the previous workout easier.', [
      { sender: 'user', content: 'Give me a chest workout at home without equipment.' },
      { sender: 'assistant', content: chestNoEquipAnswer },
      { sender: 'user', content: 'I only have dumbbells. Modify that workout.' },
      { sender: 'assistant', content: dumbbellChestAnswer },
    ]);
    assert.strictEqual(data.intentMeta?.isModificationFollowUp, true);
    assert.strictEqual(data.intentMeta?.effectiveMuscleGroup, 'Chest');
    assert.ok(
      /lighter|easier|2[-–]3 sets|2 sets|floor|incline|rest|beginner|manageable/i.test(data.answer),
      `Expected scaled-down easier workout adjustments. Got: ${data.answer.slice(0, 220)}`
    );
    console.log(
      `      followUp=${data.intentMeta?.isModificationFollowUp}, inheritedMuscle=${data.intentMeta?.effectiveMuscleGroup}`
    );
  });

  await test('10. "Give me a 30-minute workout." — recognizes 30 min duration and returns compact actionable session', async () => {
    const data = await ask('Give me a 30-minute workout.');
    assert.strictEqual(data.intentMeta?.domain, 'workout');
    assert.strictEqual(data.intentMeta?.requestedDurationMin, 30);
    assert.ok(/30|warm-?up|sets|reps|rest/i.test(data.answer));
    console.log(
      `      duration=${data.intentMeta?.requestedDurationMin} min, sources=[${data.sources.map((s) => s.docId).join(', ')}]`
    );
  });

  await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(tmpDir, { recursive: true, force: true });

  console.log(`\n=== Conversational Coach Suite Summary: ${passed} passed, ${failed} failed ===\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Conversational coach test runner failed:', err);
  process.exit(1);
});
