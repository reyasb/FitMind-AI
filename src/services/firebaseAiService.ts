import {
  Content,
  getGenerativeModel,
  HarmBlockThreshold,
  HarmCategory,
  SafetySetting,
  Schema,
} from 'firebase/ai';
import { authenticatedFetch } from '../lib/apiClient';
import { getLocalDateIso } from '../lib/dateUtils';
import {
  DEFAULT_FIREBASE_AI_MODEL,
  getFirebaseAI,
  requireVerifiedAuthUser,
} from '../lib/firebase';
import {
  AssistantMessage,
  AssistantUserDataSummary,
  CompletedWorkoutRecord,
  DailyHabit,
  ExperienceLevel,
  FoodLogItem,
  MeasurementRecord,
  PersonalizedTargets,
  PlannedExercise,
  RagSourceSnippet,
  SleepEntry,
  UserProfile,
  WorkoutDayPlan,
  WorkoutPlannerConfig,
} from '../types/fitness';

export interface PersonalFitnessContextSnapshot {
  profile: UserProfile;
  targets: PersonalizedTargets;
  todayFoodLogs: FoodLogItem[];
  dailyNutritionTotals: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  };
  workoutHistory: CompletedWorkoutRecord[];
  measurements: MeasurementRecord[];
  waterTotalMl: number;
  waterGoalMl: number;
  stepsToday: number;
  stepGoal: number;
  sleepEntries: SleepEntry[];
  habits: DailyHabit[];
  weekPlan: WorkoutDayPlan[];
}

export interface AssistantReplyResult {
  answer: string;
  highlights: string[];
  sources: RagSourceSnippet[];
  userDataUsed: AssistantUserDataSummary;
  noRelevantKnowledge: boolean;
  engine: 'firebase-ai-logic' | 'server-rag-fallback';
  modelUsed: string;
  engineNotice?: string;
}

export interface WorkoutRecoveryRecommendation {
  category: string;
  title: string;
  guidance: string;
}

export interface StructuredAiWorkoutPlan {
  planTitle: string;
  difficultyLevel: ExperienceLevel;
  summary: string;
  weeklySchedule: WorkoutDayPlan[];
  recoveryRecommendations: WorkoutRecoveryRecommendation[];
  modelUsed: string;
  generatedAt: string;
}

const SAFETY_SETTINGS: SafetySetting[] = [
  {
    category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
  },
];

const WEEK_DAYS = [
  { dayKey: 'mon', dayName: 'Monday' },
  { dayKey: 'tue', dayName: 'Tuesday' },
  { dayKey: 'wed', dayName: 'Wednesday' },
  { dayKey: 'thu', dayName: 'Thursday' },
  { dayKey: 'fri', dayName: 'Friday' },
  { dayKey: 'sat', dayName: 'Saturday' },
  { dayKey: 'sun', dayName: 'Sunday' },
] as const;

const WORKOUT_PLAN_RESPONSE_SCHEMA = Schema.object({
  properties: {
    planTitle: Schema.string({
      description: 'Short motivating name for the weekly training program (max 80 chars).',
    }),
    difficultyLevel: Schema.enumString({
      enum: ['Beginner', 'Intermediate', 'Advanced'],
      description: 'Target difficulty tier matching the user experience level.',
    }),
    summary: Schema.string({
      description: '2-3 sentence overview explaining how this plan matches the user profile and goal.',
    }),
    weeklySchedule: Schema.array({
      description: 'Exactly 7 day entries ordered Monday through Sunday.',
      items: Schema.object({
        properties: {
          dayKey: Schema.enumString({
            enum: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
          }),
          dayName: Schema.string(),
          title: Schema.string({
            description: 'Workout day title (e.g., "Upper Body Strength" or "Active Recovery & Mobility").',
          }),
          focus: Schema.string({
            description: 'Primary muscle groups or recovery focus for the day.',
          }),
          isRestDay: Schema.boolean(),
          durationMin: Schema.integer({
            description: 'Estimated session duration in minutes (0 for full rest day).',
          }),
          estimatedKcal: Schema.integer({
            description: 'Approximate calories burned (0 for full rest day).',
          }),
          exercises: Schema.array({
            description: 'Empty array on rest days; 4-7 equipment-matched exercises on training days.',
            items: Schema.object({
              properties: {
                name: Schema.string(),
                muscleGroup: Schema.string(),
                sets: Schema.integer(),
                reps: Schema.string({
                  description: 'Repetition range or duration (e.g., "8-10", "12-15", "45 sec").',
                }),
                restSeconds: Schema.integer({
                  description: 'Rest period between sets in seconds (e.g., 60, 90, 120).',
                }),
                equipment: Schema.string(),
                notes: Schema.string({
                  description: 'Concise form cue, tempo, or progression tip.',
                }),
              },
            }),
          }),
        },
      }),
    }),
    recoveryRecommendations: Schema.array({
      description: '4 tailored recovery recommendations covering sleep, mobility, hydration, and fatigue/deload management.',
      items: Schema.object({
        properties: {
          category: Schema.string({
            description: 'Short label like Sleep, Mobility, Hydration, Nutrition, or Stress & Deload.',
          }),
          title: Schema.string(),
          guidance: Schema.string(),
        },
      }),
    }),
  },
});

