import crypto from 'crypto';
import {
  buildResolvedItemFromRecord,
  searchFoodKnowledgeBase,
} from '../../src/lib/nutritionRagEngine';
import {
  AssistantConversationTurn,
  GEMINI_ASSISTANT_MODEL,
  GEMINI_EMBEDDING_MODEL,
  generateAssistantRagResponseWithGemini,
} from '../geminiClient';
import {
  analyzeCoachingQuery,
  buildDeterministicNutritionPlan,
  buildDeterministicProgressComparison,
  buildDeterministicWorkoutBlueprint,
  CoachingDomain,
  TargetMuscleFocus,
  WorkoutEnvironmentPreference,
} from './coachingTools';
import {
  AuthenticatedUserFitnessContext,
  loadAuthenticatedUserFitnessContext,
  LoadUserContextOptions,
} from './userFirestoreContext';
import {
  FitnessVectorIndex,
  getSharedFitnessVectorIndex,
  RetrievedChunkResult,
} from './vectorStore';

export interface AssistantChatRecentMessage {
  sender: 'user' | 'assistant';
  content: string;
}

export interface AssistantSourceReference {
  id: string;
  docId: string;
  title: string;
  section: string;
  category: string;
  organization: string;
  reference: string;
  referenceUrl: string;
  publicationYear: string;
  contentType: string;
  excerpt: string;
  relevanceScore: number;
}

export interface AssistantUserDataUsedSummary {
  profileUsed: boolean;
  onboardingCompleted: boolean;
  nutritionLogsCount: number;
  todayNutritionSummary: {
    date: string;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    itemCount: number;
  } | null;
  workoutsCount: number;
  measurementsCount: number;
  healthLogIncluded: boolean;
  deterministicFoodMatches: string[];
  personalDataSource: 'firestore-admin' | 'firestore-rest' | 'unavailable';
  personalDataNotice?: string;
}

export interface AssistantIntentMeta {
  domain: CoachingDomain;
  effectiveMuscleGroup: TargetMuscleFocus;
  requestedEnvironment: WorkoutEnvironmentPreference;
  requestedDurationMin: number | null;
  isModificationFollowUp: boolean;
  remainingCalories: number | null;
  remainingProteinG: number | null;
}

export interface AssistantChatResponsePayload {
  answer: string;
  highlights: string[];
  sources: AssistantSourceReference[];
  userDataUsed: AssistantUserDataUsedSummary;
  noRelevantKnowledge: boolean;
  conversationId: string;
  intentMeta?: AssistantIntentMeta;
  retrievalMeta: {
    embeddingModel: string;
    generationModel: string;
    vectorStoreBackend: string;
    retrievedChunkCount: number;
    hybridSearchUsed: boolean;
  };
}

export interface AssistantRagPipelineInput {
  verifiedUid: string;
  verifiedIdToken?: string;
  question: string;
  conversationId?: string;
  recentMessages?: AssistantChatRecentMessage[];
  clientDate?: string;
}

export interface AssistantRagPipelineDependencies {
  vectorIndex?: FitnessVectorIndex;
  loadUserContext?: (
    verifiedUid: string,
    verifiedIdToken: string | undefined,
    options: LoadUserContextOptions
  ) => Promise<AuthenticatedUserFitnessContext>;
  generateResponse?: typeof generateAssistantRagResponseWithGemini;
}

/**
 * Queries the existing deterministic FitMind Nutrition RAG Knowledge Base when the user
 * mentions foods or asks food macro questions so Gemini NEVER invents calorie/macro values.
 */
function lookupDeterministicFoodsForQuestion(question: string): Array<{
  foodId: string;
  foodName: string;
  servingLabel: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sourceName: string;
  dataType: string;
}> {
  const candidates = searchFoodKnowledgeBase(question, undefined, 5).filter((c) => c.score >= 0.54);
  return candidates.map((c) => {
    const rec = c.record;
    const qty = rec.defaultUnit === 'g' || rec.defaultUnit === 'ml' ? rec.servingWeightGrams : 1;
    const resolved = buildResolvedItemFromRecord(rec, qty, rec.defaultUnit, 'medium', 'standard');
    return {
      foodId: rec.foodId,
      foodName: rec.foodName,
      servingLabel: `${qty} ${rec.defaultUnit} (${resolved.consumedWeightGrams}g)`,
      calories: resolved.macros.calories,
      proteinG: resolved.macros.proteinG,
      carbsG: resolved.macros.carbsG,
      fatG: resolved.macros.fatG,
      fiberG: resolved.macros.fiberG,
      sourceName: rec.sourceName,
      dataType: rec.dataType,
    };
  });
}

