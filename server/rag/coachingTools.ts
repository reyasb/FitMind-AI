import { INDIAN_FOOD_KNOWLEDGE_BASE } from '../../src/data/indianFoodKnowledgeBase';
import { buildResolvedItemFromRecord } from '../../src/lib/nutritionRagEngine';
import { DietaryPreference } from '../../src/types/fitness';
import { FoodNutritionRecord, ServingUnit } from '../../src/types/nutritionRag';
import { AuthenticatedUserFitnessContext } from './userFirestoreContext';

export interface RecentChatMessage {
  sender: 'user' | 'assistant';
  content: string;
}

export type CoachingDomain =
  | 'nutrition'
  | 'workout'
  | 'progress'
  | 'recovery'
  | 'general_fitness'
  | 'off_topic';

export type WorkoutEnvironmentPreference =
  | 'gym'
  | 'home_no_equipment'
  | 'home_dumbbells'
  | 'all'
  | null;

export type TargetMuscleFocus =
  | 'Chest'
  | 'Back'
  | 'Legs'
  | 'Shoulders'
  | 'Arms'
  | 'Core'
  | 'Upper Body'
  | 'Lower Body'
  | 'Full Body'
  | null;

export interface CoachingQueryAnalysis {
  domain: CoachingDomain;
  isFitnessRelated: boolean;
  isPersonalDataQuery: boolean;
  asksPersonalNutrition: boolean;
  asksPersonalWorkouts: boolean;
  asksPersonalBodyStats: boolean;
  asksPersonalHealth: boolean;
  asksFoodMacros: boolean;
  asksSafetyRedFlag: boolean;
  isRemainingMacroQuery: boolean;
  isEatingEnoughQuery: boolean;
  isBreakfastOrSouthIndianQuery: boolean;
  isProteinBoostQuery: boolean;
  isWorkoutRequest: boolean;
  isMissedWorkoutQuery: boolean;
  isWorkoutReviewQuery: boolean;
  isProgressCompareQuery: boolean;
  isModificationFollowUp: boolean;
  isShortFollowUp: boolean;
  wantsEasier: boolean;
  wantsTableOrComparison: boolean;
  requestedCalories: number | null;
  requestedProteinG: number | null;
  requestedDurationMin: number | null;
  requestedEnvironment: WorkoutEnvironmentPreference;
  requestedMuscleGroup: TargetMuscleFocus;
  inheritedMuscleGroup: TargetMuscleFocus;
  inheritedWorkoutContext: boolean;
  inheritedNutritionContext: boolean;
  effectiveMuscleGroup: TargetMuscleFocus;
  enrichedRetrievalQuery: string;
}

const FOOD_BY_ID = new Map<string, FoodNutritionRecord>(
  INDIAN_FOOD_KNOWLEDGE_BASE.map((r) => [r.foodId, r])
);

function detectMuscleGroup(text: string): TargetMuscleFocus {
  const lower = text.toLowerCase();
  if (/\b(chest|pec|pecs|bench press|push-?up)\b/i.test(lower)) return 'Chest';
  if (/\b(back|lat|lats|pull-?up|row|rhomboid)\b/i.test(lower)) return 'Back';
  if (/\b(leg|legs|quad|quads|hamstring|glute|glutes|squat|lunge|calf|calves)\b/i.test(lower))
    return 'Legs';
  if (/\b(shoulder|shoulders|delt|delts|overhead press|lateral raise)\b/i.test(lower))
    return 'Shoulders';
  if (/\b(arm|arms|bicep|biceps|tricep|triceps|curl)\b/i.test(lower)) return 'Arms';
  if (/\b(core|abs|abdominal|plank|oblique)\b/i.test(lower)) return 'Core';
  if (/\b(upper body|push day|pull day)\b/i.test(lower)) return 'Upper Body';
  if (/\b(lower body)\b/i.test(lower)) return 'Lower Body';
  if (/\b(full body|whole body|total body)\b/i.test(lower)) return 'Full Body';
  return null;
}

function detectEnvironment(text: string): WorkoutEnvironmentPreference {
  const lower = text.toLowerCase();
  if (
    /\b(no equipment|without equipment|bodyweight only|no weights|zero equipment|calisthenics)\b/i.test(
      lower
    )
  ) {
    return 'home_no_equipment';
  }
  if (/\b(only (have )?dumbbells?|just dumbbells?|with dumbbells?|dumbbell[- ]only)\b/i.test(lower)) {
    return 'home_dumbbells';
  }
  if (/\b(at home|home workout|from home)\b/i.test(lower)) {
    return 'home_no_equipment';
  }
  if (/\b(at the gym|commercial gym|gym workout|barbell|cable|machine)\b/i.test(lower)) {
    return 'gym';
  }
  return null;
}