export function mapFirebaseAiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();

  if (lower.includes('email verification required') || lower.includes('authentication required')) {
    return raw;
  }
  if (lower.includes('app-check') || lower.includes('app check') || lower.includes('appcheck')) {
    return 'Firebase App Check verification failed. Register this domain or debug token in Firebase Console → App Check and retry.';
  }
  if (
    lower.includes('firebaseai.googleapis.com') ||
    lower.includes('api has not been used') ||
    lower.includes('service_disabled') ||
    lower.includes('not enabled') ||
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return 'Firebase AI Logic (Gemini Developer API) is not yet enabled on your Firebase project. Enable Firebase AI Logic in Firebase Console → AI Logic and retry.';
  }
  if (lower.includes('quota') || lower.includes('429') || lower.includes('resource_exhausted')) {
    return 'AI request quota reached for this minute. Please wait a few seconds and try again.';
  }
  if (lower.includes('safety') || lower.includes('blocked')) {
    return 'That request could not be completed due to safety guidelines. Please rephrase your fitness or wellness question.';
  }
  if (lower.includes('network') || lower.includes('failed to fetch') || lower.includes('offline')) {
    return 'Unable to reach Firebase AI Logic. Check your internet connection and try again.';
  }
  return 'The AI coach encountered an issue generating a response. Please try again in a moment.';
}

/**
 * Builds a strictly owner-scoped system instruction grounded in the authenticated user's
 * Cloud Firestore profile and recent fitness/wellness records.
 */