function buildExcerpt(text: string): string {
  const cleaned = text
    .replace(/^Document:.*\n/i, '')
    .replace(/^Category:.*\n/i, '')
    .replace(/\[Sourced Guideline\]:\s*/i, '')
    .replace(/\[General Explanation\]:\s*/i, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= 210) return cleaned;
  return `${cleaned.slice(0, 207).trim()}...`;
}

function toSourceReference(result: RetrievedChunkResult): AssistantSourceReference {
  const c = result.chunk;
  return {
    id: c.chunkId,
    docId: c.docId,
    title: c.title,
    section: c.section,
    category: c.category,
    organization: c.organization,
    reference: c.reference,
    referenceUrl: c.referenceUrl,
    publicationYear: c.publicationYear,
    contentType: c.contentType,
    excerpt: buildExcerpt(c.text),
    relevanceScore: result.hybridScore,
  };
}

function formatUserContextForPrompt(ctx: AuthenticatedUserFitnessContext): string {
  if (ctx.status === 'unavailable') {
    return `USER_FIRESTORE_DATA_STATUS: UNAVAILABLE\nNotice: ${ctx.notice || 'User Firestore data could not be loaded.'}\nCRITICAL: Do NOT invent or guess any personal meals, workouts, weight, or profile details.`;
  }

  if (ctx.status === 'empty' || !ctx.profile) {
    return 'USER_FIRESTORE_DATA_STATUS: EMPTY (No user fitness profile, nutrition logs, or workout records exist yet in Firestore.)\nCRITICAL: Explicitly state that no personal profile or logged data is available yet when asked about personal stats, meals, or workouts, and ask one clear clarifying question if helpful.';
  }

  const p = ctx.profile;
  const t = ctx.targets;
  const lines: string[] = [
    `USER_FIRESTORE_DATA_STATUS: VERIFIED_REAL_DATA (source=${ctx.source})`,
    `Onboarding Completed: ${ctx.onboardingCompleted ? 'Yes' : 'No'}`,
    `Profile: firstName=${p.firstName}, age=${p.age || 'not set'}, gender=${p.gender || 'not specified'}, heightCm=${p.heightCm || 'not set'}, currentWeightKg=${p.currentWeightKg || 'not set'}, targetWeightKg=${p.targetWeightKg || 'not set'}, units=${p.units}`,
    `Training Setup: goal=${p.primaryGoal || 'Not selected'}, experience=${p.experienceLevel}, activity=${p.activityLevel}, gymAccess=${p.gymAccess}, equipment=[${p.availableEquipment.join(', ') || 'None specified'}], weeklySessionTarget=${p.weeklySessionTarget} days/week, sessionDurationMin=${p.sessionDurationMin} min`,
    `Dietary Setup: preference=${p.dietaryPreference}, mealsPerDay=${p.mealsPerDay}, allergies=[${p.allergies.join(', ') || 'None'}], restrictions=[${p.foodRestrictions.join(', ') || 'None'}], foodsToAvoid=[${p.foodsToAvoid.join(', ') || 'None'}]`,
  ];

  if (t) {
    if (t.isUnder18) {
      lines.push(
        `YOUTH_SAFETY_MODE: ACTIVE (age=${p.age} < 18). STRICT RULE: Do NOT prescribe calorie deficits, restrictive dieting, or aggressive weight-loss targets. Focus only on balanced whole-food meals, hydration (${t.recommendedWaterMl} ml), sleep (${t.recommendedSleepHours}h), safe movement, and recommend pediatrician/dietitian guidance.`
      );
    } else if (t.dailyCalorieTarget && t.dailyProteinTargetG) {
      lines.push(
        `Deterministic Calculated Targets (Mifflin-St Jeor + Goal Model): TDEE~${t.tdeeEstimate} kcal, targetCalories~${t.dailyCalorieTarget} kcal (range ${t.calorieRangeMin}–${t.calorieRangeMax} kcal), protein~${t.dailyProteinTargetG}g, carbs~${t.dailyCarbTargetG}g, fat~${t.dailyFatTargetG}g, recommendedSplit=${t.recommendedSplit}, waterGoal=${t.recommendedWaterMl}ml, sleepGoal=${t.recommendedSleepHours}h`
      );
    }
  }

  if (ctx.weekPlanSummary.length > 0) {
    const activeDays = ctx.weekPlanSummary
      .filter((d) => !d.isRestDay)
      .slice(0, 5)
      .map(
        (d) =>
          `${d.dayName} (${d.title}): ${d.exercises
            .slice(0, 4)
            .map((e) => `${e.name} ${e.sets}x${e.reps}`)
            .join(', ')}`
      );
    lines.push(`Active Weekly Workout Plan:\n- ${activeDays.join('\n- ')}`);
  }

  if (ctx.todayNutrition) {
    const tn = ctx.todayNutrition;
    lines.push(
      `Today's Logged Nutrition (${tn.date}): ${tn.itemCount} items totaling ${tn.calories} kcal, ${tn.proteinG}g protein, ${tn.carbsG}g carbs, ${tn.fatG}g fat.`
    );
    lines.push(
      `Today's Food Items:\n${tn.items
        .map(
          (i) =>
            `- [${i.slot}] ${i.name} (${i.quantity} x ${i.servingSize}): ${i.calories} kcal, ${i.proteinG}g P, ${i.carbsG}g C, ${i.fatG}g F`
        )
        .join('\n')}`
    );
  } else {
    lines.push(
      `Today's Logged Nutrition: NONE LOGGED TODAY (0 items logged for today's date; total historical logs fetched=${ctx.nutritionLogs.length}).`
    );
  }

  if (ctx.recentWorkouts.length > 0) {
    const totalVol = ctx.recentWorkouts.reduce((s, w) => s + w.totalVolumeKg, 0);
    const avgDur = Math.round(
      ctx.recentWorkouts.reduce((s, w) => s + w.durationMin, 0) / ctx.recentWorkouts.length
    );
    lines.push(
      `Recent Completed Workouts (${ctx.recentWorkouts.length} sessions, cumulative volume=${Math.round(
        totalVol
      )} kg, avg duration=${avgDur} min):`
    );
    for (const w of ctx.recentWorkouts.slice(0, 8)) {
      lines.push(
        `- ${w.date}: ${w.title} | muscles=[${w.muscleGroups.join(', ')}] | ${w.durationMin} min | ${w.completedSets} sets | ${Math.round(w.totalVolumeKg)} kg volume${
          w.personalRecords.length ? ` | PRs: ${w.personalRecords.join(', ')}` : ''
        }`
      );
    }
  } else {
    lines.push('Recent Completed Workouts: NONE LOGGED YET (0 workouts in Firestore).');
  }

  if (ctx.recentMeasurements.length > 0) {
    const latest = ctx.recentMeasurements[0];
    lines.push(
      `Latest Body Measurement (${latest.date}): weight=${latest.weightKg}kg, bodyFat=${latest.bodyFatPct}%, waist=${latest.waistCm}cm, chest=${latest.chestCm}cm, arms=${latest.armsCm}cm`
    );
  }

  if (ctx.healthSummary) {
    const h = ctx.healthSummary;
    lines.push(
      `Latest Health Log (${h.date}): water=${h.waterLoggedMl}/${h.waterGoalMl} ml, steps=${h.stepsToday}/${h.stepGoal}, latestSleep=${
        h.latestSleepHours !== null ? `${h.latestSleepHours}h` : 'not logged'
      } (goal ${h.sleepGoalHours}h)`
    );
  }

  return lines.join('\n');
}