export function analyzeCoachingQuery(
  question: string,
  recentMessages: RecentChatMessage[]
): CoachingQueryAnalysis {
  const clean = question.trim();
  const lower = clean.toLowerCase();

  // Inspect prior turns for conversational reference resolution (last 6–8 messages)
  const priorTurns = recentMessages.slice(-8);
  const priorCombined = priorTurns.map((m) => m.content).join('\n');
  let inheritedMuscleGroup: TargetMuscleFocus = null;
  for (let i = priorTurns.length - 1; i >= 0; i--) {
    const found = detectMuscleGroup(priorTurns[i].content);
    if (found) {
      inheritedMuscleGroup = found;
      break;
    }
  }
  const inheritedWorkoutContext =
    priorTurns.length > 0 &&
    /\b(workout|exercise|sets|reps|bench|push-?up|squat|dumbbell|gym|chest|back|legs|shoulder|training|split)\b/i.test(
      priorCombined
    );
  const inheritedNutritionContext =
    priorTurns.length > 0 &&
    /\b(kcal|calories|protein|meal|breakfast|lunch|dinner|dosa|idli|egg|paneer|diet|macros|eat)\b/i.test(
      priorCombined
    );

  // Parse explicit numeric intents
  const kcalMatch = lower.match(/\b(\d{2,4})\s*(?:kcal|calories|cal)\b/i);
  const requestedCalories = kcalMatch ? Math.min(2500, Math.max(50, Number(kcalMatch[1]))) : null;

  const proteinMatch = lower.match(/\b(\d{1,3})\s*g(?:rams?)?\s*(?:of\s+)?protein\b/i);
  const requestedProteinG = proteinMatch ? Math.min(250, Math.max(5, Number(proteinMatch[1]))) : null;

  const durationMatch = lower.match(/\b(\d{2,3})\s*[- ]?(?:min|mins|minute|minutes)\b/i);
  const requestedDurationMin = durationMatch
    ? Math.min(120, Math.max(10, Number(durationMatch[1])))
    : null;

  const asksPersonalNutrition =
    /\b(what did i eat|my meals|my calories|my macros|today'?s food|my diet|logged today|ate today|my nutrition|food log|remaining \d*|am i eating enough|complete my remaining|finish my remaining)\b/i.test(
      lower
    );
  const asksPersonalWorkouts =
    /\b(my workouts?|recent workouts?|last workout|previous workout|my training|my consistency|my volume|what should i improve|my plan|my split|my gym|my equipment|based on my|missed yesterday'?s workout|skipped .*workout)\b/i.test(
      lower
    );
  const asksPersonalBodyStats =
    /\b(my weight|my waist|my measurements|my body fat|my progress|compare my|last month|my goal|my protein|my calorie|for me|my profile|for my fitness goal)\b/i.test(
      lower
    );
  const asksPersonalHealth =
    /\b(my sleep|my water|my hydration|my steps|my recovery|my habits)\b/i.test(lower);

  const isRemainingMacroQuery =
    /\b(remaining|finish my|complete my|left today|hit my (?:daily )?(?:calories|protein|macros)|fill .*kcal)\b/i.test(
      lower
    );
  const isEatingEnoughQuery =
    /\b(am i eating enough|eating enough|enough calories|enough protein|surplus enough|deficit enough)\b/i.test(
      lower
    );
  const isBreakfastOrSouthIndianQuery =
    /\b(south indian|breakfast|dosa|idli|adai|pongal|upma|sambar|chutney|indian meal|indian breakfast)\b/i.test(
      lower
    );
  const isProteinBoostQuery =
    /\b(increase protein|more protein|high[- ]protein|protein sources|boost protein|rich in protein|protein requirement|daily protein)\b/i.test(
      lower
    );
  const asksFoodMacros =
    isRemainingMacroQuery ||
    isBreakfastOrSouthIndianQuery ||
    isProteinBoostQuery ||
    isEatingEnoughQuery ||
    /\b(calories?|protein|carbs?|fat|fiber|macros?|how much .* in|nutrition of|what can i eat|what should i eat|meal|snack|pre[- ]workout|post[- ]workout|rice|chapati|roti|paneer|chicken|biryani|egg|milk|banana|oats|dal|curd|soya|peanut|whey)\b/i.test(
      lower
    );

  const isMissedWorkoutQuery =
    /\b(missed (?:yesterday'?s?|a|my) workout|skipped (?:yesterday|a|my) workout|missed a training day)\b/i.test(
      lower
    );
  const isWorkoutReviewQuery =
    /\b(improve (?:in |based on )?my (?:last|recent) workout|review my workout|analyze my workout|analyse my workout)\b/i.test(
      lower
    );
  const isProgressCompareQuery =
    /\b(compare my (?:current )?progress|last month|progress trend|am i making progress|how is my progress)\b/i.test(
      lower
    );

  const wantsEasier =
    /\b(easier|make it easier|simpler|less intense|beginner version|lighter|tone it down|scale down|easier version)\b/i.test(
      lower
    );

  const isModificationFollowUp =
    priorTurns.length > 0 &&
    /\b(that workout|previous workout|that plan|modify (?:it|that|the)|change (?:it|that)|make it|make the previous|replace|swap|only have|what about at home|at home instead|reduce it to|give another option|another option|instead)\b/i.test(
      lower
    );

  const requestedMuscleGroup = detectMuscleGroup(clean);
  const requestedEnvironment = detectEnvironment(clean);

  const isWorkoutRequest =
    /\b(workout|exercise|exercises|training plan|routine|split|push-?up|bench press|squat|deadlift|hypertrophy|progressive overload|chest day|leg day|back day)\b/i.test(
      lower
    ) ||
    Boolean(requestedMuscleGroup) ||
    Boolean(requestedDurationMin) ||
    (isModificationFollowUp && inheritedWorkoutContext) ||
    (Boolean(requestedEnvironment) && (inheritedWorkoutContext || /\b(workout|train|lift)\b/i.test(lower)));

  const asksSafetyRedFlag =
    /\b(chest pain|shortness of breath|dizzy|dizziness|faint|syncope|numbness|sharp pain|swollen joint|heart racing|palpitations|under 18|teen|16 years old|15 years old)\b/i.test(
      lower
    );

  const wordCount = clean.split(/\s+/).filter(Boolean).length;
  const isShortFollowUp =
    priorTurns.length > 0 &&
    (isModificationFollowUp ||
      wordCount <= 8 ||
      /^(and |what about |how about |why |can i |should i |is it |how much |how many |what if |tell me more|make it|give me another)/i.test(
        lower
      ));

  const effectiveMuscleGroup =
    requestedMuscleGroup ?? (isModificationFollowUp || isShortFollowUp ? inheritedMuscleGroup : null);

  // Clearly classify fitness relevance so legitimate coaching queries are NEVER falsely blocked,
  // while clearly off-topic queries (e.g. geography, car repair, finance) STILL trigger noRelevantKnowledge.
  const hasFitnessKeywords =
    asksPersonalNutrition ||
    asksPersonalWorkouts ||
    asksPersonalBodyStats ||
    asksPersonalHealth ||
    asksFoodMacros ||
    isWorkoutRequest ||
    isMissedWorkoutQuery ||
    isWorkoutReviewQuery ||
    isProgressCompareQuery ||
    asksSafetyRedFlag ||
    /\b(fitness|muscle|fat loss|weight loss|bulk|cut|recomp|recomposition|strength|cardio|endurance|sleep|recovery|hydration|water|electrolyte|warm[- ]?up|deload|sore|soreness|doms|reps|sets|rpe|rir|gym|dumbbell|barbell|bodyweight|calisthenics|mobility|stretch|habit|steps|tdee|bmr|bmi|diet|nutrition|creatine|supplement)\b/i.test(
      lower
    );

  const isFitnessRelated =
    hasFitnessKeywords ||
    (isModificationFollowUp && (inheritedWorkoutContext || inheritedNutritionContext)) ||
    (isShortFollowUp &&
      (inheritedWorkoutContext || inheritedNutritionContext) &&
      !/\b(capital of|carburetor|politics|movie|weather|stock market|programming|javascript|python)\b/i.test(
        lower
      ));

  let domain: CoachingDomain = 'off_topic';
  if (isFitnessRelated) {
    if (isWorkoutRequest || isMissedWorkoutQuery || isWorkoutReviewQuery) {
      domain = 'workout';
    } else if (
      asksPersonalNutrition ||
      isRemainingMacroQuery ||
      isEatingEnoughQuery ||
      isBreakfastOrSouthIndianQuery ||
      isProteinBoostQuery ||
      asksFoodMacros
    ) {
      domain = 'nutrition';
    } else if (isProgressCompareQuery || asksPersonalBodyStats) {
      domain = 'progress';
    } else if (asksPersonalHealth || /\b(sleep|recovery|hydration|sore|deload)\b/i.test(lower)) {
      domain = 'recovery';
    } else {
      domain = 'general_fitness';
    }
  }

  const wantsTableOrComparison =
    isRemainingMacroQuery ||
    isBreakfastOrSouthIndianQuery ||
    isProgressCompareQuery ||
    /\b(compare|comparison|vs\.?|versus|options|combinations|best .*workout|table)\b/i.test(lower);

  const isPersonalDataQuery =
    asksPersonalNutrition ||
    asksPersonalWorkouts ||
    asksPersonalBodyStats ||
    asksPersonalHealth ||
    isRemainingMacroQuery ||
    isEatingEnoughQuery ||
    isMissedWorkoutQuery ||
    isWorkoutReviewQuery ||
    isProgressCompareQuery;

  // Build an enriched retrieval query that resolves follow-ups ("modify that workout", "only dumbbells", etc.)
  let enrichedRetrievalQuery = clean;
  if (isShortFollowUp || isModificationFollowUp) {
    const lastUserTurn = [...priorTurns].reverse().find((m) => m.sender === 'user');
    const contextTerms: string[] = [];
    if (lastUserTurn) contextTerms.push(lastUserTurn.content.slice(0, 180));
    if (effectiveMuscleGroup) contextTerms.push(`${effectiveMuscleGroup} resistance training exercises`);
    if (wantsEasier) contextTerms.push('beginner progression scaling volume intensity');
    enrichedRetrievalQuery = `${contextTerms.join(' ')} ${clean}`.trim();
  } else if (isMissedWorkoutQuery) {
    enrichedRetrievalQuery = `${clean} training frequency weekly volume recovery consistency split`;
  } else if (isRemainingMacroQuery || isEatingEnoughQuery) {
    enrichedRetrievalQuery = `${clean} daily calories protein energy balance muscle gain surplus`;
  }

  return {
    domain,
    isFitnessRelated,
    isPersonalDataQuery,
    asksPersonalNutrition,
    asksPersonalWorkouts,
    asksPersonalBodyStats,
    asksPersonalHealth,
    asksFoodMacros,
    asksSafetyRedFlag,
    isRemainingMacroQuery,
    isEatingEnoughQuery,
    isBreakfastOrSouthIndianQuery,
    isProteinBoostQuery,
    isWorkoutRequest,
    isMissedWorkoutQuery,
    isWorkoutReviewQuery,
    isProgressCompareQuery,
    isModificationFollowUp,
    isShortFollowUp,
    wantsEasier,
    wantsTableOrComparison,
    requestedCalories,
    requestedProteinG,
    requestedDurationMin,
    requestedEnvironment,
    requestedMuscleGroup,
    inheritedMuscleGroup,
    inheritedWorkoutContext,
    inheritedNutritionContext,
    effectiveMuscleGroup,
    enrichedRetrievalQuery,
  };
}

// ============================================================================
// Deterministic Dietary & Allergy Filtering over INDIAN_FOOD_KNOWLEDGE_BASE
// ============================================================================

const MEAT_FOOD_IDS = new Set([
  'in-chicken-biryani',
  'in-chicken-curry',
  'pr-chicken-breast',
  'pr-fish-curry',
]);

const EGG_FOOD_IDS = new Set(['pr-boiled-egg', 'pr-egg-omelette']);

const DAIRY_FOOD_IDS = new Set([
  'in-curd-rice',
  'in-paneer-gravy',
  'pr-paneer',
  'pr-milk',
  'pr-curd',
  'pr-greek-yogurt',
  'bv-tea',
  'bv-filter-coffee',
  'bv-buttermilk',
  'bv-protein-shake',
]);

const NUT_FOOD_IDS = new Set(['sn-almonds-nuts']);
const PEANUT_FOOD_IDS = new Set(['pr-peanuts']);
const SOY_FOOD_IDS = new Set(['pr-tofu', 'pr-soya-chunks']);
const GLUTEN_FOOD_IDS = new Set([
  'si-rava-dosa',
  'si-rava-idli',
  'si-upma',
  'in-chapati',
  'in-poori',
  'in-parotta',
  'intl-bread',
  'intl-pasta',
  'intl-cereal',
  'intl-sandwich',
  'intl-pizza',
  'intl-burger',
]);

export function isFoodAllowedForUser(
  foodId: string,
  dietaryPreference: DietaryPreference,
  allergies: string[],
  foodsToAvoid: string[]
): boolean {
  const rec = FOOD_BY_ID.get(foodId);
  if (!rec) return false;

  if (dietaryPreference === 'Vegan') {
    if (MEAT_FOOD_IDS.has(foodId) || EGG_FOOD_IDS.has(foodId) || DAIRY_FOOD_IDS.has(foodId)) {
      return false;
    }
  } else if (dietaryPreference === 'Vegetarian') {
    if (MEAT_FOOD_IDS.has(foodId) || EGG_FOOD_IDS.has(foodId)) return false;
  } else if (dietaryPreference === 'Eggetarian') {
    if (MEAT_FOOD_IDS.has(foodId)) return false;
  }

  const lowerAllergies = allergies.map((a) => a.toLowerCase());
  const lowerAvoid = foodsToAvoid.map((a) => a.toLowerCase());
  const foodNameLower = rec.foodName.toLowerCase();

  for (const allergy of lowerAllergies) {
    if (allergy.includes('peanut') && PEANUT_FOOD_IDS.has(foodId)) return false;
    if ((allergy.includes('nut') || allergy.includes('almond')) && !allergy.includes('peanut') && NUT_FOOD_IDS.has(foodId))
      return false;
    if ((allergy.includes('dairy') || allergy.includes('lactose') || allergy.includes('milk')) && DAIRY_FOOD_IDS.has(foodId))
      return false;
    if (allergy.includes('egg') && EGG_FOOD_IDS.has(foodId)) return false;
    if (allergy.includes('soy') && SOY_FOOD_IDS.has(foodId)) return false;
    if ((allergy.includes('gluten') || allergy.includes('wheat')) && GLUTEN_FOOD_IDS.has(foodId))
      return false;
    if (allergy.length >= 3 && foodNameLower.includes(allergy)) return false;
  }

  for (const avoid of lowerAvoid) {
    if (avoid.length >= 3 && foodNameLower.includes(avoid)) return false;
  }

  return true;
}

export interface DeterministicComboItem {
  foodId: string;
  foodName: string;
  portionLabel: string;
  weightGrams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  provenanceLabel: 'Verified (USDA)' | 'Standard Estimate' | 'Approximate Estimate';
  sourceName: string;
}

export interface DeterministicNutritionCombo {
  title: string;
  rationale: string;
  items: DeterministicComboItem[];
  totals: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
  };
  deltaVsTargetKcal: number | null;
}