export function buildPersonalizedCoachSystemInstruction(
  ctx: PersonalFitnessContextSnapshot
): string {
  const { profile, targets, dailyNutritionTotals, todayFoodLogs, workoutHistory, measurements } = ctx;
  const todayIso = getLocalDateIso();

  const calorieTarget = targets.dailyCalorieTarget ?? (profile.dailyCalorieTarget || 0);
  const proteinTarget = targets.dailyProteinTargetG ?? (profile.dailyProteinTargetG || 0);
  const remainingKcal = calorieTarget > 0 ? Math.round(calorieTarget - dailyNutritionTotals.calories) : null;
  const remainingProtein =
    proteinTarget > 0 ? Math.round(proteinTarget - dailyNutritionTotals.proteinG) : null;

  const recentWorkoutsText =
    workoutHistory.length > 0
      ? workoutHistory
          .slice(0, 5)
          .map(
            (w) =>
              `- ${w.date}: ${w.title} (${w.durationMin}m, ${w.completedSets} sets, ${w.totalVolumeKg} kg vol, muscles: ${w.muscleGroups.join(', ') || 'General'})`
          )
          .join('\n')
      : '- No workouts logged yet.';

  const todayMealsText =
    todayFoodLogs.length > 0
      ? todayFoodLogs
          .slice(0, 12)
          .map(
            (f) =>
              `- [${f.slot}] ${f.name} (${f.servingSize} × ${f.quantity}): ${f.calories} kcal, ${f.proteinG}g P, ${f.carbsG}g C, ${f.fatG}g F`
          )
          .join('\n')
      : '- No meals logged today yet.';

  const latestMeasurement = measurements[0];
  const latestSleep = ctx.sleepEntries[0];
  const completedHabits = ctx.habits.filter((h) => h.completed).length;

  return [
    'You are FitMind AI, a supportive, evidence-based personal fitness, nutrition, and mental wellness coach.',
    'Respond naturally like a knowledgeable, empathetic ChatGPT-style coach using clear Markdown formatting (short headings, bullet points, bold key metrics, and practical next steps).',
    '',
    'CORE CAPABILITIES:',
    '- Answer fitness, exercise technique, progressive overload, and mobility questions for beginner, intermediate, and advanced levels.',
    '- Create personalized workout plans tailored strictly to the user profile, experience level, schedule, and available equipment (always include exercise names, sets, reps, rest periods, difficulty level, and recovery guidance).',
    '- Suggest practical diet, meal, and high-protein nutrition ideas that STRICTLY respect dietary preferences, allergies, and food restrictions.',
    '- Guide sustainable weight loss, muscle gain, body recomposition, strength, and endurance.',
    '- Provide motivation, habit-building tactics, and realistic plans after missed sessions.',
    '- Support mental wellness and stress management (evidence-based breathing techniques, stress-recovery balance, sleep hygiene, burnout prevention, positive mindset).',
    '- Maintain conversational memory across follow-up turns.',
    '',
    'MANDATORY SAFETY & MEDICAL GUARDRAILS:',
    '1. NEVER diagnose medical conditions, interpret clinical labs/scans, or prescribe/adjust medication or medical dosages.',
    '2. Provide general fitness, nutrition, and wellness education only. When the user mentions acute/sharp pain, injury, chest pain, dizziness, chronic illness, pregnancy, disordered eating, or severe mental distress/crisis, clearly recommend consulting a qualified physician, registered dietitian, or licensed mental health professional.',
    '3. NEVER recommend foods listed in the user allergies or food restrictions.',
    '4. If the user is under 18, avoid extreme calorie deficits or unsafe supplement advice and emphasize balanced nutrition, sleep, and supervised form.',
    '5. Never fabricate logged meals or workouts that are not present in the user data below. If a log is empty, say so honestly.',
    '',
    `AUTHENTICATED USER PROFILE & LIVE FIRESTORE CONTEXT (Date: ${todayIso}):`,
    `- Name: ${profile.firstName || profile.fullName || 'Athlete'}`,
    `- Age: ${profile.age > 0 ? profile.age : 'Not set'} | Gender: ${profile.gender || 'Not specified'} | Units: ${profile.units}`,
    `- Height: ${profile.heightCm > 0 ? `${profile.heightCm} cm` : 'Not set'} | Current Weight: ${profile.currentWeightKg > 0 ? `${profile.currentWeightKg} kg` : 'Not set'} | Target Weight: ${profile.targetWeightKg > 0 ? `${profile.targetWeightKg} kg` : 'Not set'}`,
    `- Primary Fitness Goal: ${profile.primaryGoal} (Pace: ${profile.targetPace})`,
    `- Experience Level: ${profile.experienceLevel} | Activity Level: ${profile.activityLevel}`,
    `- Training Environment: ${profile.gymAccess} | Available Equipment: ${profile.availableEquipment.join(', ') || 'Bodyweight only'}`,
    `- Weekly Schedule Target: ${profile.weeklySessionTarget} sessions/week · ${profile.sessionDurationMin} min/session`,
    `- Dietary Preference: ${profile.dietaryPreference} | Meals/day: ${profile.mealsPerDay} | Budget: ${profile.nutritionBudget || 'Balanced'}`,
    `- Allergies (STRICTLY AVOID): ${profile.allergies.length ? profile.allergies.join(', ') : 'None reported'}`,
    `- Food Restrictions: ${profile.foodRestrictions.length ? profile.foodRestrictions.join(', ') : 'None'}`,
    `- Preferred Foods: ${profile.preferredFoods.length ? profile.preferredFoods.join(', ') : 'Not specified'}`,
    `- Foods to Avoid: ${profile.foodsToAvoid.length ? profile.foodsToAvoid.join(', ') : 'None'}`,
    `- Daily Targets: ${calorieTarget > 0 ? `${calorieTarget} kcal` : 'Not set'} | Protein: ${proteinTarget > 0 ? `${proteinTarget}g` : 'Not set'} | Carbs: ${targets.dailyCarbTargetG ?? profile.dailyCarbTargetG}g | Fat: ${targets.dailyFatTargetG ?? profile.dailyFatTargetG}g`,
    `- Today's Logged Nutrition (${todayIso}): ${dailyNutritionTotals.calories} kcal, ${dailyNutritionTotals.proteinG}g P, ${dailyNutritionTotals.carbsG}g C, ${dailyNutritionTotals.fatG}g F${remainingKcal !== null ? ` (Remaining: ${remainingKcal} kcal${remainingProtein !== null ? `, ${remainingProtein}g protein` : ''})` : ''}`,
    `Today's Meals:\n${todayMealsText}`,
    `Recent Completed Workouts:\n${recentWorkoutsText}`,
    `- Latest Measurement: ${latestMeasurement ? `${latestMeasurement.date}: ${latestMeasurement.weightKg} kg, ${latestMeasurement.bodyFatPct}% BF, waist ${latestMeasurement.waistCm} cm` : 'None logged yet'}`,
    `- Today's Health & Habits: Water ${ctx.waterTotalMl}/${ctx.waterGoalMl} ml | Steps ${ctx.stepsToday}/${ctx.stepGoal} | Latest Sleep: ${latestSleep ? `${latestSleep.durationHours}h (${latestSleep.quality})` : 'Not logged'} | Habits completed today: ${completedHabits}/${ctx.habits.length}`,
  ].join('\n');
}