const GROUNDED_ASSISTANT_SYSTEM_INSTRUCTION = [
  'You are FitMind AI — an intelligent, conversational, evidence-based personal fitness, workout, and nutrition coach.',
  'Think and respond like a world-class personal coach powered by RAG, deterministic calculations, and the user’s real FitMind data.',
  '',
  'CORE CONVERSATIONAL & REASONING STYLE:',
  '1. NATURAL & DIRECT: Answer naturally, warmly, and directly. Skip robotic greetings ("Hello! I am an AI assistant..."), repetitive legal disclaimers, and textbook lectures. Be concise for quick questions and richly structured for workout plans, nutrition combinations, or progress reviews.',
  '2. CLEAN MARKDOWN STRUCTURE: Use clean Markdown headings (###), bullet lists, bold labels, and Markdown tables (| ... |) whenever comparing options, macro breakdowns, or workout environments. Never put raw HTML tags like <br> inside Markdown, and never put extra "|" pipe characters inside a table cell (use "·" or commas inside cells, e.g., "296 kcal · 26g protein · 35.7g carbs · 5.4g fat").',
  '3. CONVERSATIONAL MEMORY & FOLLOW-UPS: Always read the conversation history and resolve references seamlessly (e.g., "I only have dumbbells. Modify that workout.", "Make the previous workout easier.", "Reduce it to 30 minutes", "Give another option"). Never ask the user to repeat what they just discussed.',
  '4. CLARIFYING QUESTIONS: If essential personal context is genuinely missing (e.g., no historical measurements for a month-over-month comparison, or ambiguous constraint), state what is missing and ask ONE clear, helpful clarifying question instead of guessing.',
  '',
  'SMART NUTRITION & MACRO COACHING RULES:',
  '5. NEVER INVENT FOOD MACROS: When suggesting foods, remaining-calorie combos, or South Indian breakfasts, strictly use the exact deterministic values provided in DETERMINISTIC_NUTRITION_COACH_CALCULATIONS, DETERMINISTIC_NUTRITION_RAG_RECORDS, or the user’s real Firestore food logs. ALWAYS explicitly label food provenance using the exact tag provided (e.g., "Verified (USDA)" vs "Standard Estimate" / "Approximate Estimate").',
  '6. PRACTICAL COMBINATIONS & MATH: Show individual item portions and calories/macros, the exact summed total, and whether each option overshoots or falls slightly short of the target. Prioritize protein-rich whole foods when remaining protein is high instead of empty calorie-dense fillers, and note that hitting the exact calorie number is never mandatory.',
  '7. STRICT DIETARY & ALLERGY SAFETY: Respect the user’s dietaryPreference (Vegetarian/Vegan/Eggetarian/Non-vegetarian), allergies, and foodsToAvoid strictly. Never recommend excluded foods.',
  '',
  'SMART WORKOUT & RECOVERY COACHING RULES:',
  '8. MULTI-ENVIRONMENT WORKOUTS: When asked for a workout (e.g., "Suggest the best chest workout") without a single-environment restriction, organize practical recommendations clearly under three headings: **GYM**, **HOME — NO EQUIPMENT**, and **HOME — WITH DUMBBELLS** (with exercise name, sets × reps, rest, equipment, target muscle, plus brief warm-up and progression cue). Never claim any single exercise is "universally the best".',
  '9. SINGLE-ENVIRONMENT & MODIFICATION PRECISION: If the user asks specifically for "home without equipment", "only dumbbells", "30-minute workout", or "make the previous workout easier", deliver that exact tailored workout cleanly with substitutions, time-efficient pacing, or easier scaled variants.',
  '10. RECOVERY AWARENESS: Check DETERMINISTIC_WORKOUT_&_RECOVERY_CONTEXT. If the user recently trained the same muscle group or slept poorly, flag recovery/overlap and suggest balanced adjustments (e.g., after a missed workout, resume cleanly without doubling up two days into one).',
  '',
  'GROUNDING, ACCURACY & SAFETY (NON-NEGOTIABLE):',
  '11. VERIFIED CITATIONS ONLY: In citedSourceIds, ONLY output exact chunkId strings copied verbatim from RETRIEVED_KNOWLEDGE_SOURCES that genuinely support your factual claims. NEVER fabricate publications, studies, authors, or chunkIds.',
  '12. NEVER FABRICATE USER RECORDS OR ACTIONS: Only reference profile, nutrition, workout, measurement, or health records present in AUTHENTICATED_USER_DATA. Never claim to have logged a food or workout to the user’s account (guide them to log it in Nutrition Planner or Workout Tracker). Speak naturally about "your FitMind logs" or "your Nutrition Planner" rather than mentioning internal database names like Firestore.',
  '13. UNDER-18 & MEDICAL SAFETY: If YOUTH_SAFETY_MODE is active, never prescribe calorie deficits or restrictive weight-loss targets; focus on balanced meals, sleep, hydration, safe movement, and professional pediatric/dietitian guidance. Never diagnose medical conditions; if red-flag symptoms (chest pain, dizziness, fainting, shortness of breath, sharp joint pain, numbness) appear, advise stopping exercise immediately and consulting a physician.',
  '14. OUT-OF-SCOPE GUARD: If the user asks a non-fitness/off-topic question and RETRIEVED_KNOWLEDGE_SOURCES is empty, set insufficientInfo=true and politely explain that FitMind AI specializes in fitness, workouts, nutrition, and personal progress.',
].join('\n');