function buildComboItem(
  foodId: string,
  quantity: number,
  unit?: ServingUnit
): DeterministicComboItem | null {
  const rec = FOOD_BY_ID.get(foodId);
  if (!rec) return null;
  const chosenUnit = unit ?? rec.defaultUnit;
  const resolved = buildResolvedItemFromRecord(rec, quantity, chosenUnit, 'medium', 'standard');
  const provenanceLabel =
    rec.dataType === 'verified_composition'
      ? 'Verified (USDA)'
      : rec.dataType === 'standard_recipe_estimate'
      ? 'Standard Estimate'
      : 'Approximate Estimate';

  const portionLabel =
    chosenUnit === 'g' || chosenUnit === 'ml'
      ? `${quantity}${chosenUnit}`
      : `${quantity} ${chosenUnit}${quantity > 1 && chosenUnit === 'piece' ? 's' : ''} (~${resolved.consumedWeightGrams}g)`;

  return {
    foodId: rec.foodId,
    foodName: rec.foodName,
    portionLabel,
    weightGrams: resolved.consumedWeightGrams,
    calories: resolved.macros.calories,
    proteinG: resolved.macros.proteinG,
    carbsG: resolved.macros.carbsG,
    fatG: resolved.macros.fatG,
    fiberG: resolved.macros.fiberG,
    provenanceLabel,
    sourceName: rec.sourceName,
  };
}