function buildUserDataSummary(ctx: PersonalFitnessContextSnapshot): AssistantUserDataSummary {
  const todayIso = getLocalDateIso();
  return {
    profileUsed: true,
    onboardingCompleted: Boolean(ctx.profile.age > 0 && ctx.profile.heightCm > 0),
    nutritionLogsCount: ctx.todayFoodLogs.length,
    todayNutritionSummary:
      ctx.todayFoodLogs.length > 0
        ? {
            date: todayIso,
            calories: ctx.dailyNutritionTotals.calories,
            proteinG: ctx.dailyNutritionTotals.proteinG,
            carbsG: ctx.dailyNutritionTotals.carbsG,
            fatG: ctx.dailyNutritionTotals.fatG,
            itemCount: ctx.todayFoodLogs.length,
          }
        : null,
    workoutsCount: ctx.workoutHistory.length,
    measurementsCount: ctx.measurements.length,
    healthLogIncluded: ctx.waterTotalMl > 0 || ctx.stepsToday > 0 || ctx.sleepEntries.length > 0,
    deterministicFoodMatches: [],
    personalDataSource: 'firestore-rest',
  };
}

function toGeminiChatHistory(priorMessages: AssistantMessage[]): Content[] {
  const filtered = priorMessages
    .filter(
      (m) =>
        m.content.trim().length > 0 &&
        !m.id.startsWith('msg-welcome') &&
        !m.id.startsWith('welcome-') &&
        !m.id.startsWith('cleared-')
    )
    .slice(-12);

  // Firebase AI Logic chat history must begin with a 'user' turn and alternate roles
  const history: Content[] = [];
  for (const msg of filtered) {
    const role: 'user' | 'model' = msg.sender === 'user' ? 'user' : 'model';
    if (history.length === 0 && role !== 'user') continue;
    const prev = history[history.length - 1];
    if (prev && prev.role === role) {
      prev.parts.push({ type: 'text', text: msg.content.slice(0, 2400) });
    } else {
      history.push({
        role,
        parts: [{ type: 'text', text: msg.content.slice(0, 2400) }],
      });
    }
  }

  // Ensure history ends with a model turn before sending the next user message
  while (history.length > 0 && history[history.length - 1].role === 'user') {
    history.pop();
  }
  return history;
}