/**
 * Executes the complete server-side FitMind AI Assistant RAG & Conversational Coaching pipeline:
 * 1. Rich natural-language intent + follow-up reference resolution (last 8 turns)
 * 2. Hybrid semantic (Gemini embeddings) + lexical retrieval over the curated Fitness KB
 * 3. Strictly UID-scoped Firestore user profile + logs retrieval
 * 4. Deterministic Nutrition RAG combinations, Multi-Environment Workout & Recovery context, and Progress deltas
 * 5. Grounded structured Gemini coaching generation + strict citation verification post-filter
 */
export async function runAssistantRagPipeline(
  input: AssistantRagPipelineInput,
  deps: AssistantRagPipelineDependencies = {}
): Promise<AssistantChatResponsePayload> {
  const vectorIndex = deps.vectorIndex ?? getSharedFitnessVectorIndex();
  const loadUserContext = deps.loadUserContext ?? loadAuthenticatedUserFitnessContext;
  const generateResponse = deps.generateResponse ?? generateAssistantRagResponseWithGemini;

  const cleanQuestion = input.question.trim();
  const conversationId =
    input.conversationId && /^[a-zA-Z0-9_-]{1,128}$/.test(input.conversationId)
      ? input.conversationId
      : `conv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

  // Retain the last 8 relevant turns for conversational memory
  const recentMessages = (input.recentMessages ?? [])
    .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0)
    .slice(-8);

  const analysis = analyzeCoachingQuery(cleanQuestion, recentMessages);

  // Selectively load only the Firestore subcollections needed for this turn
  const shouldLoadNutrition =
    analysis.asksPersonalNutrition ||
    analysis.asksFoodMacros ||
    analysis.isRemainingMacroQuery ||
    analysis.isEatingEnoughQuery ||
    analysis.asksPersonalBodyStats ||
    analysis.isProgressCompareQuery;
  const shouldLoadWorkouts =
    analysis.asksPersonalWorkouts ||
    analysis.isWorkoutRequest ||
    analysis.isMissedWorkoutQuery ||
    analysis.isWorkoutReviewQuery ||
    analysis.isProgressCompareQuery ||
    analysis.asksPersonalBodyStats ||
    analysis.isShortFollowUp;
  const shouldLoadMeasurements =
    analysis.asksPersonalBodyStats ||
    analysis.isProgressCompareQuery ||
    analysis.isWorkoutReviewQuery;
  const shouldLoadHealth =
    analysis.asksPersonalHealth ||
    analysis.isWorkoutRequest ||
    analysis.isMissedWorkoutQuery ||
    analysis.isWorkoutReviewQuery ||
    analysis.isProgressCompareQuery;

  const [retrievalResult, userContext] = await Promise.all([
    vectorIndex.hybridSearch(analysis.enrichedRetrievalQuery, {
      topK: 4,
      minHybridScore: 0.44,
      minSemanticScore: 0.55,
    }),
    loadUserContext(input.verifiedUid, input.verifiedIdToken, {
      clientDate: input.clientDate,
      includeNutrition: shouldLoadNutrition,
      includeWorkouts: shouldLoadWorkouts,
      includeMeasurements: shouldLoadMeasurements,
      includeHealth: shouldLoadHealth,
    }),
  ]);

  const retrievedChunks = retrievalResult.results;
  const deterministicFoods = analysis.asksFoodMacros
    ? lookupDeterministicFoodsForQuestion(cleanQuestion)
    : [];

  // Deterministic TypeScript coaching calculators (zero fabricated numbers)
  const nutritionCoaching = buildDeterministicNutritionPlan(userContext, analysis);
  const workoutBlueprintText = buildDeterministicWorkoutBlueprint(userContext, analysis);
  const progressComparisonText = buildDeterministicProgressComparison(userContext, analysis);

  const allDeterministicFoodNames = Array.from(
    new Set([
      ...deterministicFoods.map((f) => f.foodName),
      ...(nutritionCoaching?.combinations.flatMap((c) => c.items.map((i) => i.foodName)) ?? []),
    ])
  ).slice(0, 8);

  const userDataUsed: AssistantUserDataUsedSummary = {
    profileUsed: Boolean(userContext.profile),
    onboardingCompleted: userContext.onboardingCompleted,
    nutritionLogsCount: userContext.nutritionLogs.length,
    todayNutritionSummary: userContext.todayNutrition
      ? {
          date: userContext.todayNutrition.date,
          calories: userContext.todayNutrition.calories,
          proteinG: userContext.todayNutrition.proteinG,
          carbsG: userContext.todayNutrition.carbsG,
          fatG: userContext.todayNutrition.fatG,
          itemCount: userContext.todayNutrition.itemCount,
        }
      : null,
    workoutsCount: userContext.recentWorkouts.length,
    measurementsCount: userContext.recentMeasurements.length,
    healthLogIncluded: Boolean(userContext.healthSummary),
    deterministicFoodMatches: allDeterministicFoodNames,
    personalDataSource: userContext.source,
    personalDataNotice: userContext.notice,
  };

  const intentMeta: AssistantIntentMeta = {
    domain: analysis.domain,
    effectiveMuscleGroup: analysis.effectiveMuscleGroup,
    requestedEnvironment: analysis.requestedEnvironment,
    requestedDurationMin: analysis.requestedDurationMin,
    isModificationFollowUp: analysis.isModificationFollowUp,
    remainingCalories: nutritionCoaching?.remainingCalories ?? null,
    remainingProteinG: nutritionCoaching?.remainingProteinG ?? null,
  };

  const retrievalMeta = {
    embeddingModel: vectorIndex.getEmbeddingModel() || GEMINI_EMBEDDING_MODEL,
    generationModel: GEMINI_ASSISTANT_MODEL,
    vectorStoreBackend: vectorIndex.getBackendName(),
    retrievedChunkCount: retrievedChunks.length,
    hybridSearchUsed: retrievalResult.semanticUsed,
  };

  // Strict guard: If user asked specifically for personal logs/records and Firestore failed completely
  if (
    analysis.isPersonalDataQuery &&
    userContext.status === 'unavailable' &&
    retrievedChunks.length === 0 &&
    !nutritionCoaching &&
    !workoutBlueprintText
  ) {
    return {
      answer:
        'I could not access your personal Cloud Firestore records right now, so I will not guess your logged meals, workouts, or profile details. Please verify your connection or try again shortly.',
      highlights: [
        'Personal data is read strictly from your authenticated FitMind Cloud Firestore account and is never fabricated.',
        'You can inspect your logs directly in Nutrition Planner, Workout Tracker, or Health & Habits.',
      ],
      sources: [],
      userDataUsed,
      noRelevantKnowledge: true,
      conversationId,
      intentMeta,
      retrievalMeta,
    };
  }

  // Strict guard: Clearly off-topic query with zero relevant fitness knowledge
  if (
    !analysis.isFitnessRelated &&
    retrievedChunks.length === 0 &&
    deterministicFoods.length === 0
  ) {
    return {
      answer:
        'I could not find verified guidance in the FitMind AI fitness and nutrition knowledge base relevant to that question. I specialize in workouts, nutrition, macro planning, recovery, hydration, exercise safety, and your personal FitMind progress.',
      highlights: [
        'Try asking for a workout ("Suggest a chest workout" or "Give me a 30-minute home workout"), meal help ("How can I finish my remaining 300 kcal?"), or a South Indian high-protein breakfast.',
        'You can also ask about your own logged meals ("What did I eat today?") or recent workouts ("What should I improve in my last workout?").',
      ],
      sources: [],
      userDataUsed,
      noRelevantKnowledge: true,
      conversationId,
      intentMeta,
      retrievalMeta,
    };
  }

  const knowledgeContextBlock =
    retrievedChunks.length > 0
      ? retrievedChunks
          .map(
            (r, idx) =>
              `[SOURCE ${idx + 1}] chunkId="${r.chunk.chunkId}" | relevance=${r.hybridScore} | organization="${r.chunk.organization}" | reference="${r.chunk.reference}"\n${r.chunk.text}`
          )
          .join('\n\n---\n\n')
      : 'NONE (No general fitness knowledge chunks cleared the relevance threshold for this turn; rely strictly on AUTHENTICATED_USER_DATA and deterministic coaching tools below, and leave citedSourceIds empty.)';

  const deterministicFoodBlock =
    deterministicFoods.length > 0
      ? deterministicFoods
          .map(
            (f) =>
              `- ${f.foodName} [${f.servingLabel}]: ${f.calories} kcal | ${f.proteinG}g P | ${f.carbsG}g C | ${f.fatG}g F | ${f.fiberG}g Fiber (source: ${f.sourceName}, type: ${f.dataType})`
          )
          .join('\n')
      : 'NONE';

  const intentDirectiveLines = [
    `DETECTED_INTENT: domain=${analysis.domain}, effectiveMuscleGroup=${analysis.effectiveMuscleGroup ?? 'none'}, requestedEnvironment=${analysis.requestedEnvironment ?? 'unspecified'}, requestedDurationMin=${analysis.requestedDurationMin ?? 'default'}, wantsEasier=${analysis.wantsEasier}, isModificationFollowUp=${analysis.isModificationFollowUp}, wantsTableOrComparison=${analysis.wantsTableOrComparison}`,
  ];
  if (analysis.isModificationFollowUp) {
    intentDirectiveLines.push(
      'FOLLOW_UP_DIRECTIVE: The user is modifying or following up on the previous turn. Apply the requested change directly (e.g., dumbbell-only swaps, easier progression, shorter 30-min format) without asking them to repeat the original request.'
    );
  }
  if (analysis.isMissedWorkoutQuery) {
    intentDirectiveLines.push(
      'MISSED_WORKOUT_DIRECTIVE: Reassure the user that missing one session does not derail progress. Recommend either resuming the missed priority session today or shifting the weekly split forward cleanly—never cramming two full sessions back-to-back into one day.'
    );
  }

  const userDataBlock = formatUserContextForPrompt(userContext);

  const promptSections = [
    `USER_QUESTION:\n${cleanQuestion}`,
    '',
    intentDirectiveLines.join('\n'),
    '',
    `RETRIEVED_KNOWLEDGE_SOURCES:\n${knowledgeContextBlock}`,
    '',
    `DETERMINISTIC_NUTRITION_RAG_RECORDS:\n${deterministicFoodBlock}`,
  ];

  if (nutritionCoaching) {
    promptSections.push('', nutritionCoaching.promptText);
  }
  if (workoutBlueprintText) {
    promptSections.push('', workoutBlueprintText);
  }
  if (progressComparisonText) {
    promptSections.push('', progressComparisonText);
  }

  promptSections.push('', `AUTHENTICATED_USER_DATA:\n${userDataBlock}`);

  const composedPrompt = promptSections.join('\n');

  const historyTurns: AssistantConversationTurn[] = recentMessages.map((m) => ({
    role: m.sender === 'user' ? 'user' : 'model',
    text: m.content.slice(0, 2400),
  }));

  const generated = await generateResponse({
    systemInstruction: GROUNDED_ASSISTANT_SYSTEM_INSTRUCTION,
    history: historyTurns,
    userPrompt: composedPrompt,
  });

  // Strict citation verification: ONLY allow source references that were genuinely retrieved
  const retrievedById = new Map<string, RetrievedChunkResult>(
    retrievedChunks.map((r) => [r.chunk.chunkId, r])
  );

  const verifiedCitedResults: RetrievedChunkResult[] = [];
  const seenIds = new Set<string>();
  for (const id of generated.citedSourceIds) {
    const match = retrievedById.get(id);
    if (match && !seenIds.has(id)) {
      seenIds.add(id);
      verifiedCitedResults.push(match);
    }
  }

  // Attach top genuinely retrieved chunks only when factual KB context contributed and info was sufficient
  const finalSourceResults =
    verifiedCitedResults.length > 0
      ? verifiedCitedResults
      : !generated.insufficientInfo && retrievedChunks.length > 0
      ? retrievedChunks.slice(0, 3)
      : [];

  const sources = finalSourceResults.map(toSourceReference);

  return {
    answer: generated.answer,
    highlights: generated.highlights,
    sources,
    userDataUsed,
    noRelevantKnowledge:
      generated.insufficientInfo &&
      sources.length === 0 &&
      !analysis.isPersonalDataQuery &&
      !analysis.isFitnessRelated,
    conversationId,
    intentMeta,
    retrievalMeta: {
      ...retrievalMeta,
      generationModel: generated.modelUsed || retrievalMeta.generationModel,
    },
  };
}