function assembleCombo(
  title: string,
  rationale: string,
  specs: Array<{ foodId: string; quantity: number; unit?: ServingUnit }>,
  diet: DietaryPreference,
  allergies: string[],
  avoid: string[],
  targetKcal: number | null
): DeterministicNutritionCombo | null {
  const items: DeterministicComboItem[] = [];
  for (const spec of specs) {
    if (!isFoodAllowedForUser(spec.foodId, diet, allergies, avoid)) {
      return null;
    }
    const built = buildComboItem(spec.foodId, spec.quantity, spec.unit);
    if (!built) return null;
    items.push(built);
  }
  if (items.length === 0) return null;

  const totals = items.reduce(
    (acc, item) => ({
      calories: acc.calories + item.calories,
      proteinG: Number((acc.proteinG + item.proteinG).toFixed(1)),
      carbsG: Number((acc.carbsG + item.carbsG).toFixed(1)),
      fatG: Number((acc.fatG + item.fatG).toFixed(1)),
      fiberG: Number((acc.fiberG + item.fiberG).toFixed(1)),
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }
  );

  return {
    title,
    rationale,
    items,
    totals,
    deltaVsTargetKcal: targetKcal !== null ? totals.calories - targetKcal : null,
  };
}

export interface DeterministicNutritionCoachingBlock {
  isUnder18: boolean;
  dailyCalorieTarget: number | null;
  dailyProteinTargetG: number | null;
  loggedTodayCalories: number;
  loggedTodayProteinG: number;
  remainingCalories: number | null;
  remainingProteinG: number | null;
  effectiveTargetKcal: number | null;
  proteinPriorityHigh: boolean;
  combinations: DeterministicNutritionCombo[];
  promptText: string;
}

export function buildDeterministicNutritionPlan(
  userContext: AuthenticatedUserFitnessContext,
  analysis: CoachingQueryAnalysis
): DeterministicNutritionCoachingBlock | null {
  const shouldBuild =
    analysis.isRemainingMacroQuery ||
    analysis.isEatingEnoughQuery ||
    analysis.isBreakfastOrSouthIndianQuery ||
    analysis.isProteinBoostQuery ||
    analysis.requestedCalories !== null ||
    analysis.requestedProteinG !== null;

  if (!shouldBuild) return null;

  const diet: DietaryPreference = userContext.profile?.dietaryPreference ?? 'Non-vegetarian';
  const allergies = userContext.profile?.allergies ?? [];
  const avoid = userContext.profile?.foodsToAvoid ?? [];
  const isUnder18 = Boolean(userContext.targets?.isUnder18);

  const dailyCalorieTarget = isUnder18
    ? null
    : userContext.targets?.dailyCalorieTarget ?? userContext.profile?.dailyCalorieTarget ?? null;
  const dailyProteinTargetG = isUnder18
    ? null
    : userContext.targets?.dailyProteinTargetG ?? userContext.profile?.dailyProteinTargetG ?? null;

  const loggedTodayCalories = userContext.todayNutrition?.calories ?? 0;
  const loggedTodayProteinG = userContext.todayNutrition?.proteinG ?? 0;

  const remainingCalories =
    dailyCalorieTarget !== null ? dailyCalorieTarget - loggedTodayCalories : null;
  const remainingProteinG =
    dailyProteinTargetG !== null
      ? Number((dailyProteinTargetG - loggedTodayProteinG).toFixed(1))
      : null;

  const effectiveTargetKcal =
    analysis.requestedCalories ??
    (remainingCalories !== null && remainingCalories > 0 ? Math.min(800, remainingCalories) : null);

  const proteinPriorityHigh =
    analysis.isProteinBoostQuery ||
    analysis.isEatingEnoughQuery ||
    (remainingProteinG !== null && remainingProteinG >= 25);

  const candidates: Array<{
    title: string;
    rationale: string;
    specs: Array<{ foodId: string; quantity: number; unit?: ServingUnit }>;
    category: 'south_indian' | 'calorie_fill' | 'high_protein';
  }> = [];

  if (analysis.isBreakfastOrSouthIndianQuery) {
    candidates.push(
      {
        title: 'High-Protein Adai Dosa + Sambar + Boiled Eggs',
        rationale: 'Lentil-rich fermented Adai Dosa paired with Sambar and whole eggs delivers ~30g+ protein with steady complex carbs.',
        category: 'south_indian',
        specs: [
          { foodId: 'si-adai', quantity: 2, unit: 'piece' },
          { foodId: 'in-sambar', quantity: 1, unit: 'bowl' },
          { foodId: 'pr-boiled-egg', quantity: 2, unit: 'piece' },
        ],
      },
      {
        title: 'High-Protein Vegetarian Adai Dosa + Greek Yogurt + Sambar',
        rationale: '100% vegetarian South Indian plate combining multi-dal Adai, vegetable Sambar, and high-protein Greek yogurt.',
        category: 'south_indian',
        specs: [
          { foodId: 'si-adai', quantity: 2, unit: 'piece' },
          { foodId: 'in-sambar', quantity: 1, unit: 'bowl' },
          { foodId: 'pr-greek-yogurt', quantity: 150, unit: 'g' },
        ],
      },
      {
        title: 'Steamed Idli + Sambar + Egg Omelette',
        rationale: 'Light, easy-to-digest South Indian breakfast with balanced carbs and high-quality protein.',
        category: 'south_indian',
        specs: [
          { foodId: 'si-idli', quantity: 3, unit: 'piece' },
          { foodId: 'in-sambar', quantity: 1, unit: 'bowl' },
          { foodId: 'pr-egg-omelette', quantity: 1, unit: 'piece' },
        ],
      },
      {
        title: 'Steamed Idli + Sambar + Grilled Paneer',
        rationale: 'Vegetarian high-protein South Indian breakfast pairing steamed idlis with paneer cubes.',
        category: 'south_indian',
        specs: [
          { foodId: 'si-idli', quantity: 3, unit: 'piece' },
          { foodId: 'in-sambar', quantity: 1, unit: 'bowl' },
          { foodId: 'pr-paneer', quantity: 80, unit: 'g' },
        ],
      },
      {
        title: 'Vegan High-Protein Adai Dosa + Sambar + Chickpea Sundal',
        rationale: 'Plant-based South Indian breakfast built from lentils, chickpeas, and spiced sambar.',
        category: 'south_indian',
        specs: [
          { foodId: 'si-adai', quantity: 2, unit: 'piece' },
          { foodId: 'in-sambar', quantity: 1, unit: 'bowl' },
          { foodId: 'sn-sundal', quantity: 1, unit: 'bowl' },
        ],
      }
    );
  } else {
    // Remaining-kcal (~250–450 kcal) & high-protein practical combinations
    const target = effectiveTargetKcal ?? 300;
    const scaleSmall = target <= 250;
    const scaleLarge = target >= 450;

    candidates.push(
      {
        title: 'High-Protein Quick Combo (Eggs + Banana + Curd)',
        rationale: 'Protein-forward combination that helps close both calorie and protein gaps without unnecessary added fats.',
        category: 'high_protein',
        specs: [
          { foodId: 'pr-boiled-egg', quantity: scaleSmall ? 1 : 2, unit: 'piece' },
          { foodId: 'sn-banana', quantity: 1, unit: 'piece' },
          ...(scaleSmall ? [] : [{ foodId: 'pr-curd', quantity: 100, unit: 'g' as ServingUnit }]),
        ],
      },
      {
        title: 'Lean High-Protein Snack (Greek Yogurt + Banana + Almonds)',
        rationale: 'Vegetarian protein-dense bowl with micronutrients and healthy fats.',
        category: 'high_protein',
        specs: [
          { foodId: 'pr-greek-yogurt', quantity: scaleLarge ? 200 : 150, unit: 'g' },
          { foodId: 'sn-banana', quantity: 1, unit: 'piece' },
          { foodId: 'sn-almonds-nuts', quantity: 10, unit: 'g' },
        ],
      },
      {
        title: 'South Indian Light Combo (Steamed Idli + Sambar + Boiled Egg)',
        rationale: 'Familiar South Indian whole-food combination with balanced protein and carbs.',
        category: 'south_indian',
        specs: [
          { foodId: 'si-idli', quantity: 2, unit: 'piece' },
          { foodId: 'in-sambar', quantity: 1, unit: 'bowl' },
          { foodId: 'pr-boiled-egg', quantity: 1, unit: 'piece' },
        ],
      },
      {
        title: 'Indian Plant-Protein Bowl (Chickpea Sundal + Soya Chunks)',
        rationale: 'High-protein, high-fiber vegan/vegetarian Indian combination.',
        category: 'high_protein',
        specs: [
          { foodId: 'sn-sundal', quantity: 1, unit: 'bowl' },
          { foodId: 'pr-soya-chunks', quantity: 100, unit: 'g' },
        ],
      },
      {
        title: 'Paneer & Fruit Balanced Snack (Paneer + Apple)',
        rationale: 'Slow-digesting dairy protein paired with crisp fiber-rich fruit.',
        category: 'calorie_fill',
        specs: [
          { foodId: 'pr-paneer', quantity: scaleLarge ? 100 : 75, unit: 'g' },
          { foodId: 'sn-apple', quantity: 1, unit: 'piece' },
        ],
      },
      {
        title: 'Whey Shake + Banana Recovery Combo',
        rationale: 'Fast-absorbing high-protein option when protein intake is still well below target.',
        category: 'high_protein',
        specs: [
          { foodId: 'bv-protein-shake', quantity: 1, unit: 'scoop' },
          { foodId: 'sn-banana', quantity: 1, unit: 'piece' },
          ...(scaleLarge ? [{ foodId: 'sn-almonds-nuts', quantity: 15, unit: 'g' as ServingUnit }] : []),
        ],
      },
      {
        title: 'Tofu Stir-Fry / Grilled Tofu + Banana (Vegan)',
        rationale: 'Dairy-free, egg-free high-protein option using verified USDA nutrition values.',
        category: 'high_protein',
        specs: [
          { foodId: 'pr-tofu', quantity: 150, unit: 'g' },
          { foodId: 'sn-banana', quantity: 1, unit: 'piece' },
        ],
      },
      {
        title: 'Lean Chicken Breast + Cooked Rice (Non-Veg)',
        rationale: 'High-protein lean meal ideal for hitting remaining protein and muscle-gain calories.',
        category: 'high_protein',
        specs: [
          { foodId: 'pr-chicken-breast', quantity: scaleLarge ? 150 : 120, unit: 'g' },
          { foodId: 'in-cooked-white-rice', quantity: scaleLarge ? 150 : 100, unit: 'g' },
        ],
      }
    );
  }

  const validCombos: DeterministicNutritionCombo[] = [];
  for (const cand of candidates) {
    const built = assembleCombo(
      cand.title,
      cand.rationale,
      cand.specs,
      diet,
      allergies,
      avoid,
      effectiveTargetKcal
    );
    if (built) validCombos.push(built);
  }

  // Sort combinations: if targeting a specific calorie amount, favor combos closest to target while respecting protein priority
  if (effectiveTargetKcal !== null && !analysis.isBreakfastOrSouthIndianQuery) {
    validCombos.sort((a, b) => {
      const distA = Math.abs(a.totals.calories - effectiveTargetKcal) - (proteinPriorityHigh ? a.totals.proteinG * 3 : 0);
      const distB = Math.abs(b.totals.calories - effectiveTargetKcal) - (proteinPriorityHigh ? b.totals.proteinG * 3 : 0);
      return distA - distB;
    });
  } else if (proteinPriorityHigh) {
    validCombos.sort((a, b) => b.totals.proteinG - a.totals.proteinG);
  }

  const topCombos = validCombos.slice(0, 3);

  const lines: string[] = [
    'DETERMINISTIC_NUTRITION_COACH_CALCULATIONS (Computed in TypeScript from FitMind Nutrition RAG KB + Firestore Logs):',
    `Dietary Constraints Applied: preference=${diet}, allergies=[${allergies.join(', ') || 'None'}], avoid=[${avoid.join(', ') || 'None'}]`,
  ];

  if (isUnder18) {
    lines.push(
      'YOUTH_SAFETY_ACTIVE: User is under 18. Do NOT prescribe calorie deficits or strict calorie targets; share balanced whole-food combinations only.'
    );
  } else {
    lines.push(
      `Daily Target: calories=${dailyCalorieTarget ?? 'not set'} kcal, protein=${dailyProteinTargetG ?? 'not set'}g`
    );
    lines.push(
      `Confirmed Logged Today: calories=${loggedTodayCalories} kcal, protein=${loggedTodayProteinG}g (${userContext.todayNutrition?.itemCount ?? 0} logged items)`
    );
    if (remainingCalories !== null || remainingProteinG !== null) {
      lines.push(
        `Deterministic Remaining Today: calories=${remainingCalories !== null ? `${remainingCalories} kcal` : 'unknown'}, protein=${remainingProteinG !== null ? `${remainingProteinG}g` : 'unknown'}`
      );
    }
    if (analysis.requestedCalories !== null) {
      lines.push(`User Explicitly Asked About Completing: ${analysis.requestedCalories} kcal`);
    }
    if (proteinPriorityHigh) {
      lines.push(
        'Coaching Priority Note: Remaining protein is substantial — prioritize protein-rich whole foods rather than pure fat/sugar calorie fillers, and remind the user they do not need to force exact calorie completion if already satisfied.'
      );
    }
  }

  if (topCombos.length > 0) {
    lines.push(
      'Pre-Calculated Verified/Estimated Food Combinations (USE THESE EXACT NUMBERS — DO NOT INVENT MACROS; ALWAYS preserve each food item\'s exact provenance tag such as "Verified (USDA)" or "Standard Estimate" in your response):'
    );
    topCombos.forEach((combo, idx) => {
      const deltaStr =
        combo.deltaVsTargetKcal !== null
          ? combo.deltaVsTargetKcal === 0
            ? 'exact match to target'
            : combo.deltaVsTargetKcal > 0
            ? `+${combo.deltaVsTargetKcal} kcal above ${effectiveTargetKcal} kcal target`
            : `${Math.abs(combo.deltaVsTargetKcal)} kcal under ${effectiveTargetKcal} kcal target`
          : 'balanced goal meal';
      lines.push(
        `Option ${idx + 1}: ${combo.title} — TOTAL: ${combo.totals.calories} kcal | ${combo.totals.proteinG}g P | ${combo.totals.carbsG}g C | ${combo.totals.fatG}g F | ${combo.totals.fiberG}g Fiber (${deltaStr})`
      );
      for (const item of combo.items) {
        lines.push(
          `  • ${item.foodName} (${item.portionLabel}): ${item.calories} kcal, ${item.proteinG}g P, ${item.carbsG}g C, ${item.fatG}g F [${item.provenanceLabel} — ${item.sourceName}]`
        );
      }
    });
  }

  return {
    isUnder18,
    dailyCalorieTarget,
    dailyProteinTargetG,
    loggedTodayCalories,
    loggedTodayProteinG,
    remainingCalories,
    remainingProteinG,
    effectiveTargetKcal,
    proteinPriorityHigh,
    combinations: topCombos,
    promptText: lines.join('\n'),
  };
}

// ============================================================================
// Deterministic Multi-Environment Workout & Recovery Blueprints
// ============================================================================

interface ExercisePreset {
  name: string;
  sets: string;
  reps: string;
  rest: string;
  equipment: string;
  targetMuscle: string;
  easierSwap: string;
}

const WORKOUT_PRESETS: Record<
  Exclude<TargetMuscleFocus, null>,
  {
    gym: ExercisePreset[];
    homeNoEquipment: ExercisePreset[];
    homeDumbbells: ExercisePreset[];
  }
> = {
  Chest: {
    gym: [
      { name: 'Flat Barbell or Dumbbell Bench Press', sets: '3–4', reps: '6–10', rest: '2–3 min', equipment: 'Barbell or Dumbbells + Bench', targetMuscle: 'Mid-Chest (Pectoralis Major), Triceps', easierSwap: 'Machine Chest Press (3×10–12)' },
      { name: 'Incline Dumbbell Press (30°)', sets: '3', reps: '8–12', rest: '90–120s', equipment: 'Dumbbells + Incline Bench', targetMuscle: 'Upper Chest (Clavicular Pec), Anterior Delts', easierSwap: 'Incline Machine Press (3×10–12)' },
      { name: 'Seated Cable Fly or Pec Deck', sets: '3', reps: '12–15', rest: '60–75s', equipment: 'Cable Machine / Pec Deck', targetMuscle: 'Inner & Mid-Chest Stretch/Adduction', easierSwap: 'Light Pec Deck Fly (2–3×12–15)' },
      { name: 'Assisted Chest Dips or Push-Up Finisher', sets: '2–3', reps: '8–12', rest: '90s', equipment: 'Dip Station / Bodyweight', targetMuscle: 'Lower Chest, Triceps', easierSwap: 'Incline Push-Ups on Bench (2×10–12)' },
    ],
    homeNoEquipment: [
      { name: 'Standard Tempo Push-Ups (2s lower)', sets: '3–4', reps: '10–15', rest: '75–90s', equipment: 'Bodyweight (Floor)', targetMuscle: 'Mid-Chest, Triceps, Core', easierSwap: 'Hands-Elevated Incline Push-Ups on sturdy table/counter (3×8–12)' },
      { name: 'Decline Push-Ups (feet slightly elevated)', sets: '3', reps: '8–12', rest: '75–90s', equipment: 'Bodyweight + Low Step/Bed', targetMuscle: 'Upper Chest, Anterior Delts', easierSwap: 'Knee Push-Ups with controlled tempo (3×10–12)' },
      { name: 'Wide-Grip Pause Push-Ups', sets: '3', reps: '10–14', rest: '75s', equipment: 'Bodyweight (Floor)', targetMuscle: 'Outer & Mid-Chest Stretch', easierSwap: 'Wall or High-Incline Wide Push-Ups (2–3×10–14)' },
      { name: 'Diamond or Close-Grip Push-Ups', sets: '2–3', reps: '8–12', rest: '60–75s', equipment: 'Bodyweight (Floor)', targetMuscle: 'Inner Chest, Triceps', easierSwap: 'Incline Close-Grip Push-Ups (2×8–10)' },
    ],
    homeDumbbells: [
      { name: 'Flat Dumbbell Press (or Dumbbell Floor Press)', sets: '3–4', reps: '8–12', rest: '90–120s', equipment: 'Dumbbells (+ Bench or Floor)', targetMuscle: 'Mid-Chest, Triceps', easierSwap: 'Lighter Dumbbell Floor Press (3×10–12, stops safely at floor)' },
      { name: 'Incline Dumbbell Press (or Cushioned Hip-Bridge DB Press)', sets: '3', reps: '8–12', rest: '90s', equipment: 'Dumbbells + Bench/Stability Pad', targetMuscle: 'Upper Chest, Front Delts', easierSwap: 'Low-Incline Neutral-Grip Dumbbell Press (3×10–12)' },
      { name: 'Dumbbell Chest Fly (Floor or Bench)', sets: '3', reps: '12–15', rest: '60–75s', equipment: 'Dumbbells', targetMuscle: 'Chest Adduction & Stretch', easierSwap: 'Floor Dumbbell Fly with light weight (2–3×12)' },
      { name: 'Dumbbell Crush Press (Neutral Squeeze Press)', sets: '2–3', reps: '10–14', rest: '60–75s', equipment: 'Dumbbells', targetMuscle: 'Mid/Inner Chest & Triceps', easierSwap: 'Single Dumbbell Goblet Chest Press (2×12)' },
    ],
  },
  Back: {
    gym: [
      { name: 'Lat Pulldown or Assisted Pull-Ups', sets: '3–4', reps: '8–12', rest: '90–120s', equipment: 'Cable / Pull-Up Station', targetMuscle: 'Lats, Upper Back', easierSwap: 'Light Neutral-Grip Lat Pulldown (3×10–12)' },
      { name: 'Chest-Supported Row or Seated Cable Row', sets: '3–4', reps: '8–12', rest: '90s', equipment: 'Machine / Cable', targetMuscle: 'Mid-Back, Rhomboids, Traps', easierSwap: 'Light Seated Cable Row (3×12)' },
      { name: 'Face Pulls', sets: '3', reps: '14–18', rest: '60s', equipment: 'Cable Rope', targetMuscle: 'Rear Delts, External Rotators', easierSwap: 'Light Band Face Pulls (2×15)' },
    ],
    homeNoEquipment: [
      { name: 'Inverted Bodyweight Row (sturdy table/bar) or Towel Doorframe Row', sets: '3–4', reps: '8–12', rest: '90s', equipment: 'Bodyweight + Sturdy Table/Anchor', targetMuscle: 'Lats, Mid-Back, Biceps', easierSwap: 'High-Angle Doorframe Isometric Row (3×10)' },
      { name: 'Prone Y-T-W Floor Raises', sets: '3', reps: '12–15', rest: '60s', equipment: 'Bodyweight (Floor)', targetMuscle: 'Mid/Lower Traps, Rear Delts', easierSwap: 'Prone Superman Holds (3×20s)' },
      { name: 'Floor Lat Pull-Ins (Towel Slide)', sets: '3', reps: '10–14', rest: '60s', equipment: 'Bodyweight + Towel', targetMuscle: 'Lats, Core', easierSwap: 'Wall Angels (3×12)' },
    ],
    homeDumbbells: [
      { name: 'Single-Arm Dumbbell Row', sets: '3–4', reps: '8–12 / side', rest: '90s', equipment: 'Dumbbell + Bench/Chair', targetMuscle: 'Lats, Mid-Back', easierSwap: 'Lighter Supported Single-Arm Row (3×10/side)' },
      { name: 'Chest-Supported or Bent-Over Dumbbell Row', sets: '3', reps: '10–12', rest: '90s', equipment: 'Dumbbells', targetMuscle: 'Rhomboids, Mid-Traps', easierSwap: 'Two-Point Supported Dumbbell Row (3×10)' },
      { name: 'Dumbbell Pullover + Bent-Over Rear Delt Fly', sets: '3', reps: '12–15', rest: '60s', equipment: 'Dumbbells', targetMuscle: 'Lats, Rear Delts', easierSwap: 'Light Rear Delt Raises (2×12–15)' },
    ],
  },
  Legs: {
    gym: [
      { name: 'Barbell Back Squat or Leg Press', sets: '3–4', reps: '6–10', rest: '2–3 min', equipment: 'Barbell / Leg Press Machine', targetMuscle: 'Quads, Glutes', easierSwap: 'Goblet Squat or Light Leg Press (3×10–12)' },
      { name: 'Romanian Deadlift', sets: '3–4', reps: '8–10', rest: '2 min', equipment: 'Barbell or Dumbbells', targetMuscle: 'Hamstrings, Glutes', easierSwap: 'Light Dumbbell RDL (3×10)' },
      { name: 'Seated Leg Curl + Standing Calf Raise', sets: '3', reps: '10–15', rest: '60–75s', equipment: 'Machines', targetMuscle: 'Hamstrings, Calves', easierSwap: 'Lighter 2–3 sets × 12 reps' },
    ],
    homeNoEquipment: [
      { name: 'Bodyweight Tempo Squats (3s lower)', sets: '3–4', reps: '15–20', rest: '75s', equipment: 'Bodyweight', targetMuscle: 'Quads, Glutes', easierSwap: 'Box/Chair Squats (3×12)' },
      { name: 'Reverse Lunges or Split Squats', sets: '3', reps: '10–12 / leg', rest: '75s', equipment: 'Bodyweight', targetMuscle: 'Quads, Glutes', easierSwap: 'Supported Split Squats holding wall/chair (3×8/leg)' },
      { name: 'Single-Leg Glute Bridge + Step Calf Raises', sets: '3', reps: '12–15', rest: '60s', equipment: 'Bodyweight', targetMuscle: 'Hamstrings, Glutes, Calves', easierSwap: 'Two-Leg Glute Bridge (3×15)' },
    ],
    homeDumbbells: [
      { name: 'Dumbbell Goblet Squat', sets: '3–4', reps: '8–12', rest: '90s', equipment: 'Dumbbell', targetMuscle: 'Quads, Glutes', easierSwap: 'Chair-Target Goblet Squat (3×10)' },
      { name: 'Dumbbell Romanian Deadlift', sets: '3–4', reps: '8–12', rest: '90s', equipment: 'Dumbbells', targetMuscle: 'Hamstrings, Glutes', easierSwap: 'Lighter Dumbbell Hinge (3×10)' },
      { name: 'Dumbbell Bulgarian Split Squat or Reverse Lunge', sets: '3', reps: '8–10 / leg', rest: '90s', equipment: 'Dumbbells', targetMuscle: 'Quads, Glutes', easierSwap: 'Bodyweight Reverse Lunge (3×10/leg)' },
    ],
  },
  Shoulders: {
    gym: [
      { name: 'Seated Dumbbell or Machine Overhead Press', sets: '3–4', reps: '8–10', rest: '90–120s', equipment: 'Dumbbells / Machine', targetMuscle: 'Anterior & Medial Delts', easierSwap: 'Machine Shoulder Press (3×10–12)' },
      { name: 'Cable Lateral Raise', sets: '3–4', reps: '12–15', rest: '60s', equipment: 'Cable Machine', targetMuscle: 'Medial Delts', easierSwap: 'Light Dumbbell Lateral Raise (3×12)' },
      { name: 'Cable Face Pull', sets: '3', reps: '15–18', rest: '60s', equipment: 'Cable Rope', targetMuscle: 'Rear Delts', easierSwap: 'Light Band Pull-Apart (3×15)' },
    ],
    homeNoEquipment: [
      { name: 'Pike Push-Ups', sets: '3', reps: '8–12', rest: '90s', equipment: 'Bodyweight', targetMuscle: 'Anterior & Medial Delts', easierSwap: 'Elevated-Hand Pike Push-Ups (3×8)' },
      { name: 'Prone Y-T-W Raises', sets: '3', reps: '12–15', rest: '60s', equipment: 'Bodyweight', targetMuscle: 'Rear Delts, Upper Back', easierSwap: 'Wall Slides (3×12)' },
      { name: 'Plank Shoulder Taps', sets: '3', reps: '16–20 taps', rest: '60s', equipment: 'Bodyweight', targetMuscle: 'Shoulder Stability, Core', easierSwap: 'Incline Plank Taps (3×12)' },
    ],
    homeDumbbells: [
      { name: 'Seated Dumbbell Shoulder Press', sets: '3–4', reps: '8–12', rest: '90s', equipment: 'Dumbbells', targetMuscle: 'Front & Side Delts', easierSwap: 'Alternating Light Dumbbell Press (3×10)' },
      { name: 'Dumbbell Lateral Raise', sets: '3', reps: '12–15', rest: '60s', equipment: 'Dumbbells', targetMuscle: 'Medial Delts', easierSwap: 'Seated Light Lateral Raise (3×12)' },
      { name: 'Bent-Over Dumbbell Rear Delt Fly', sets: '3', reps: '12–15', rest: '60s', equipment: 'Dumbbells', targetMuscle: 'Rear Delts', easierSwap: 'Chest-Supported Rear Delt Raise (3×12)' },
    ],
  },
  Arms: {
    gym: [
      { name: 'EZ-Bar or Dumbbell Curl', sets: '3', reps: '10–12', rest: '60–75s', equipment: 'Barbell / Dumbbells', targetMuscle: 'Biceps', easierSwap: 'Light Alternating Dumbbell Curl (2–3×12)' },
      { name: 'Cable Rope Tricep Pressdown', sets: '3', reps: '12–15', rest: '60–75s', equipment: 'Cable', targetMuscle: 'Triceps', easierSwap: 'Light Pressdown (2–3×12)' },
      { name: 'Incline Dumbbell Curl + Overhead Cable Extension', sets: '3', reps: '10–14', rest: '60s', equipment: 'Dumbbells / Cable', targetMuscle: 'Biceps & Triceps Long Head', easierSwap: '2 sets each at moderate weight' },
    ],
    homeNoEquipment: [
      { name: 'Close-Grip / Diamond Push-Ups', sets: '3', reps: '8–12', rest: '75s', equipment: 'Bodyweight', targetMuscle: 'Triceps, Inner Chest', easierSwap: 'Incline Close-Grip Push-Ups (3×10)' },
      { name: 'Chair/Bench Tricep Dips', sets: '3', reps: '10–15', rest: '60s', equipment: 'Sturdy Chair', targetMuscle: 'Triceps', easierSwap: 'Bent-Knee Chair Dips (3×10)' },
      { name: 'Chin-Up Grip Towel Row (or Doorframe Curl)', sets: '3', reps: '10–12', rest: '75s', equipment: 'Bodyweight + Towel', targetMuscle: 'Biceps, Forearms', easierSwap: 'Isometric Towel Curl Holds (3×20s)' },
    ],
    homeDumbbells: [
      { name: 'Alternating Dumbbell Bicep Curl', sets: '3', reps: '10–12', rest: '60s', equipment: 'Dumbbells', targetMuscle: 'Biceps', easierSwap: 'Seated Light Curl (2–3×12)' },
      { name: 'Overhead Dumbbell Tricep Extension', sets: '3', reps: '10–14', rest: '60–75s', equipment: 'Dumbbell', targetMuscle: 'Triceps Long Head', easierSwap: 'Floor Dumbbell Skullcrusher (2–3×12)' },
      { name: 'Hammer Curls + Dumbbell Kickbacks', sets: '3', reps: '10–14', rest: '60s', equipment: 'Dumbbells', targetMuscle: 'Brachialis, Triceps', easierSwap: '2 sets light tempo' },
    ],
  },
  Core: {
    gym: [
      { name: 'Hanging Leg Raises or Captain’s Chair Knee Raises', sets: '3', reps: '10–15', rest: '60s', equipment: 'Pull-Up Bar / Rack', targetMuscle: 'Lower & Upper Abs', easierSwap: 'Lying Bent-Knee Raises (3×12)' },
      { name: 'Cable Pallof Press', sets: '3', reps: '12 / side', rest: '60s', equipment: 'Cable Machine', targetMuscle: 'Anti-Rotation Core, Obliques', easierSwap: 'Dead Bug (3×10/side)' },
    ],
    homeNoEquipment: [
      { name: 'Dead Bug Core Press', sets: '3', reps: '10–12 / side', rest: '45–60s', equipment: 'Bodyweight', targetMuscle: 'Deep Core (Transverse Abdominis)', easierSwap: 'Bent-Knee Dead Bug (3×8/side)' },
      { name: 'Forearm Plank + Side Plank', sets: '3', reps: '30–45s', rest: '45s', equipment: 'Bodyweight', targetMuscle: 'Core Bracing, Obliques', easierSwap: 'Incline or Knee Plank (3×20–30s)' },
    ],
    homeDumbbells: [
      { name: 'Dumbbell Suitcase Carry or March', sets: '3', reps: '30–40s / side', rest: '60s', equipment: 'Dumbbell', targetMuscle: 'Obliques, Core Stability', easierSwap: 'Lighter Dumbbell March (3×20s/side)' },
      { name: 'Weighted Dead Bug', sets: '3', reps: '10 / side', rest: '60s', equipment: 'Light Dumbbell', targetMuscle: 'Anterior Core', easierSwap: 'Bodyweight Dead Bug (3×10/side)' },
    ],
  },
  'Upper Body': {
    gym: [
      { name: 'Incline Barbell or Dumbbell Press', sets: '3', reps: '8–10', rest: '90–120s', equipment: 'Barbell / Dumbbells', targetMuscle: 'Chest, Shoulders', easierSwap: 'Machine Chest Press (3×10–12)' },
      { name: 'Lat Pulldown', sets: '3', reps: '8–12', rest: '90s', equipment: 'Cable Machine', targetMuscle: 'Lats, Back', easierSwap: 'Light Neutral Pulldown (3×12)' },
      { name: 'Seated Cable Row + Lateral Raise Superset', sets: '3', reps: '10–15', rest: '75s', equipment: 'Cable / Dumbbells', targetMuscle: 'Mid-Back, Shoulders', easierSwap: '2–3 sets separately with 75s rest' },
    ],
    homeNoEquipment: [
      { name: 'Push-Ups (Standard or Incline)', sets: '3', reps: '10–15', rest: '75s', equipment: 'Bodyweight', targetMuscle: 'Chest, Triceps', easierSwap: 'Hands-Elevated Push-Ups (3×8–12)' },
      { name: 'Table Inverted Row or Doorframe Row', sets: '3', reps: '8–12', rest: '75s', equipment: 'Bodyweight + Anchor', targetMuscle: 'Back, Biceps', easierSwap: 'Prone Y-T-W Back Raises (3×12)' },
      { name: 'Pike Push-Ups + Dead Bug', sets: '3', reps: '8–12', rest: '60s', equipment: 'Bodyweight', targetMuscle: 'Shoulders, Core', easierSwap: 'Plank Shoulder Taps (3×12)' },
    ],
    homeDumbbells: [
      { name: 'Dumbbell Floor / Bench Press', sets: '3', reps: '8–12', rest: '90s', equipment: 'Dumbbells', targetMuscle: 'Chest, Triceps', easierSwap: 'Lighter Floor Press (3×10)' },
      { name: 'Single-Arm Dumbbell Row', sets: '3', reps: '8–12 / side', rest: '90s', equipment: 'Dumbbell', targetMuscle: 'Back, Biceps', easierSwap: 'Lighter Supported Row (3×10/side)' },
      { name: 'Dumbbell Shoulder Press + Lateral Raise', sets: '3', reps: '10–12', rest: '75s', equipment: 'Dumbbells', targetMuscle: 'Shoulders', easierSwap: '2 sets light weight' },
    ],
  },
  'Lower Body': {
    gym: [
      { name: 'Leg Press or Barbell Squat', sets: '3–4', reps: '8–10', rest: '2 min', equipment: 'Machine / Barbell', targetMuscle: 'Quads, Glutes', easierSwap: 'Goblet Squat (3×10)' },
      { name: 'Romanian Deadlift', sets: '3', reps: '8–12', rest: '90–120s', equipment: 'Barbell / Dumbbells', targetMuscle: 'Hamstrings, Glutes', easierSwap: 'Light Dumbbell RDL (3×10)' },
      { name: 'Walking Lunges + Seated Leg Curl', sets: '3', reps: '10–12', rest: '75s', equipment: 'Dumbbells / Machine', targetMuscle: 'Quads, Hamstrings', easierSwap: 'Bodyweight Reverse Lunges (2–3×10/leg)' },
    ],
    homeNoEquipment: [
      { name: 'Tempo Bodyweight Squats', sets: '3–4', reps: '15–20', rest: '60–75s', equipment: 'Bodyweight', targetMuscle: 'Quads, Glutes', easierSwap: 'Chair Squats (3×12)' },
      { name: 'Reverse Lunges', sets: '3', reps: '10–12 / leg', rest: '60–75s', equipment: 'Bodyweight', targetMuscle: 'Quads, Glutes', easierSwap: 'Supported Split Squats (3×8/leg)' },
      { name: 'Single-Leg Glute Bridge + Calf Raises', sets: '3', reps: '12–15', rest: '60s', equipment: 'Bodyweight', targetMuscle: 'Hamstrings, Glutes, Calves', easierSwap: 'Two-Leg Glute Bridge (3×15)' },
    ],
    homeDumbbells: [
      { name: 'Dumbbell Goblet Squat', sets: '3–4', reps: '10–12', rest: '90s', equipment: 'Dumbbell', targetMuscle: 'Quads, Glutes', easierSwap: 'Chair Goblet Squat (3×10)' },
      { name: 'Dumbbell Romanian Deadlift', sets: '3', reps: '10–12', rest: '90s', equipment: 'Dumbbells', targetMuscle: 'Hamstrings, Glutes', easierSwap: 'Lighter RDL (3×10)' },
      { name: 'Dumbbell Reverse Lunges + Calf Raises', sets: '3', reps: '10 / leg', rest: '75s', equipment: 'Dumbbells', targetMuscle: 'Quads, Glutes, Calves', easierSwap: 'Bodyweight Reverse Lunges (3×10/leg)' },
    ],
  },
  'Full Body': {
    gym: [
      { name: 'Leg Press or Goblet Squat', sets: '3', reps: '8–12', rest: '90s', equipment: 'Machine / Dumbbell', targetMuscle: 'Quads, Glutes', easierSwap: 'Bodyweight / Light Goblet Squat (3×10)' },
      { name: 'Incline Dumbbell Press', sets: '3', reps: '8–12', rest: '90s', equipment: 'Dumbbells + Bench', targetMuscle: 'Chest, Triceps', easierSwap: 'Machine Chest Press (3×10–12)' },
      { name: 'Lat Pulldown or Seated Cable Row', sets: '3', reps: '8–12', rest: '90s', equipment: 'Cable Machine', targetMuscle: 'Back, Biceps', easierSwap: 'Light Seated Row (3×12)' },
      { name: 'Romanian Deadlift + Plank', sets: '3', reps: '10 / 35s', rest: '75s', equipment: 'Dumbbells + Floor', targetMuscle: 'Hamstrings, Glutes, Core', easierSwap: 'Glute Bridge + Dead Bug (2–3×12)' },
    ],
    homeNoEquipment: [
      { name: 'Bodyweight Tempo Squats', sets: '3', reps: '12–18', rest: '60s', equipment: 'Bodyweight', targetMuscle: 'Quads, Glutes', easierSwap: 'Chair Squats (3×10–12)' },
      { name: 'Push-Ups (Standard or Incline)', sets: '3', reps: '10–14', rest: '60s', equipment: 'Bodyweight', targetMuscle: 'Chest, Triceps', easierSwap: 'Hands-Elevated Incline Push-Ups (3×8–10)' },
      { name: 'Reverse Lunges + Prone Y-T-W Back Raises (Superset)', sets: '3', reps: '10/leg + 12', rest: '60s', equipment: 'Bodyweight', targetMuscle: 'Legs, Upper Back', easierSwap: 'Glute Bridges + Wall Angels (2–3×12)' },
      { name: 'Dead Bug or Forearm Plank', sets: '3', reps: '10/side or 30s', rest: '45s', equipment: 'Bodyweight', targetMuscle: 'Core', easierSwap: 'Bent-Knee Dead Bug (2×8/side)' },
    ],
    homeDumbbells: [
      { name: 'Dumbbell Goblet Squat', sets: '3', reps: '10–12', rest: '75s', equipment: 'Dumbbell', targetMuscle: 'Quads, Glutes', easierSwap: 'Chair Goblet Squat (3×10)' },
      { name: 'Dumbbell Floor / Bench Press', sets: '3', reps: '8–12', rest: '75s', equipment: 'Dumbbells', targetMuscle: 'Chest, Triceps', easierSwap: 'Lighter Floor Press (3×10)' },
      { name: 'Single-Arm Dumbbell Row', sets: '3', reps: '10 / side', rest: '75s', equipment: 'Dumbbell', targetMuscle: 'Back, Biceps', easierSwap: 'Lighter Supported Row (3×10/side)' },
      { name: 'Dumbbell Romanian Deadlift + Dead Bug', sets: '3', reps: '10 + 10/side', rest: '60s', equipment: 'Dumbbells + Floor', targetMuscle: 'Hamstrings, Core', easierSwap: 'Glute Bridge + Dead Bug (2–3×12)' },
    ],
  },
};

export function buildDeterministicWorkoutBlueprint(
  userContext: AuthenticatedUserFitnessContext,
  analysis: CoachingQueryAnalysis
): string | null {
  if (
    !analysis.isWorkoutRequest &&
    !analysis.isMissedWorkoutQuery &&
    !analysis.isWorkoutReviewQuery
  ) {
    return null;
  }

  const lines: string[] = [
    'DETERMINISTIC_WORKOUT_&_RECOVERY_CONTEXT:',
  ];

  // Analyze recent workouts for muscle-recovery overlap and last-session review
  const recent = userContext.recentWorkouts;
  if (recent.length > 0) {
    const latest = recent[0];
    const muscleCounts: Record<string, number> = {};
    for (const w of recent.slice(0, 6)) {
      for (const m of w.muscleGroups) {
        muscleCounts[m] = (muscleCounts[m] ?? 0) + 1;
      }
    }
    const trainedSummary = Object.entries(muscleCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([m, c]) => `${m} (${c}x)`)
      .join(', ');

    lines.push(
      `Last Logged Workout: ${latest.date} — "${latest.title}" | muscles=[${latest.muscleGroups.join(', ')}] | ${latest.durationMin} min | ${latest.completedSets} sets | ${Math.round(latest.totalVolumeKg)} kg volume${latest.personalRecords.length ? ` | PRs=[${latest.personalRecords.join(', ')}]` : ''}`
    );
    lines.push(`Recent Muscle Frequency (last ${Math.min(6, recent.length)} sessions): ${trainedSummary}`);

    const missingLegs = !Object.keys(muscleCounts).some((m) =>
      /quad|leg|hamstring|glute|lower/i.test(m)
    );
    const missingBack = !Object.keys(muscleCounts).some((m) =>
      /back|lat|pull/i.test(m)
    );
    if (missingLegs || missingBack) {
      lines.push(
        `Balance Gap Detected from Real Logs: ${[missingLegs ? 'Lower body (quads/hamstrings/glutes)' : '', missingBack ? 'Pulling/Back muscles' : ''].filter(Boolean).join(' and ')} have 0 recent logged sessions.`
      );
    }
  } else {
    lines.push('Recent Workouts in Firestore: NONE LOGGED YET.');
  }

  if (userContext.healthSummary?.latestSleepHours !== null && userContext.healthSummary?.latestSleepHours !== undefined) {
    const sleep = userContext.healthSummary.latestSleepHours;
    if (sleep < 7) {
      lines.push(
        `Recovery Alert from Health Log: Latest logged sleep is ${sleep}h (below 7h minimum guideline). Recommend slightly moderating volume/intensity or prioritizing recovery if fatigued.`
      );
    }
  }

  // Determine focus muscle group & duration
  const focus: Exclude<TargetMuscleFocus, null> = analysis.effectiveMuscleGroup ?? 'Full Body';
  const durationMin = analysis.requestedDurationMin ?? userContext.profile?.sessionDurationMin ?? 45;
  const isCompact30 = durationMin <= 35;

  lines.push(
    `Target Focus: ${focus} | Target Duration: ${durationMin} min${isCompact30 ? ' (TIME-EFFICIENT FORMAT: 5 min warm-up + 4 exercises × 3 sets with 60–75s rest or antagonistic supersets)' : ''} | Requested Environment: ${analysis.requestedEnvironment ?? 'all_three (GYM, HOME — NO EQUIPMENT, HOME — WITH DUMBBELLS)'} | Easier Scaling Requested: ${analysis.wantsEasier ? 'YES (use easier swaps, 2–3 sets, 2–3 reps in reserve, longer rest)' : 'NO'}`
  );

  const preset = WORKOUT_PRESETS[focus];
  const formatList = (list: ExercisePreset[]) =>
    list
      .slice(0, isCompact30 ? 4 : list.length)
      .map(
        (e) =>
          `  • ${e.name} | ${analysis.wantsEasier ? '2–3 sets' : isCompact30 ? '3 sets' : `${e.sets} sets`} × ${e.reps} | Rest ${e.rest} | Equip: ${e.equipment} | Target: ${e.targetMuscle}${analysis.wantsEasier ? ` | Easier Variant: ${e.easierSwap}` : ''}`
      )
      .join('\n');

  if (!analysis.requestedEnvironment || analysis.requestedEnvironment === 'all') {
    lines.push('GYM OPTIONS:\n' + formatList(preset.gym));
    lines.push('HOME — NO EQUIPMENT OPTIONS:\n' + formatList(preset.homeNoEquipment));
    lines.push('HOME — WITH DUMBBELLS OPTIONS:\n' + formatList(preset.homeDumbbells));
  } else if (analysis.requestedEnvironment === 'gym') {
    lines.push('GYM OPTIONS:\n' + formatList(preset.gym));
  } else if (analysis.requestedEnvironment === 'home_no_equipment') {
    lines.push('HOME — NO EQUIPMENT OPTIONS:\n' + formatList(preset.homeNoEquipment));
  } else if (analysis.requestedEnvironment === 'home_dumbbells') {
    lines.push('HOME — WITH DUMBBELLS OPTIONS:\n' + formatList(preset.homeDumbbells));
  }

  return lines.join('\n');
}

// ============================================================================
// Deterministic Progress Comparison (Real Firestore Records Only)
// ============================================================================

export function buildDeterministicProgressComparison(
  userContext: AuthenticatedUserFitnessContext,
  analysis: CoachingQueryAnalysis
): string | null {
  if (!analysis.isProgressCompareQuery) return null;

  const lines: string[] = ['DETERMINISTIC_PROGRESS_COMPARISON (Real Firestore Records Only):'];
  const ms = userContext.recentMeasurements;
  const ws = userContext.recentWorkouts;

  if (ms.length >= 2) {
    const newest = ms[0];
    const oldest = ms[ms.length - 1];
    const wtDelta = Number((newest.weightKg - oldest.weightKg).toFixed(1));
    const waistDelta =
      newest.waistCm > 0 && oldest.waistCm > 0
        ? Number((newest.waistCm - oldest.waistCm).toFixed(1))
        : null;
    lines.push(
      `Body Measurements (${oldest.date} → ${newest.date}, ${ms.length} entries): weight ${oldest.weightKg}kg → ${newest.weightKg}kg (${wtDelta >= 0 ? '+' : ''}${wtDelta}kg)${waistDelta !== null ? `, waist ${oldest.waistCm}cm → ${newest.waistCm}cm (${waistDelta >= 0 ? '+' : ''}${waistDelta}cm)` : ''}.`
    );
  } else if (ms.length === 1) {
    lines.push(
      `Body Measurements: Only 1 measurement logged (${ms[0].date}: ${ms[0].weightKg}kg). No earlier last-month measurement exists in Firestore to compare against.`
    );
  } else {
    lines.push('Body Measurements: 0 measurements logged in Firestore.');
  }

  if (ws.length >= 2) {
    const recentHalf = ws.slice(0, Math.ceil(ws.length / 2));
    const earlierHalf = ws.slice(Math.ceil(ws.length / 2));
    const avgRecentVol = Math.round(
      recentHalf.reduce((s, w) => s + w.totalVolumeKg, 0) / recentHalf.length
    );
    const avgEarlierVol = Math.round(
      earlierHalf.reduce((s, w) => s + w.totalVolumeKg, 0) / earlierHalf.length
    );
    lines.push(
      `Workout Volume Trend (${ws.length} total logged sessions): avg volume ${avgEarlierVol} kg (earlier sessions) → ${avgRecentVol} kg (recent sessions).`
    );
  } else {
    lines.push(
      `Workout History: Only ${ws.length} workout logged in Firestore — not enough historical sessions for a full month-over-month comparison.`
    );
  }

  return lines.join('\n');
}