function shouldAttemptServerFallback(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    msg.includes('firebaseai.googleapis.com') ||
    msg.includes('api has not been used') ||
    msg.includes('service_disabled') ||
    msg.includes('not enabled') ||
    msg.includes('permission_denied') ||
    msg.includes('app-check') ||
    msg.includes('appcheck') ||
    msg.includes('403') ||
    msg.includes('404')
  );
}

/**
 * Primary chat entrypoint powered by Firebase AI Logic (Gemini Developer API) with
 * real-time token streaming and graceful fallback to the authenticated FitMind RAG backend
 * when Firebase AI Logic is not yet enabled in Firebase Console.
 */
export async function sendFitnessAssistantMessage(params: {
  question: string;
  conversationId: string;
  priorMessages: AssistantMessage[];
  context: PersonalFitnessContextSnapshot;
  onStreamChunk?: (accumulatedText: string) => void;
}): Promise<AssistantReplyResult> {
  requireVerifiedAuthUser();

  const question = params.question.trim();
  const userDataUsed = buildUserDataSummary(params.context);
  const systemInstruction = buildPersonalizedCoachSystemInstruction(params.context);
  const history = toGeminiChatHistory(params.priorMessages);

  try {
    const ai = getFirebaseAI();
    const model = getGenerativeModel(ai, {
      model: DEFAULT_FIREBASE_AI_MODEL,
      systemInstruction,
      safetySettings: SAFETY_SETTINGS,
    });

    const chat = model.startChat({ history });
    const streamResult = await chat.sendMessageStream(question);

    let fullText = '';
    for await (const chunk of streamResult.stream) {
      const piece = chunk.text();
      if (piece) {
        fullText += piece;
        params.onStreamChunk?.(fullText);
      }
    }

    if (!fullText.trim()) {
      const aggregated = await streamResult.response;
      fullText = aggregated.text().trim();
    }

    if (!fullText.trim()) {
      throw new Error('Empty response returned by Firebase AI Logic.');
    }

    return {
      answer: fullText.trim(),
      highlights: [],
      sources: [],
      userDataUsed,
      noRelevantKnowledge: false,
      engine: 'firebase-ai-logic',
      modelUsed: DEFAULT_FIREBASE_AI_MODEL,
    };
  } catch (firebaseAiErr) {
    // If running with the FitMind Express server and Firebase AI Logic isn't enabled yet in Console,
    // transparently fall back to the authenticated server-side Gemini RAG endpoint.
    if (shouldAttemptServerFallback(firebaseAiErr)) {
      try {
        const recentMessages = params.priorMessages
          .filter(
            (m) =>
              !m.id.startsWith('msg-welcome') &&
              !m.id.startsWith('welcome-') &&
              !m.id.startsWith('cleared-')
          )
          .slice(-8)
          .map((m) => ({
            sender: m.sender,
            content: m.content.slice(0, 2400),
          }));

        const response = await authenticatedFetch('/api/assistant/chat', {
          method: 'POST',
          body: JSON.stringify({
            question,
            conversationId: params.conversationId,
            recentMessages,
            clientDate: getLocalDateIso(),
          }),
        });

        if (response.ok) {
          const data = (await response.json()) as {
            answer?: string;
            highlights?: string[];
            sources?: RagSourceSnippet[];
            userDataUsed?: AssistantUserDataSummary;
            noRelevantKnowledge?: boolean;
          };

          if (data.answer && data.answer.trim()) {
            return {
              answer: data.answer.trim(),
              highlights: Array.isArray(data.highlights) ? data.highlights : [],
              sources: Array.isArray(data.sources) ? data.sources : [],
              userDataUsed: data.userDataUsed ?? userDataUsed,
              noRelevantKnowledge: Boolean(data.noRelevantKnowledge),
              engine: 'server-rag-fallback',
              modelUsed: 'server-rag-gemini',
              engineNotice:
                'Answered via FitMind RAG backend because Firebase AI Logic is not yet enabled in Firebase Console for this project.',
            };
          }
        }
      } catch {
        // Fall through and surface the clear Firebase AI Logic error message
      }
    }

    throw new Error(mapFirebaseAiError(firebaseAiErr));
  }
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function sanitizeAiWeekPlan(
  rawSchedule: unknown,
  fallbackEquipment: string[],
  defaultDuration: number
): WorkoutDayPlan[] {
  const rawList = Array.isArray(rawSchedule) ? (rawSchedule as Array<Record<string, unknown>>) : [];
  const defaultEquipLabel = fallbackEquipment[0] || 'Bodyweight';

  return WEEK_DAYS.map(({ dayKey, dayName }, idx) => {
    const match =
      rawList.find(
        (d) =>
          String(d?.dayKey ?? '').toLowerCase() === dayKey ||
          String(d?.dayName ?? '').toLowerCase().startsWith(dayKey)
      ) ?? rawList[idx];

    const rawExercises = Array.isArray(match?.exercises)
      ? (match.exercises as Array<Record<string, unknown>>)
      : [];
    const isRestDay = Boolean(match?.isRestDay) || rawExercises.length === 0;

    const exercises: PlannedExercise[] = isRestDay
      ? []
      : rawExercises.slice(0, 10).map((ex, exIdx) => ({
          id: `ai-${dayKey}-${Date.now().toString(36)}-${exIdx + 1}`,
          name: String(ex.name || `Exercise ${exIdx + 1}`).slice(0, 100),
          muscleGroup: String(ex.muscleGroup || 'Full Body').slice(0, 40),
          sets: clampNum(ex.sets, 1, 10, 3),
          reps: String(ex.reps || '10-12').slice(0, 24),
          restSeconds: clampNum(ex.restSeconds, 15, 300, 75),
          suggestedWeightKg: 0,
          notes: String(ex.notes || 'Controlled tempo with full range of motion.').slice(0, 200),
          equipment: String(ex.equipment || defaultEquipLabel).slice(0, 80),
        }));

    return {
      dayKey,
      dayName,
      title: String(match?.title || (isRestDay ? 'Active Recovery & Mobility' : `${dayName} Training`)).slice(
        0,
        120
      ),
      focus: String(
        match?.focus || (isRestDay ? 'Light walking, stretching & recovery' : 'Full Body Conditioning')
      ).slice(0, 120),
      isRestDay,
      durationMin: isRestDay ? 0 : clampNum(match?.durationMin, 15, 150, defaultDuration),
      estimatedKcal: isRestDay ? 0 : clampNum(match?.estimatedKcal, 80, 1500, defaultDuration * 6),
      exercises,
    };
  });
}

/**
 * Generates a structured 7-day personalized workout plan via Firebase AI Logic
 * (Gemini Developer API) with strict JSON schema output matching FitMind's Firestore model.
 */
export async function generatePersonalizedWorkoutPlanWithAI(params: {
  profile: UserProfile;
  plannerConfig: WorkoutPlannerConfig;
  customFocus?: string;
}): Promise<StructuredAiWorkoutPlan> {
  requireVerifiedAuthUser();

  const { profile, plannerConfig, customFocus } = params;
  const ai = getFirebaseAI();
  const model = getGenerativeModel(ai, {
    model: DEFAULT_FIREBASE_AI_MODEL,
    safetySettings: SAFETY_SETTINGS,
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: WORKOUT_PLAN_RESPONSE_SCHEMA,
    },
    systemInstruction: [
      'You are an NSCA/ACSM-aligned strength and conditioning coach inside FitMind AI.',
      'Return a safe, structured 7-day workout plan (Monday through Sunday) tailored to the user profile.',
      'Rules:',
      '1. Strictly match the requested training days per week; make remaining days recovery/rest days (isRestDay: true, exercises: []).',
      '2. Only prescribe exercises compatible with the user available equipment and environment.',
      '3. Match exercise complexity, volume, and rest periods to the user experience level (Beginner / Intermediate / Advanced).',
      '4. Never give medical diagnoses or unsafe extreme protocols; include practical sleep, hydration, mobility, and deload recovery recommendations.',
    ].join('\n'),
  });

  const prompt = [
    `Generate a personalized 7-day workout program for ${profile.firstName || 'this user'}:`,
    `- Age: ${profile.age > 0 ? profile.age : 'Not specified'} | Height: ${profile.heightCm > 0 ? `${profile.heightCm} cm` : 'Not specified'} | Current Weight: ${profile.currentWeightKg > 0 ? `${profile.currentWeightKg} kg` : 'Not specified'} | Target Weight: ${profile.targetWeightKg > 0 ? `${profile.targetWeightKg} kg` : 'Not specified'}`,
    `- Primary Goal: ${plannerConfig.goal}`,
    `- Experience / Difficulty Level: ${plannerConfig.experience}`,
    `- Activity Level: ${profile.activityLevel}`,
    `- Preferred Split: ${plannerConfig.split}`,
    `- Training Days Per Week: ${plannerConfig.daysPerWeek} days (other ${7 - plannerConfig.daysPerWeek} days must be rest/active recovery days)`,
    `- Session Duration: ${plannerConfig.sessionDurationMin} minutes per workout`,
    `- Training Environment: ${plannerConfig.location}`,
    `- Available Equipment (ONLY use these): ${plannerConfig.equipment.join(', ') || 'Bodyweight only'}`,
    `- Priority Muscle Groups: ${plannerConfig.preferredMuscles.join(', ') || 'Balanced full body'}`,
    customFocus?.trim() ? `- User Specific Request / Notes: ${customFocus.trim().slice(0, 300)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const result = await model.generateContent(prompt);
    const rawJson = result.response.text().trim();
    const parsed = JSON.parse(rawJson) as {
      planTitle?: string;
      difficultyLevel?: ExperienceLevel;
      summary?: string;
      weeklySchedule?: unknown;
      recoveryRecommendations?: Array<{
        category?: string;
        title?: string;
        guidance?: string;
      }>;
    };

    const weeklySchedule = sanitizeAiWeekPlan(
      parsed.weeklySchedule,
      plannerConfig.equipment,
      plannerConfig.sessionDurationMin
    );

    const recoveryRecommendations: WorkoutRecoveryRecommendation[] = Array.isArray(
      parsed.recoveryRecommendations
    )
      ? parsed.recoveryRecommendations.slice(0, 6).map((rec, i) => ({
          category: String(rec.category || `Recovery ${i + 1}`).slice(0, 40),
          title: String(rec.title || 'Recovery Focus').slice(0, 100),
          guidance: String(rec.guidance || '').slice(0, 320),
        }))
      : [
          {
            category: 'Sleep',
            title: '7–9 Hours Nightly Recovery',
            guidance: 'Prioritize consistent sleep timing to support muscle repair and nervous system recovery.',
          },
          {
            category: 'Mobility',
            title: 'Post-Session Cool-Down',
            guidance: 'Spend 8–10 minutes on targeted joint mobility and slow nasal breathing after training.',
          },
        ];

    const difficultyLevel: ExperienceLevel =
      parsed.difficultyLevel === 'Beginner' ||
      parsed.difficultyLevel === 'Intermediate' ||
      parsed.difficultyLevel === 'Advanced'
        ? parsed.difficultyLevel
        : plannerConfig.experience;

    return {
      planTitle: String(parsed.planTitle || `${plannerConfig.goal} · ${plannerConfig.split}`).slice(
        0,
        100
      ),
      difficultyLevel,
      summary: String(
        parsed.summary ||
          `Personalized ${plannerConfig.daysPerWeek}-day ${plannerConfig.split} plan tailored to your ${plannerConfig.experience.toLowerCase()} profile and equipment.`
      ).slice(0, 420),
      weeklySchedule,
      recoveryRecommendations,
      modelUsed: DEFAULT_FIREBASE_AI_MODEL,
      generatedAt: new Date().toISOString(),
    };
  } catch (err) {
    throw new Error(mapFirebaseAiError(err));
  }
}
